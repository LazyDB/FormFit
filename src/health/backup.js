const E = require('../engine');
const { validDate } = require('../nutrition/diary');

const format = 'formfit-portable-profile-v1';
const plain = value => value && typeof value === 'object' && !Array.isArray(value);

function exportBackup(user) {
  const pick = (value, keys) => Object.fromEntries(keys.filter(key => value[key] !== undefined).map(key => [key, value[key]]));
  const days = Object.fromEntries(Object.entries(user.days).map(([date, day]) => [date, {
    ...pick(day, ['water','steps','stepsLogged','sleep','energy','soreness']),
    foods: (day.foods || []).map(food => pick(food, ['id','name','qty','meal','unit','brand','kcal','protein','carbs','fat','cost','fibre','sodium','calcium','iron','potassium'])),
  }]));
  const routines = user.plan.map(routine => ({ name: routine.name, exercises: routine.exercises.map(entry =>
    pick(entry, ['id','sets','reps','rest'])) }));
  const measurements = user.measurements.map(item => pick(item, ['date','notes','weight','waist','hips','chest','arm','thigh','bodyFat']));
  return JSON.stringify({ format, profile: pick(user.profile, Object.keys(E.defaultProfile)), routines, days, measurements, notes: user.notes }, null, 2);
}

function parseBackup(raw) {
  if (typeof raw !== 'string' || raw.length > 4_000_000) throw Error('Backup is too large.');
  let input;
  try { input = JSON.parse(raw); } catch { throw Error('Paste a valid FormFit JSON backup.'); }
  if (input?.format !== format || !plain(input.profile) || !plain(input.days) || !Array.isArray(input.routines) ||
    !Array.isArray(input.measurements)) throw Error('Expected a FormFit portable profile backup.');
  const profile = { ...E.defaultProfile };
  for (const key of Object.keys(profile)) {
    const value = input.profile[key];
    if (typeof value === 'string' && value.length <= 140 || typeof value === 'boolean' && key === 'medical') profile[key] = value;
    if (typeof value === 'number' && Number.isFinite(value) && key !== 'medical') profile[key] = String(value);
  }
  const profileError = E.validateProfile(profile);
  if (profileError) throw Error(profileError);
  if (input.routines.length > 200 || Object.keys(input.days).length > 3700 || input.measurements.length > 5000) throw Error('Backup exceeds supported limits.');
  const routines = input.routines.map(routine => {
    if (typeof routine?.name !== 'string' || !routine.name.trim() || routine.name.length > 140 ||
        !Array.isArray(routine.exercises) || routine.exercises.length > 100) throw Error('Invalid routine in backup.');
    return { id: E.uid(), name: routine.name, exercises: routine.exercises.map(entry => {
      if (!E.exercise(entry?.id) || !Number.isInteger(entry.sets) || !E.finite(entry.sets, 1, 20) ||
          !E.finite(entry.reps, 0.01, 600) || !E.finite(entry.rest, 0, 900)) throw Error('Invalid exercise prescription in backup.');
      return { id: entry.id, sets: entry.sets, reps: Number(entry.reps), rest: Number(entry.rest) };
    }) };
  });
  const days = {};
  for (const [date, day] of Object.entries(input.days)) {
    if (!validDate(date) || !plain(day)) throw Error('Invalid day in backup.');
    const limits = { water: 20000, steps: 100000, sleep: 24, soreness: 4, energy: 3 };
    const next = { foods: [], stepsLogged: day.stepsLogged === true };
    for (const [key, max] of Object.entries(limits)) next[key] = E.finite(day[key], 0, max) ? Number(day[key]) : 0;
    if (!Array.isArray(day.foods) || day.foods.length > 300) throw Error('Invalid food log in backup.');
    next.foods = day.foods.map(item => {
      if (typeof item?.name !== 'string' || !E.finite(item.qty, 0.001, 10000)) throw Error('Invalid food log in backup.');
      const food = { id: typeof item.id === 'string' ? item.id.slice(0, 140) : E.uid(), entryId: E.uid(),
        name: item.name.slice(0, 140), qty: Number(item.qty) };
      for (const key of ['kcal','protein','carbs','fat','cost','fibre','sodium','calcium','iron','potassium']) {
        if (E.finite(item[key], 0, 1000000)) food[key] = Number(item[key]);
      }
      for (const key of ['meal', 'unit', 'brand']) if (typeof item[key] === 'string') food[key] = item[key].slice(0, 140);
      return food;
    });
    days[date] = next;
  }
  const measurements = input.measurements.map(item => {
    if (!validDate(item?.date)) throw Error('Invalid measurement date.');
    const measurement = { id: E.uid(), date: item.date, notes: typeof item.notes === 'string' ? item.notes.slice(0, 1500) : '' };
    for (const key of ['weight', 'waist', 'hips', 'chest', 'arm', 'thigh', 'bodyFat']) {
      if (E.finite(item[key], 0.01, 500)) measurement[key] = Number(item[key]);
    }
    return measurement;
  });
  return { ...E.makeUser(profile), plan: routines, days, measurements, notes: typeof input.notes === 'string' ? input.notes.slice(0, 20000) : '' };
}

module.exports = { exportBackup, parseBackup };
