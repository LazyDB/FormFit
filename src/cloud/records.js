const E = require('../engine');
const { validDate } = require('../nutrition/diary');

const fields = {
  profile: 'name age height weight sex goal level activity equipment days minutes diet budget pushups kneepushups medical',
  preference: 'appearance notes advanced vibrate announce',
  routine: 'name position',
  prescription: 'exercise sets reps maxReps rest tempo superset position',
  workout: 'date started ended name routineId durationMs note difficulty energy',
  exercise: 'exercise rest target maxReps tempo superset originalSetCount pain position',
  set: 'weight reps done type rir rpe distance position',
  food: 'date foodId name qty meal kcal protein carbs fat fibre sugar sodium calcium iron potassium cost amount unit source labelAmount labelUnit code recipeName recipeGroup',
  custom_food: 'name kcal protein carbs fat fibre sugar sodium calcium iron potassium cost amount unit source labelAmount labelUnit code aisle',
  measurement: 'date weight neck shoulders chest waist abdomen hips leftArm rightArm leftForearm rightForearm leftThigh rightThigh leftCalf rightCalf bodyFat arms thighs notes',
  hydration: 'amount',
  manual_activity: 'steps sleep',
  exercise_note: 'note',
  saved: '',
  photo: 'date pose notes createdAt bytes',
};
const parents = { prescription: 'routine', exercise: 'workout', set: 'exercise' };
const order = Object.keys(fields);
const keyOf = row => `${row.kind}:${row.record_id}`;
const parentKey = row => row.parent_id ? `${parents[row.kind]}:${row.parent_id}` : null;
const sortRows = (a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) ||
  (a.payload?.position ?? 0) - (b.payload?.position ?? 0) || a.record_id.localeCompare(b.record_id);
const name = kind => ({ manual_activity: 'Manual activity', custom_food: 'Custom food', exercise_note: 'Exercise note' }[kind] || kind);

const compareWorkouts = (a, b) => String(a?.date || '').localeCompare(String(b?.date || '')) ||
  (Number(a?.ended || a?.started) || 0) - (Number(b?.ended || b?.started) || 0);

function orderHistory(user) {
  const history = user.history;
  if (!history?.some((workout, index) => index > 0 && compareWorkouts(history[index - 1],workout) > 0)) return user;
  return {...user, history:[...history].sort(compareWorkouts)};
}

function payload(kind, value) {
  const result = {};
  for (const key of fields[kind].split(' ').filter(Boolean)) {
    const data = value?.[key];
    if (data === null || typeof data === 'string' || typeof data === 'boolean' || Number.isFinite(data)) result[key] = data;
  }
  return result;
}

function project(user, photoBytes = null) {
  const rows = {};
  function add(kind, id, data, parent = null) {
    if (typeof id !== 'string' || !id.length) return;
    const row = {kind, record_id:id, parent_id:parent, payload:payload(kind, data), deleted:false};
    rows[keyOf(row)] = row;
  }
  add('profile', 'profile', user.profile);
  add('preference', 'local', {...user.workoutPrefs, appearance:user.appearance, notes:user.notes});
  (user.plan || []).forEach((routine, position) => {
    add('routine', routine.id, {...routine, position});
    const occurrences = new Map();
    (routine.exercises || []).forEach((entry, index) => {
      const occurrence = (occurrences.get(entry.id) || 0) + 1;
      occurrences.set(entry.id, occurrence);
      add('prescription', JSON.stringify([routine.id, entry.id, occurrence]), {...entry, exercise:entry.id, position:index}, routine.id);
    });
  });
  for (const workout of user.history || []) {
    add('workout', workout.id, workout);
    (workout.entries || []).forEach((entry, position) => {
      add('exercise', entry.entryId, {...entry, exercise:entry.id, position}, workout.id);
      (entry.sets || []).forEach((set, index) => add('set', set.id, {...set, done:!!set.done, position:index}, entry.entryId));
    });
  }
  for (const [date, day] of Object.entries(user.days || {})) {
    if (!validDate(date)) continue;
    for (const food of day.foods || []) if (food) add('food', food.entryId, {...food, date, foodId:food.id});
    if (day.water > 0) add('hydration', date, {amount:day.water});
    // Only values written by the manual check-in. Health Connect has separate storage.
    if (day.stepsLogged || day.steps > 0 || day.sleep > 0) {
      add('manual_activity', date, {steps:day.stepsLogged || day.steps > 0 ? day.steps : null, sleep:day.sleep > 0 ? day.sleep : null});
    }
  }
  for (const food of user.nutrition?.customFoods || []) if (food) add('custom_food', food.id, food);
  for (const measurement of user.measurements || []) if (measurement && !measurement.source && !measurement.provenance) add('measurement', measurement.id, measurement);
  for (const [id, note] of Object.entries(user.exerciseNotes || {})) add('exercise_note', id, {note});
  for (const id of user.saved || []) add('saved', id, {});
  for (const photo of user.photos || []) {
    const bytes = photoBytes?.[photo.id];
    if (photo.uri && !photo.deleting && bytes && Object.hasOwn(photoBytes, photo.id)) add('photo', photo.id, {...photo, bytes});
  }
  return rows;
}

function equal(a, b) {
  if (!a || a.deleted) return !b || b.deleted;
  if (!b || b.deleted || a.parent_id !== b.parent_id) return false;
  const keys = Object.keys(a.payload);
  return keys.length === Object.keys(b.payload).length &&
    keys.every(key => Object.hasOwn(b.payload, key) && a.payload[key] === b.payload[key]);
}

function replace(items = [], match, change, deleted) {
  const index = items.findIndex(match);
  if (index < 0) return deleted ? items : [...items, change({})];
  if (deleted) return items.filter((_, i) => i !== index);
  const next = items.slice();
  next[index] = change(items[index]);
  return next;
}

