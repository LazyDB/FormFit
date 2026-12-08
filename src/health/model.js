const { dateKey } = require('../engine');

const metrics = {
  Steps: 'Steps', Distance: 'Distance', SleepSession: 'Sleep sessions',
  HeartRate: 'Heart rate', RestingHeartRate: 'Resting heart rate',
  Weight: 'Body weight', ExerciseSession: 'Exercise sessions',
  ActiveCaloriesBurned: 'Estimated active energy', Hydration: 'Hydration',
};
const types = Object.keys(metrics);

function connection(store) {
  const value = store?.health;
  return value && store.users.some(user => user.id === value.owner) ? value : null;
}

function activeProfile(store) {
  return store.users.find(user => user.id === store.activeId)?.id ?? store.users[0]?.id;
}

function connect(store, owner, now) {
  if (connection(store) || activeProfile(store) !== owner) return store;
  return { ...store, health: { owner, epoch: now, auto: true, buckets: {}, granted: [], lastSync: null } };
}

function changeConnection(store, owner, epoch, change) {
  const current = connection(store);
  if (activeProfile(store) !== owner || current?.owner !== owner || current.epoch !== epoch) return store;
  return { ...store, health: change(current) };
}

function daysEnding(now, count) {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - count + 1);
  return Array.from({ length: count }, () => {
    const start = new Date(day);
    day.setDate(day.getDate() + 1);
    return { date: dateKey(start), start: start.toISOString(), end: day.toISOString() };
  });
}

function readWindows(now, count) {
  return daysEnding(now, count).map(day => ({ ...day, end: new Date(Math.min(Date.parse(day.end), now)).toISOString() }))
    .filter(day => Date.parse(day.end) > Date.parse(day.start));
}

function finite(value) {
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function normalize(type, record) {
  const start = record.startTime ?? record.time;
  const end = record.endTime ?? start;
  const source = record.metadata?.dataOrigin;
  if (!source || !record.metadata?.id || !Number.isFinite(Date.parse(start)) || !(Date.parse(end) >= Date.parse(start))) return null;
  const values = {
    SleepSession: (Date.parse(end) - Date.parse(start)) / 3600000,
    ExerciseSession: (Date.parse(end) - Date.parse(start)) / 60000,
    RestingHeartRate: record.beatsPerMinute, Weight: record.weight?.inKilograms,
    Hydration: record.volume?.inMilliliters, ActiveCaloriesBurned: record.energy?.inKilocalories,
  };
  const samples = type === 'HeartRate' ? (record.samples || [])
    .filter(sample => finite(sample.beatsPerMinute) > 0 && Number.isFinite(Date.parse(sample.time))) : [];
  const latest = samples.reduce((result, sample) => !result || Date.parse(sample.time) > Date.parse(result.time) ? sample : result, null);
  let min = null, max = null, sum = 0;
  for (const { beatsPerMinute } of samples) {
    min = Math.min(min ?? beatsPerMinute, beatsPerMinute);
    max = Math.max(max ?? beatsPerMinute, beatsPerMinute);
    sum += beatsPerMinute;
  }
  return {
    id: JSON.stringify([type, source, record.metadata.id]), start, end, source,
    date: dateKey(new Date(end)),
    device: [record.metadata.device?.manufacturer, record.metadata.device?.model].filter(Boolean).join(' ') || null,
    value: finite(latest?.beatsPerMinute ?? values[type]),
    ...(latest && { measured: latest.time, heart: { min, max, sum, count: samples.length } }),
    ...(type === 'SleepSession' && { stages: (record.stages || []).slice(0, 35).map(({ stage, startTime, endTime }) => ({ stage, startTime, endTime })) }),
    ...(type === 'ExerciseSession' && { exerciseType: record.exerciseType,
      title: typeof record.title === 'string' ? record.title.trim().slice(0, 120) : null }),
  };
}

function reconcile(previous, result, now) {
  const buckets = Object.fromEntries(Object.entries(previous.buckets || {}).filter(([type]) => result.granted.includes(type)));
  const allowed = new Set(daysEnding(now, 14).map(day => day.date));
  for (const type of new Set([...Object.keys(buckets), ...Object.keys(result.updates)])) {
    const next = { ...buckets[type], ...result.updates[type] };
    buckets[type] = Object.fromEntries(Object.entries(next).filter(([date]) => allowed.has(date)));
  }
  const readDays = Object.values(result.updates).flatMap(Object.values);
  const dataDays = readDays.filter(item => Array.isArray(item) ? item.length : item.value != null);
  return { ...previous, granted: result.granted, buckets,
    lastSync: readDays.length ? now : previous.lastSync,
    lastDataSync: dataDays.length ? now : previous.lastDataSync,
    lastRead: readDays.length ? { days: readDays.length, dataDays: dataDays.length } : previous.lastRead,
    failed: result.failed, syncErrors: result.errors || {} };
}

function stepReading(user, health, date) {
  const manual = user.days?.[date];
  const imported = health?.granted?.includes('Steps') ? health.buckets?.Steps?.[date]?.value : null;
  if (user.healthPrefs?.steps !== 'manual' && imported != null) return { value: imported, source: 'Health Connect' };
  return manual && (manual.steps > 0 || manual.stepsLogged) ? { value: manual.steps, source: 'Manual entry' } : { value: null, source: 'Unavailable' };
}

function recordsFor(health, type) {
  if (!health?.granted?.includes(type)) return [];
  const unique = new Map();
  for (const records of Object.values(health.buckets?.[type] || {})) {
    for (const record of records) unique.set(record.id, record);
  }
  return [...unique.values()].sort((a, b) => Date.parse(b.measured || b.end) - Date.parse(a.measured || a.end));
}

function dailyHeartRate(records, date) {
  let min = Infinity, max = 0, sum = 0, count = 0;
  for (const item of records) {
    if (item.date !== date || !item.heart) continue;
    min = Math.min(min, item.heart.min);
    max = Math.max(max, item.heart.max);
    sum += item.heart.sum;
    count += item.heart.count;
  }
  return count ? { min, max, average: sum / count, count } : null;
}

function bedtimeSpread(records) {
  const nights = new Map();
  for (const record of records) {
    if (record.value > (nights.get(record.date)?.value ?? 0)) nights.set(record.date, record);
  }
  if (nights.size < 2) return null;
  const times = [...nights.values()].map(record => {
    const time = new Date(record.start);
    return time.getHours() * 60 + time.getMinutes();
  }).sort((a, b) => a - b);
  let largestGap = times[0] + 1440 - times.at(-1);
  for (let index = 1; index < times.length; index++) largestGap = Math.max(largestGap, times[index] - times[index - 1]);
  return { nights: times.length, minutes: 1440 - largestGap };
}

module.exports = { metrics, types, connection, connect, changeConnection, daysEnding, readWindows, normalize, reconcile, stepReading, recordsFor, finite, dailyHeartRate, bedtimeSpread };
