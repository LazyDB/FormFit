const { dateKey } = require('../engine');

const categories = {
  workout: ['Workout', 'Train', 1050], meal: ['Meal', 'Diary', 720],
  water: ['Hydration', 'Hydration', 900], grocery: ['Grocery shopping', 'Groceries', 600, 6],
  prep: ['Meal preparation', 'Planner', 960, 0], recovery: ['Recovery check-in', 'Recovery', 1140],
  bedtime: ['Bedtime', 'Today', 1290], review: ['Weekly review', 'Review', 1020, 0],
  measurement: ['Body measurement', 'Body', 510, 6], photo: ['Progress photo', 'Photos', 540, 6],
  skill: ['Skill practice', 'Skill', 1020, 3],
};
const namespace = 'formfit-reminder-v1';
const minute = time => time.getHours() * 60 + time.getMinutes();
const validMinute = value => Number.isInteger(value) && value >= 0 && value < 1440;

function settings(user) {
  const input = user.reminders || {};
  return { ...input, categories: input.categories || {}, quietStart: validMinute(input.quietStart) ? input.quietStart : 1320,
    quietEnd: validMinute(input.quietEnd) ? input.quietEnd : 420,
    limit: [1, 2, 3, 4].includes(input.limit) ? input.limit : 3 };
}

function inQuietHours(time, prefs) {
  const { quietStart: start, quietEnd: end } = prefs;
  const value = minute(time);
  return start < end ? value >= start && value < end : start > end && (value >= start || value < end);
}

function done(user, key, day) {
  if (key === 'workout') return !!user.active || user.days?.[day]?.activity?.rest || user.history?.some(item => item.date === day);
  if (key === 'recovery') return !!(user.days?.[day]?.energy || user.days?.[day]?.recovery?.energy);
  if (key === 'prep') return !!user.adventure?.manual?.['prep/' + day];
  if (key === 'water') {
    const goal = user.adventure?.hydrationGoals?.[day];
    return goal > 0 && user.days?.[day]?.water >= goal;
  }
  if (key === 'measurement') return user.measurements?.some(item => item.date === day);
  if (key === 'photo') return user.photos?.some(item => item.date === day);
  return false;
}

function makeEvent(user, kind, at, variant = '') {
  const prefs = settings(user);
  const rest = kind === 'rest';
  const [label, route] = rest ? ['Rest complete', 'Train'] : categories[kind];
  const id = `${namespace}/${encodeURIComponent(user.id)}/${kind}/${at}${variant}`;
  return { id, at, profile: user.id, kind, route, title: prefs.previews ? label : 'Athlune',
    body: rest && prefs.previews ? 'Ready for your next set.' : 'Open your reminder when it suits you.',
    channel: rest ? `rest-${prefs.restSound ? 'audible' : 'silent'}-${user.workoutPrefs?.vibrate === false ? 'still' : 'vibrate'}` : 'formfit-reminders' };
}

function schedule(user, now, training = []) {
  if (!user) return [];
  const prefs = settings(user);
  const events = [];
  if (prefs.rest && user.active?.restUntil > now && user.active.restRemaining == null && user.active.pausedAt == null) {
    events.push(makeEvent(user, 'rest', user.active.restUntil, `/${user.active.id}/${user.active.restToken || 'legacy'}`));
  }
  if (prefs.vacation) return events;
  const start = new Date(now);
  const schedule = user.workoutSchedule;
  const today = dateKey(start);
  let workoutQueued = false;
  for (let offset = 0; offset < 7; offset++) {
    const day = new Date(start);
    day.setDate(day.getDate() + offset);
    const key = dateKey(day);
    const daily = [];
    for (const [kind, [, , defaultTime, weekday]] of Object.entries(categories)) {
      const config = prefs.categories[kind];
      if (!config?.enabled || done(user, kind, key)) continue;
      if (kind === 'workout') {
        if (workoutQueued || !schedule || !user.plan?.some(item => item.id === schedule.routineId)) continue;
        if (schedule.date !== key && !(prefs.missed && schedule.date < today && key >= today)) continue;
      } else if (!(config.days || (weekday == null ? [0,1,2,3,4,5,6] : [weekday])).includes(day.getDay())) continue;
      const clock = validMinute(config.time) ? config.time : defaultTime;
      const at = new Date(day);
      at.setHours(Math.floor(clock / 60), clock % 60, 0, 0);
      at.setMinutes(at.getMinutes() - ([0, 15, 30, 60].includes(config.offset) ? config.offset : 0));
      if (at.getTime() <= now || at.getTime() < prefs.pausedUntil || dateKey(at) !== key || inQuietHours(at, prefs)) continue;
      daily.push(makeEvent(user, kind, at.getTime()));
    }
    const chosen = daily.sort((a,b) => a.at-b.at).slice(0, prefs.limit);
    if (chosen.some(event => event.kind === 'workout')) workoutQueued = true;
    events.push(...chosen);
  }
  const pending = prefs.snooze;
  if (pending && Object.hasOwn(categories, pending.kind) && pending.at > now && !(pending.at < prefs.pausedUntil) && !inQuietHours(new Date(pending.at), prefs) &&
    prefs.categories[pending.kind]?.enabled && !done(user, pending.kind, dateKey(new Date(pending.at)))) {
    const day = dateKey(new Date(pending.at));
    if (events.filter(event => event.kind !== 'rest' && dateKey(new Date(event.at)) === day).length < prefs.limit) {
      events.push(makeEvent(user, pending.kind, pending.at, '/snooze'));
    }
  }
  if (user.trainingReminders) for (const meeting of training) {
    const at = Date.parse(meeting.starts_at)-30*60000;
    if (!Number.isFinite(at) || at<=now || at<prefs.pausedUntil || inQuietHours(new Date(at),prefs)) continue;
    const day = dateKey(new Date(at));
    if (events.filter(event=>event.kind!=='rest'&&dateKey(new Date(event.at))===day).length>=prefs.limit) continue;
    events.push({id:`${namespace}/${encodeURIComponent(user.id)}/training/${meeting.id}/${at}`,at,profile:user.id,kind:'training',
      route:'Connect',title:'Athlune',body:'Open Athlune for your upcoming training.',channel:'formfit-reminders'});
  }
  return events;
}

function payload(data, profile) {
  if (!profile || data?.namespace !== namespace || data.profile !== profile) return null;
  const { kind } = data;
  const route = kind === 'training' ? 'Connect' : kind === 'rest' ? 'Train' : Object.hasOwn(categories, kind) ? categories[kind][1] : null;
  return route && route === data.route ? { route, kind } : null;
}

async function reconcile(adapter, events) {
  const scheduled = await adapter.list();
  const target = new Map(events.map(event => [event.id, event]));
  for (const item of scheduled) {
    if (!item.identifier.startsWith(namespace + '/')) continue;
    const event = target.get(item.identifier);
    if (event && item.content.data?.signature === JSON.stringify(event)) target.delete(item.identifier);
    else await adapter.cancel(item.identifier);
  }
  for (const event of target.values()) await adapter.add(event);
}

module.exports = { categories, namespace, settings, schedule, inQuietHours, payload, reconcile };
