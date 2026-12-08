const E = require('../engine');
const { dateShift, validDate } = require('../nutrition/diary');

const fields = [
  ['weight', 'Body weight', 'weight', 1, 500, 'Use the same scale on a firm surface at a consistent time.'],
  ['neck', 'Neck', 'length', 10, 120, 'Wrap the tape just below the larynx. Keep your head level and the tape gently touching the skin.'],
  ['shoulders', 'Shoulder circumference', 'length', 20, 300, 'With arms relaxed, wrap the tape around the widest part of both shoulders. A helper can keep it level.'],
  ['chest', 'Chest', 'length', 15, 300, 'Wrap the tape around the chest at a consistent point. Stand naturally and measure after a normal exhale.'],
  ['waist', 'Waist', 'length', 15, 300, 'Find the midpoint between the bottom rib and top of the hip. Keep the tape level and breathe out normally.'],
  ['abdomen', 'Abdomen', 'length', 15, 300, 'Measure horizontally at the navel with the abdomen relaxed. Use this site consistently.'],
  ['hips', 'Hips', 'length', 15, 320, 'Stand with feet together and measure around the fullest part of the hips and glutes.'],
  ['leftArm', 'Left upper arm', 'length', 5, 130, 'Measure halfway from shoulder to elbow with the arm relaxed.'],
  ['rightArm', 'Right upper arm', 'length', 5, 130, 'Measure halfway from shoulder to elbow with the arm relaxed.'],
  ['leftForearm', 'Left forearm', 'length', 5, 100, 'Measure the widest part of the forearm with the hand relaxed.'],
  ['rightForearm', 'Right forearm', 'length', 5, 100, 'Measure the widest part of the forearm with the hand relaxed.'],
  ['leftThigh', 'Left thigh', 'length', 10, 200, 'Measure at a consistent midpoint between crease of the hip and kneecap.'],
  ['rightThigh', 'Right thigh', 'length', 10, 200, 'Measure at a consistent midpoint between crease of the hip and kneecap.'],
  ['leftCalf', 'Left calf', 'length', 5, 150, 'Measure the widest part of the calf with weight distributed evenly.'],
  ['rightCalf', 'Right calf', 'length', 5, 150, 'Measure the widest part of the calf with weight distributed evenly.'],
  ['bodyFat', 'Body fat (manual)', 'percent', 1, 75, 'Enter an existing estimate if you have one. Use the same method when comparing results.'],
  ['arms', 'Arms (legacy)', 'length', 1, 500, 'Older FormFit records may not specify which side was measured.'],
  ['thighs', 'Thighs (legacy)', 'length', 1, 500, 'Older FormFit records may not specify which side was measured.'],
].map(([id, label, kind, min, max, guidance]) => ({ id, label, kind, min, max, guidance }));
const byId = new Map(fields.map(field => [field.id, field]));
const defaults = ['weight', 'waist', 'chest', 'hips'];
const factors = { weight: 0.45359237, length: 2.54, percent: 1 };
const number = value => typeof value === 'number' && Number.isFinite(value) ? value :
  typeof value === 'string' && /^-?\d+(?:[.,]\d+)?$/.test(value.trim()) ? Number(value.trim().replace(',', '.')) : null;
const has = (value) => number(value) != null;
const units = (id, system) => ({
  weight: system === 'imperial' ? 'lb' : 'kg',
  length: system === 'imperial' ? 'in' : 'cm',
  percent: '%',
})[byId.get(id)?.kind];
const displayValue = (id, value, system) => system === 'imperial' ? value / (factors[byId.get(id)?.kind] || 1) : value;
const round = (value, places = 1) => Math.round(value * 10 ** places) / 10 ** places;
const format = (id, value, system) => value == null ? '—' : `${round(displayValue(id, value, system))} ${units(id, system)}`;

