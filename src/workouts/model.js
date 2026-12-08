const E = require('../engine');
const { exercises } = require('../exercises/catalog');
const T = require('./timing');

const types = ['Warm-up', 'Working', 'Failure', 'Drop', 'Superset'];
const homeEquipment = {
  bodyweight: ['Bodyweight'],
  bands: ['Bodyweight', 'Band'],
  dumbbells: ['Bodyweight', 'Dumbbell'],
};
const numeric = (value, min, max) => /^\d+(?:[.,]\d+)?$/.test(String(value).trim()) && E.finite(String(value).trim().replace(',', '.'), min, max);
const valueOf = value => Number(String(value).trim().replace(',', '.'));

function repairKeys(items, field, prefix) {
  const reserved = new Set(items.map(item => item?.[field]));
  const seen = new Set();
  let changed = false;
  const repaired = items.map((item, index) => {
    if (!item) return item;
    const key = item[field];
    if (typeof key === 'string' && key && !seen.has(key)) {
      seen.add(key);
      return item;
    }
    let replacement = `${prefix}-${index}`;
    while (reserved.has(replacement)) replacement += '-repair';
    reserved.add(replacement);
    seen.add(replacement);
    changed = true;
    return { ...item, [field]: replacement };
  });
  return changed ? repaired : items;
}

function restoreSession(session, active = false) {
  if (!Array.isArray(session?.entries)) return session;
  const prefix = session.id || 'workout';
  const entries = active ? repairKeys(session.entries, 'entryId', prefix) : session.entries;
  // Prior-performance views combine sets from repeated instances of an exercise.
  const allSets = entries.flatMap(entry => Array.isArray(entry?.sets) ? entry.sets : []);
  const sets = repairKeys(allSets, 'id', `${prefix}-set`);
  if (entries === session.entries && sets === allSets) return session;
  let offset = 0;
  return { ...session, entries: entries.map((entry, index) => {
    if (!Array.isArray(entry?.sets)) return entry;
    const start = offset;
    offset += entry.sets.length;
    const nextSets = sets.slice(start, offset);
    if (entry === session.entries[index] && nextSets.every((set, i) => set === entry.sets[i])) return entry;
    const target = active && !session.entries[index]?.entryId ? entry.target ?? Number(entry.sets[0]?.reps) : entry.target;
    return { ...entry, sets: nextSets, ...(target == null ? {} : { target }) };
  }) };
}

function restoreWorkoutData(store) {
  let changed = false;
  const users = store.users.map(user => {
    if (!user) return user;
    const plan = Array.isArray(user.plan) ? repairKeys(user.plan, 'id', 'routine') : user.plan;
    const active = restoreSession(user.active, true);
    const history = Array.isArray(user.history) ? repairKeys(user.history, 'id', 'history').map(session => restoreSession(session)) : user.history;
    const historyChanged = history !== user.history && history.some((session, index) => session !== user.history[index]);
    if (plan === user.plan && active === user.active && !historyChanged) return user;
    changed = true;
    return { ...user, plan, active, history: historyChanged ? history : user.history };
  });
  return changed ? { ...store, users } : store;
}

function validateSet(movement, set) {
  if (!movement || !numeric(set.reps, 0.1, movement.kind === 'reps' ? 1000 : 10000) ||
      (movement.kind === 'reps' && !Number.isInteger(valueOf(set.reps)))) return `Enter valid ${movement?.kind || 'set values'}.`;
  if (E.usesExternalLoad(movement) && !numeric(set.weight, 0, 1000)) return 'Enter a weight between 0 and 1,000 kg.';
  if (set.distance && !numeric(set.distance, 0.001, 1000)) return 'Enter a valid distance in kilometres.';
  if ((set.rir && !numeric(set.rir, 0, 10)) || (set.rpe && !numeric(set.rpe, 1, 10))) return 'RIR must be 0–10 and RPE must be 1–10.';
  return '';
}