function ordered(items, match, change, row) {
  const updated = replace(items, match, change, row.deleted);
  if (row.deleted) return updated;
  const index = updated.findIndex(match);
  const [value] = updated.splice(index, 1);
  updated.splice(row.payload.position ?? index, 0, value);
  return updated;
}

function mergeFields(kind, original, patch) {
  const next = {...original};
  for (const key of fields[kind].split(' ')) delete next[key];
  return {...next, ...patch};
}

function apply(user, row, photoUri) {
  const {kind, record_id:id, parent_id:parent, deleted} = row;
  if (!Object.hasOwn(fields, kind)) return user;
  const data = payload(kind, row.payload);
  const match = item => item?.id === id;
  const patch = (item, extra) => ({...mergeFields(kind, item, data), ...extra});
  switch (kind) {
    case 'profile':
      return deleted ? user : {...user, profile:patch(user.profile)};
    case 'preference': {
      if (deleted) return user;
      const {appearance, notes, ...prefs} = data;
      return {...user, appearance, notes:notes ?? '', workoutPrefs:{...user.workoutPrefs, ...prefs}};
    }
    case 'routine':
      return {...user, plan:ordered(user.plan, match, item => {
        const {position, ...routine} = patch(item, {id, exercises:item.exercises || []});
        return routine;
      }, row)};
    case 'prescription': {
      const [routineId, exercise, occurrence] = JSON.parse(id);
      if (routineId !== parent || (!deleted && (!E.exercise(data.exercise) || data.exercise !== exercise))) return user;
      return {...user, plan:user.plan.map(routine => {
        if (routine.id !== parent) return routine;
        const indices = routine.exercises.flatMap((entry, index) => entry.id === exercise ? [index] : []);
        const index = indices[occurrence - 1] ?? -1;
        const items = routine.exercises.slice();
        const old = index >= 0 ? items.splice(index, 1)[0] : {};
        if (!deleted) {
          const {exercise:exerciseId, position, ...value} = patch(old, {id:exercise});
          items.splice(position ?? items.length, 0, value);
        }
        return {...routine, exercises:items};
      })};
    }
    case 'workout':
      return {...user, history:replace(user.history, match, item => patch(item, {id, entries:item.entries || []}), deleted)};
    case 'exercise':
    case 'set':
      if (kind === 'exercise' && !deleted && !E.exercise(data.exercise)) return user;
      return {...user, history:user.history.map(workout => {
        if (kind === 'exercise') {
          if (workout.id !== parent) return workout;
          return {...workout, entries:ordered(workout.entries, entry => entry.entryId === id, item => {
            const {exercise, position, ...value} = patch(item, {id:data.exercise, entryId:id, sets:item.sets || []});
            return value;
          }, row)};
        }
        return {...workout, entries:workout.entries.map(entry => {
          if (entry.entryId !== parent) return entry;
          const sets = ordered(entry.sets, match, item => {
            const {position, ...value} = patch(item, {id});
            return value;
          }, row);
          return {...entry, sets};
        })};
      })};
    case 'food': {
      const hasEntry = day => day.foods?.some(food => food?.entryId === id);
      const from = Object.keys(user.days).find(date => hasEntry(user.days[date]));
      const to = data.date;
      const days = {...user.days};
      const matchEntry = item => item?.entryId === id;
      const original = from ? days[from].foods.find(matchEntry) : {};
      if (from && (deleted || from !== to)) days[from] = {...days[from], foods:days[from].foods.filter(food => !matchEntry(food))};
      if (!deleted && typeof to === 'string' && validDate(to)) {
        const day = E.getDay(user, to);
        const {date, foodId, ...value} = patch(original, {id:data.foodId, entryId:id});
        days[to] = {...day, foods:replace(day.foods, matchEntry, () => value, false)};
      }
      return {...user, days};
    }
    case 'custom_food':
      return {...user, nutrition:{...user.nutrition, customFoods:replace(user.nutrition?.customFoods, match, item => patch(item, {id}), deleted)}};
    case 'measurement':
      return {...user, measurements:replace(user.measurements, match, item => patch(item, {id}), deleted)};
    case 'hydration':
    case 'manual_activity': {
      if (!validDate(id)) return user;
      const values = kind === 'hydration' ? {water:deleted ? 0 : data.amount} :
        {steps:deleted ? 0 : data.steps ?? 0, stepsLogged:!deleted && data.steps != null, sleep:deleted ? 0 : data.sleep ?? 0};
      return {...user, days:{...user.days, [id]:{...E.getDay(user, id), ...values}}};
    }
    case 'exercise_note': {
      const notes = {...user.exerciseNotes};
      if (deleted) delete notes[id];
      else if (E.exercise(id)) notes[id] = data.note;
      return {...user, exerciseNotes:notes};
    }
    case 'saved':
      return deleted ? {...user, saved:(user.saved || []).filter(exercise => exercise !== id)} :
        E.exercise(id) ? {...user, saved:[...new Set([...(user.saved || []), id])]} : user;
    case 'photo':
      return {...user, photos:replace(user.photos, match, item => {
        const {bytes, ...value} = patch(item, {id, uri:item.uri || photoUri});
        return value;
      }, deleted)};
    default:
      return user;
  }
}

function emptyUser(id) {
  return {id, profile:{...E.defaultProfile}, plan:[], history:[], days:{}, measurements:[], photos:[], saved:[],
    notes:'', grocery:{}, checkins:[], skills:{full:0, knee:0}, active:null};
}

module.exports = {fields, parents, keyOf, parentKey, sortRows, name, payload, project, equal, apply, emptyUser, orderHistory};