function normalizeDraft(draft, system, today) {
  if (!validDate(draft.date) || (today && draft.date > today)) return { error: 'Enter a valid measurement date up to today.' };
  if (draft.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time)) return { error: 'Enter time as HH:MM, or leave it blank.' };
  const values = {};
  for (const [id, value] of Object.entries(draft.values || {})) {
    const field = byId.get(id);
    if (!field) continue;
    if (value == null || value === '') { values[id] = null; continue; }
    const parsed = number(value);
    const normalized = parsed == null ? null : parsed * (system === 'imperial' ? factors[field.kind] : 1);
    if (normalized == null || normalized < field.min || normalized > field.max) {
      return { error: `Check the value for ${field.label} in ${units(id, system)}.` };
    }
    values[id] = round(normalized, 3);
  }
  if (!Object.values(values).some(has)) return { error: 'Enter at least one measurement.' };
  return { value: { ...values, date: draft.date, time: draft.time || undefined, notes: (draft.notes || '').trim().slice(0, 1500) } };
}

function order(items) {
  return [...items].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
}
function saveMeasurement(user, id, value) {
  const records = user.measurements || [];
  if (id && !records.some(item => item.id === id)) return user;
  return { ...user, measurements: order(id ? records.map(item => item.id === id ? { ...item, ...value } : item) : [...records, { ...value, id: E.uid() }]) };
}
function deleteMeasurement(user, id) {
  return { ...user, measurements: (user.measurements || []).filter(item => item.id !== id) };
}

function series(records, id) {
  const daily = new Map();
  for (const record of order(records)) {
    if (validDate(record.date) && has(record[id])) daily.set(record.date, { id: record.id, date: record.date, value: number(record[id]) });
  }
  return [...daily.values()];
}
const between = (points, range) => points.filter(item => (!range.start || item.date >= range.start) && (!range.end || item.date <= range.end));
function movingAverage(points, days = 7) {
  let left = 0;
  let sum = 0;
  return points.flatMap((point, index) => {
    sum += point.value;
    const start = dateShift(point.date, 1 - days);
    while (points[left].date < start) sum -= points[left++].value;
    const count = index - left + 1;
    return count >= 2 ? [{ ...point, value: sum / count, count }] : [];
  });
}
function periodChange(points, date, length) {
  const current = between(points, { start: dateShift(date, 1 - length), end: date });
  const past = between(points, { start: dateShift(date, 1 - 2 * length), end: dateShift(date, -length) });
  if (current.length < 2 || past.length < 2) return null;
  const mean = window => window.reduce((sum, item) => sum + item.value, 0) / window.length;
  return { difference: mean(current) - mean(past), current: current.length, past: past.length };
}
function selectedChange(points, from, to) {
  const first = points.find(item => item.date === from);
  const last = points.find(item => item.date === to);
  return first && last ? last.value - first.value : null;
}
function windowFor(end, days) { return { start: days ? dateShift(end, 1 - days) : '', end }; }
function previousWindow(range) {
  if (!range.start || !range.end) return null;
  const days = daySpan(range.start, range.end) + 1;
  const end = dateShift(range.start, -1);
  return windowFor(end, days);
}
function daySpan(a, b) {
  return (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000;
}
function sample(points, limit = 80) {
  if (points.length <= limit) return points;
  const buckets = Math.max(1, Math.floor((limit - 2) / 2));
  const output = [points[0]];
  for (let i = 0; i < buckets; i++) {
    const start = 1 + Math.floor(i * (points.length - 2) / buckets);
    const end = 1 + Math.floor((i + 1) * (points.length - 2) / buckets);
    let min = start, max = start;
    for (let index = start + 1; index < end; index++) {
      if (points[index].value < points[min].value) min = index;
      if (points[index].value > points[max].value) max = index;
    }
    output.push(points[Math.min(min, max)]);
    if (min !== max) output.push(points[Math.max(min, max)]);
  }
  return [...output, points.at(-1)];
}

module.exports = { fields, byId, defaults, number, has, units, displayValue, round, format, normalizeDraft, order,
  saveMeasurement, deleteMeasurement, series, between, movingAverage, periodChange, selectedChange, windowFor, previousWindow, daySpan, sample };