function move(items, index, delta) {
  const next = index + delta;
  if (index < 0 || next < 0 || next >= items.length) return items;
  const copy = [...items];
  [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}

function changeSession(user, id, change) {
  if (user.active?.id !== id) return user;
  const active = change(user.active);
  return active === user.active ? user : { ...user, active };
}

function editEntry(session, entryId, change) {
  const index = session.entries.findIndex(entry => entry.entryId === entryId);
  if (index === -1) return session;
  const next = change(session.entries[index]);
  if (next === session.entries[index]) return session;
  const entries = [...session.entries];
  entries[index] = next;
  return { ...session, entries };
}

function lockSet(session, entryId, setId, now) {
  if (session.pausedAt != null) return session;
  const entry = session.entries.find(value => value.entryId === entryId);
  const set = entry?.sets.find(value => value.id === setId);
  if (!set || set.done || entry.pain || validateSet(E.exercise(entry.id), set)) return session;
  const completed = { ...set, done: true };
  for (const key of ['weight', 'reps', 'rpe', 'rir', 'distance']) {
    if (completed[key] !== '' && completed[key] != null) completed[key] = String(valueOf(completed[key]));
  }
  const next = editEntry(session, entryId, value => ({ ...value, sets: value.sets.map(item => item.id === setId ? completed : item) }));
  // Superset rounds rest after the last linked movement for that round.
  const round = entry.sets.filter(value => value.type === 'Working').findIndex(value => value.id === setId);
  const pairedPending = entry.superset && next.entries.some(value => value.entryId !== entryId && value.superset === entry.superset &&
    !value.pain && value.sets.filter(item => item.type === 'Working')[round]?.done === false);
  return set.type === 'Working' && !pairedPending ? T.startRest(next, valueOf(entry.rest) || 0, now) : next;
}

function substitutions(id, { equipment, easier = false, harder = false, strict = false } = {}) {
  const current = E.exercise(id);
  if (!current) return [];
  const rank = ['Beginner', 'Intermediate', 'Advanced'];
  const level = item => rank.indexOf(item.level);
  const score = item => (item.pattern === current.pattern ? 8 : 0) +
    item.primary.filter(muscle => current.primary.includes(muscle)).length * 4 +
    item.secondary.filter(muscle => current.primary.includes(muscle)).length * 2 +
    (item.kind === current.kind ? 2 : 0) + (item.equipment === current.equipment ? 1 : 0);
  return exercises.filter(item => item.id !== id && (!equipment || equipment.includes(item.equipment)) &&
    (strict ? item.pattern === current.pattern || item.primary.some(muscle => current.primary.includes(muscle)) :
      item.pattern === current.pattern || item.primary.some(muscle => current.primary.includes(muscle)) || item.id === current.alt) &&
    (!easier || level(item) < level(current) || item.id === current.easier) &&
    (!harder || level(item) > level(current) || item.id === current.harder))
    .sort((a, b) => Number(b.id === (easier ? current.easier : harder ? current.harder : null)) -
      Number(a.id === (easier ? current.easier : harder ? current.harder : null)) || score(b) - score(a) || a.name.localeCompare(b.name));
}

function estimateSetMinutes(movement, reps, rest) {
  const active = movement?.kind === 'minutes' ? Number(reps) : movement?.kind === 'seconds' ? Number(reps) / 60 : Number(reps) * 4 / 60;
  return Math.max(0.5, active + valueOf(rest || 0) / 60);
}

function adjustWorkout(user, sessionId, options) {
  const { mode, minutes, equipment } = options;
  return changeSession(user, sessionId, original => {
    if (mode === 'short' && !numeric(minutes, 5, 120)) return original;
    let session = original;
    if (mode === 'busy' || mode === 'home') {
      // Work backwards so completed-set splits never shift a pending replacement.
      for (let index = session.entries.length - 1; index >= 0; index--) {
        const entry = session.entries[index];
        const movement = E.exercise(entry.id);
        if (!movement || entry.pain || !entry.sets.some(set => !set.done) || equipment.includes(movement.equipment)) continue;
        const match = substitutions(entry.id, { equipment, strict: true })
          .find(candidate => user.profile.level !== 'Absolute beginner' || candidate.level === 'Beginner');
        if (match) session = E.replaceWorkoutExercise({ ...user, active: session }, sessionId, index, match.id).active;
      }
    }
    if (mode === 'recovery') {
      session = { ...session, entries: session.entries.map(entry => {
        const pending = entry.sets.filter(set => !set.done);
        const keep = Math.ceil(pending.length / 2);
        return { ...entry, originalSetCount: entry.originalSetCount ?? entry.sets.length,
          sets: [...entry.sets.filter(set => set.done), ...pending.slice(0, keep).map(set => ({
            ...set, type: 'Working', weight: '', reps: String(Math.max(1, Math.floor((Number(set.reps) || 1) * 0.8))), rpe: '', rir: '',
          }))] };
      }) };
    }
    if (mode === 'short') {
      // Budget the remaining time, giving each unfinished exercise one turn before adding extra sets.
      let budget = Math.max(0, Number(minutes) - T.elapsed(session, options.now) / 60000);
      const pending = session.entries.map(entry => entry.sets.filter(set => !set.done));
      const keep = new Set();
      const rounds = Math.max(0, ...pending.map(sets => sets.length));
      for (let round = 0; round < rounds; round++) {
        session.entries.forEach((entry, index) => {
          const set = pending[index][round];
          if (!set || entry.pain) return;
          const cost = estimateSetMinutes(E.exercise(entry.id), set.reps, entry.rest);
          if (cost <= budget) { budget -= cost; keep.add(set.id); }
        });
      }
      const entries = session.entries.map(entry => ({
        ...entry, originalSetCount: entry.originalSetCount ?? entry.sets.length, sets: entry.sets.filter(set => set.done || keep.has(set.id)),
      })).filter(entry => entry.sets.length || entry.pain);
      if (!entries.length) return original;
      session = { ...session, targetMinutes: Number(minutes), entries };
    }
    return { ...session, mode };
  });
}

function lastPerformance(history, id) {
  for (let i = history.length - 1; i >= 0; i--) {
    const session = history[i];
    const entries = session.entries.filter(entry => entry.id === id);
    if (entries.length) return { session, entries };
  }
  return null;
}

function progression(user, entry, now) {
  const movement = E.exercise(entry.id);
  if (!movement) return { action: 'hold', message: 'Exercise details are unavailable.' };
  const latest = lastPerformance(user.history, entry.id);
  if (entry.pain || latest?.entries.some(item => item.pain)) {
    return { action: 'stop', message: 'Pain was reported. Stop this exercise. Seek qualified advice if pain persists or is concerning.' };
  }
  const day = E.getDay(user, E.dateKey(new Date(now)));
  if(day.recovery?.pain) return {action:'stop',message:'Today’s check-in reported pain or concerning symptoms. Avoid increasing effort and stop any painful movement.'};
  const poorRecovery = day.energy === 1 || day.soreness >= 4 || (day.sleep > 0 && day.sleep < 6) ||
    latest?.session.energy === 'Low' || latest?.session.difficulty === 'Very hard';
  if (!E.usesExternalLoad(movement) || movement.kind !== 'reps' || entry.id === 'pullup') {
    return { action: 'hold', message: poorRecovery ? 'Keep the effort easy or take a rest day.' : movement.easier ?
      'Use the easier variation if you cannot complete comfortable, controlled reps or holds.' : 'Repeat a comfortable effort before progressing.' };
  }
  const done = latest?.entries.flatMap(item => item.sets.filter(set => set.done && set.type === 'Working')) || [];
  const targetMin = Number(entry.target) || 8;
  const targetMax = Number(entry.maxReps) || targetMin + 2;
  const pending = latest?.entries.some(item => item.sets.some(set => !set.done && set.type === 'Working') || item.originalSetCount > item.sets.length);
  const lastLoad = done.length ? Number(done.at(-1).weight) : NaN;
  if (!Number.isFinite(lastLoad) || !done.length) return { action: 'hold', message: latest ? 'Working sets were missed last time. Repeat a comfortable load first.' : 'Start light and log controlled working sets.' };
  const hard = done.some(set => (set.rpe && Number(set.rpe) >= 9) || (set.rir !== '' && set.rir != null && Number(set.rir) <= 1));
  const increment = Number(user.workoutPrefs?.increments?.[movement.equipment]);
  if (poorRecovery || hard || done.some(set => Number(set.reps) < targetMin)) {
    const weight = increment > 0 && lastLoad >= increment && increment / lastLoad <= 0.2 ? Math.round((lastLoad - increment) * 1000) / 1000 : undefined;
    return { action: 'reduce', weight, message: weight === undefined ? 'Use a lighter available load or rest. Recent effort or recovery suggests easing back.' :
      `Consider ${weight} kg. Recent effort or recovery suggests one available step down.` };
  }
  const comfortable = done.every(set => Number(set.reps) >= targetMax && Number(set.weight) === lastLoad &&
    ((set.rir != null && set.rir !== '' && Number(set.rir) >= 2) || (set.rpe && Number(set.rpe) <= 8)));
  if (!pending && comfortable && increment > 0 && lastLoad > 0 && increment / lastLoad <= 0.1 &&
    !['Absolute beginner', 'Beginner'].includes(user.profile.level)) {
    const weight = Math.round((lastLoad + increment) * 1000) / 1000;
    return { action: 'increase', weight, message: `Consider ${weight} kg. All working sets reached ${targetMax} reps with reserve. Confirm before applying.` };
  }
  return { action: 'hold', message: pending ? 'Repeat the load and complete the planned working sets first.' :
    `Repeat ${lastLoad} kg and aim for controlled reps in the ${targetMin}–${targetMax} range.` };
}

function sessionMetrics(session, history = [], now = Date.now()) {
  const sets = E.finishedSets(session);
  const ids = [...new Set(sets.map(set => set.exercise))];
  const metrics = {
    sets: sets.length, exercises: ids.length, volume: E.volume(session),
    duration: session.durationMs ?? T.elapsed(session, session.ended ?? now),
    muscles: [...new Set(ids.flatMap(id => E.exercise(id)?.primary || []))],
    records: [],
  };
  const sessionIndex = history.findIndex(item => item.id === session.id);
  const before = sessionIndex < 0 ? history.filter(item => !session.ended || !item.ended || item.ended < session.ended) : history.slice(0, sessionIndex);
  const lastSame = session.routineId
    ? before.filter(item => item.routineId === session.routineId).at(-1)
    : before.filter(item => item.name === session.name).at(-1);
  metrics.previous = lastSame ? { sets: E.finishedSets(lastSame).length, volume: E.volume(lastSame) } : null;
  const pastSets = before.flatMap(E.finishedSets);
  for (const id of ids) {
    const movement = E.exercise(id);
    if (!movement || id === 'pullup') continue;
    const loaded = E.usesExternalLoad(movement);
    const metric = set => loaded ? Number(set.weight) : Number(set.reps);
    const working = candidate => candidate.exercise === id && candidate.type !== 'Warm-up' && Number.isFinite(metric(candidate)) && metric(candidate) > 0;
    const current = sets.filter(working).map(metric);
    const pastBest = pastSets.reduce((best, set) => working(set) ? Math.max(best, metric(set)) : best, 0);
    if (current.length && pastBest > 0 && Math.max(...current) > pastBest) {
      metrics.records.push({ id, name: movement.name, value: Math.max(...current), unit: loaded ? 'kg' : movement.kind });
    }
  }
  return metrics;
}

function performanceSeries(history, id) {
  const movement = E.exercise(id);
  if (!movement) return [];
  const field = E.usesExternalLoad(movement) ? 'weight' : 'reps';
  return history.flatMap(session => {
    const values = E.finishedSets(session).filter(set => set.exercise === id && set.type !== 'Warm-up' && set[field] !== '')
      .map(set => Number(set[field])).filter(Number.isFinite);
    return values.length ? [{ id: session.id, date: session.date, value: movement.id === 'pullup' ? Math.min(...values) : Math.max(...values) }] : [];
  }).slice(-10);
}

function warmupLoads(weight, bar) {
  if (!numeric(weight, 1, 1000) || !numeric(bar, 0, 1000) || valueOf(bar) >= valueOf(weight)) return [];
  const base = valueOf(bar);
  return [...new Set([0.45, 0.65, 0.8].map(factor => base + Math.floor((Math.max(base, valueOf(weight) * factor) - base) / 2.5) * 2.5))]
    .filter(load => load > 0).map((load, index) => ({ load, reps: [8, 5, 3][index] }));
}

function planWorkout(user, routineId, date) {
  if (!user.plan.some(routine => routine.id === routineId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return user;
  const day = new Date(`${date}T12:00:00`);
  if (!Number.isFinite(day.getTime()) || E.dateKey(day) !== date) return user;
  const old=user.workoutSchedule;
  const missed=old && old.date < E.dateKey() && (old.date!==date || old.routineId!==routineId);
  return { ...user, workoutSchedule: { routineId, date },
    ...(missed?{workoutPlans:[...(user.workoutPlans||[]),old]}:{}) };
}

function saveWorkout(user, sessionId, review, now) {
  const active = user.active;
  if (active?.id !== sessionId) return user;
  const next = E.finishSession(user, sessionId, now, { ...review, durationMs: T.elapsed(active, now) });
  if(next===user || !next.workoutSchedule || next.workoutSchedule.routineId!==active.routineId)return next;
  return { ...next, workoutSchedule:null, workoutPlans:[...(next.workoutPlans||[]),{...next.workoutSchedule,completedDate:active.date,completedSessionId:active.id}] };
}

module.exports = { types, homeEquipment, numeric, valueOf, restoreWorkoutData, validateSet, move, changeSession,
  editEntry, lockSet, substitutions, adjustWorkout, progression, sessionMetrics, performanceSeries, warmupLoads, planWorkout, saveWorkout };
