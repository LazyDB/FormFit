const assert = require('node:assert/strict');
const test = require('node:test');
const E = require('../src/engine');
const W = require('../src/workouts/model');
const T = require('../src/workouts/timing');

const time = new Date('2026-12-07T12:00:00').getTime();
const exercise = (id, sets = 2) => ({ id, sets, reps: 10, rest: 90 });
function profile(...entries) {
  const user = E.makeUser({ ...E.defaultProfile, level: 'Intermediate' });
  user.active = E.startSession({ id: user.plan[0].id, name: 'Test', exercises: entries });
  user.active.started = time;
  return user;
}
function complete(entry, value = {}) {
  return { ...entry, sets: entry.sets.map(set => ({ ...set, done: true, weight: '40', reps: '12', rir: '3', ...value })) };
}

test('legacy snapshots restore active entry identity without rewriting history or discarding timer fields', () => {
  const user = profile(exercise('chestpress'));
  const legacy = JSON.parse(JSON.stringify({ version: 1, activeId: user.id, users: [user] }));
  const active = legacy.users[0].active;
  delete active.entries[0].entryId;
  delete active.entries[0].target;
  active.entries[0].sets[0].done = true;
  active.restUntil = time + 90_000;
  legacy.users[0].exerciseNotes = { chestpress: 'Saved before migration' };
  legacy.users[0].history = [{ ...active, id: 'old-session', ended: time - 1 }];
  const next = W.restoreWorkoutData(legacy);
  assert.equal(next.version, 1);
  assert.equal(next.activeId, user.id);
  assert.equal(next.users[0].active.entries[0].entryId, `${active.id}-0`);
  assert.equal(next.users[0].active.entries[0].sets[0].done, true);
  assert.equal(next.users[0].history, legacy.users[0].history);
  assert.equal(next.users[0].exerciseNotes.chestpress, 'Saved before migration');
  assert.equal(T.remaining(next.users[0].active, time + 5_000), 85_000);
  assert.equal(W.restoreWorkoutData(next), next);
});

test('rest and elapsed time survive background, pause, skip and restart', () => {
  const { active } = profile(exercise('bench'));
  const started = T.startRest(active, 90, time + 10_000);
  assert.equal(T.remaining(started, time + 15_000), 85_000);
  const adjusted = T.restAction(started, 'adjust', time + 15_000, -15);
  assert.equal(T.remaining(adjusted, time + 20_000), 65_000);
  const paused = JSON.parse(JSON.stringify(T.togglePause(adjusted, time + 20_000)));
  assert.equal(T.elapsed(paused, time + 120_000), 20_000);
  assert.equal(T.remaining(paused, time + 120_000), 65_000);
  const resumed = T.togglePause(paused, time + 120_000);
  assert.equal(T.elapsed(resumed, time + 125_000), 25_000);
  assert.equal(T.remaining(resumed, time + 125_000), 60_000);
  assert.equal(T.remaining(resumed, time + 190_000), 0);
  assert.equal(T.remaining(T.restAction(resumed, 'skip', time + 130_000), time + 131_000), 0);
  const manuallyPaused = T.restAction(started, 'pause', time + 20_000);
  const wholePaused = T.togglePause(manuallyPaused, time + 25_000);
  assert.equal(T.togglePause(wholePaused, time + 45_000).restRemaining, 80_000);
});

test('logging validates inputs, understands classifications and starts rest at the end of a superset round', () => {
  const { active } = profile(exercise('bench'), exercise('row'), exercise('walk'));
  const [first, second] = active.entries;
  first.superset = 'A';
  second.superset = 'A';
  const a = first.sets[0];
  const b = second.sets[0];
  assert.equal(W.lockSet(active, first.entryId, a.id, time), active);
  Object.assign(a, { weight: '40,5', rpe: '8', rir: '2' });
  Object.assign(b, { weight: '35' });
  const logged = W.lockSet(active, first.entryId, a.id, time);
  assert.equal(logged.entries[0].sets[0].weight, '40.5');
  assert.equal(logged.restUntil, 0);
  const pair = W.lockSet(logged, second.entryId, b.id, time + 5000);
  assert.equal(pair.restUntil, time + 95_000);
  assert.equal(W.lockSet(pair, second.entryId, b.id, time + 6000), pair);
  const warm = pair.entries[2];
  warm.sets[0].type = 'Warm-up';
  warm.sets[0].distance = '1,25';
  const next = W.lockSet(pair, warm.entryId, warm.sets[0].id, time + 10_000);
  assert.equal(next.restUntil, pair.restUntil);
  assert.equal(next.entries[2].sets[0].distance, '1.25');
  assert.ok(W.validateSet(E.exercise('bench'), { reps: '3.1', weight: '40' }));
  assert.ok(W.validateSet(E.exercise('bench'), { reps: '10', weight: '40', rpe: '0' }));
  assert.ok(W.validateSet(E.exercise('walk'), { reps: '5', distance: 'Infinity' }));
  assert.ok(W.validateSet(E.exercise('bench'), { reps: '10', weight: '0x10' }));
});

test('progression holds for missed sets, reduces high effort, and stops for pain', () => {
  const user = profile(exercise('chestpress'));
  const upcoming = { ...user.active.entries[0], target: 10, maxReps: 12 };
  user.workoutPrefs = { increments: { Machine: '2.5' } };
  assert.equal(W.progression(user, upcoming, time).action, 'hold');
  const prior = { ...user.active, id: 'previous', entries: [complete(upcoming)] };
  user.history = [prior];
  assert.deepEqual(W.progression(user, upcoming, time), {
    action: 'increase', weight: 42.5, message: 'Consider 42.5 kg. All working sets reached 12 reps with reserve. Confirm before applying.',
  });
  prior.entries[0].sets[1].done = false;
  assert.equal(W.progression(user, upcoming, time).action, 'hold');
  prior.entries[0].sets[0].rpe = '9';
  assert.equal(W.progression(user, upcoming, time).weight, 37.5);
  prior.entries[0].sets[0].done = false;
  prior.entries[0].pain = true;
  assert.equal(W.progression(user, upcoming, time).action, 'stop');
  assert.equal(W.progression(user, { ...upcoming, id: 'wallpush' }, time).action, 'hold');
});

test('swaps and adjustment modes retain completed sets under original exercise IDs', () => {
  const user = profile(exercise('chestpress'), exercise('legpress'));
  user.active.entries[0].sets[0].done = true;
  user.active.entries[0].sets[0].weight = '35';
  const previous = user.active.entries[0].sets[0];
  const swap = E.replaceWorkoutExercise(user, user.active.id, 0, 'wallpush');
  assert.equal(swap.active.entries[0].id, 'chestpress');
  assert.deepEqual(swap.active.entries[0].sets, [previous]);
  assert.equal(swap.active.entries[1].id, 'wallpush');
  assert.ok(swap.active.entries[1].sets.every(set => !set.done));
  assert.ok(W.substitutions('chestpress', { equipment: ['Bodyweight'] }).every(item => item.equipment === 'Bodyweight'));
  assert.equal(W.substitutions('pushup', { easier: true })[0].id, 'kneepush');
  for (const options of [{ mode: 'busy', equipment: ['Bodyweight'] }, { mode: 'home', equipment: ['Bodyweight'] },
    { mode: 'recovery' }, { mode: 'short', minutes: 5, now: time + 299_000 }]) {
    const adjusted = W.adjustWorkout(user, user.active.id, options);
    assert.equal(adjusted.history, user.history);
    assert.equal(adjusted.active.entries[0].sets[0], previous);
  }
  const short = W.adjustWorkout(user, user.active.id, { mode: 'short', minutes: 5, now: time + 299_000 });
  assert.equal(short.active.entries.length, 1);
});

test('finish is idempotent and metrics use only earlier real sessions and applicable load', () => {
  const user = profile(exercise('bench'), exercise('walk'), exercise('pullup'));
  user.active.entries[0] = complete(user.active.entries[0], { weight: '50' });
  user.active.entries[1] = complete(user.active.entries[1], { weight: '', reps: '5' });
  user.active.entries[2] = complete(user.active.entries[2], { weight: '25' });
  const a = { ...user.active, id: 'before', entries: [complete(user.active.entries[0], { weight: '45' })], ended: time - 10 };
  user.history = [a];
  user.workoutSchedule = { routineId: user.active.routineId, date: E.dateKey(new Date(time)) };
  const saved = W.saveWorkout(user, user.active.id, { difficulty: 'Hard', note: 'Controlled sets' }, time + 70_000);
  assert.equal(W.saveWorkout(saved, user.active.id, {}, time + 80_000), saved);
  assert.equal(saved.active, null);
  assert.equal(saved.workoutSchedule, null);
  const finished = saved.history.at(-1);
  const metrics = W.sessionMetrics(finished, [...saved.history, { ...a, id: 'later', ended: finished.ended }]);
  assert.equal(metrics.duration, 70_000);
  assert.equal(metrics.volume, 1200);
  assert.equal(metrics.exercises, 3);
  assert.equal(metrics.previous.volume, 1080);
  assert.equal(metrics.records[0].id, 'bench');
  assert.equal(metrics.records.length, 1);
  assert.equal(W.sessionMetrics(finished, [finished]).records.length, 0);
  assert.equal(finished.note, 'Controlled sets');
  assert.deepEqual(W.performanceSeries(saved.history, 'bench').map(point => point.value), [45, 50]);
});

test('routines round-trip advanced targets and beginner plans include accessible push progressions', () => {
  const routine = { name: 'Custom', exercises: [{ ...exercise('chestpress'), maxReps: 13, tempo: '3-1-1-0', superset: 'A' }] };
  assert.deepEqual(E.routineImport(E.routineExport(routine)).exercises, routine.exercises);
  const beginner = E.plan({ ...E.defaultProfile, equipment: 'Home (bodyweight)', goal: 'General fitness', minutes: '20' });
  assert.ok(beginner[0].exercises.some(entry => entry.id === 'wallpush'));
  assert.ok(beginner.every(item => item.exercises.some(entry => entry.id === 'walk')));
  const user = profile(exercise('bench'));
  assert.equal(W.planWorkout(user, user.plan[0].id, '2026-02-30'), user);
  assert.equal(W.planWorkout(user, user.plan[0].id, '2026-12-08').workoutSchedule.date, '2026-12-08');
  assert.deepEqual(W.move(['a', 'b'], 1, -1), ['b', 'a']);
  assert.ok(W.warmupLoads('60', '20').every(item => item.load < 60));
});

test('restore repairs duplicate workout, exercise and set IDs without dropping logged rows', () => {
  const user = profile(exercise('bench'), exercise('bench'));
  const duplicate = 'mxd4se4j6369n46c';
  for (const entry of user.active.entries) {
    entry.entryId = duplicate;
    entry.sets = entry.sets.map((set, index) => ({ ...set, id: duplicate, done: true, weight: String(40 + index) }));
  }
  user.history = [{ ...user.active, id: duplicate }, { ...user.active, id: duplicate }];
  const store = { version: 1, users: [user], activeId: user.id };
  const repaired = W.restoreWorkoutData(store);
  const restored = repaired.users[0];
  assert.equal(new Set(restored.history.map(session => session.id)).size, 2);
  assert.equal(new Set(restored.active.entries.map(entry => entry.entryId)).size, 2);
  const sets = E.prior(restored, 'bench');
  assert.deepEqual(sets.map(set => set.weight), ['40', '41', '40', '41']);
  assert.equal(new Set(sets.map(set => set.id)).size, 4);
  assert.equal(sets[0].id, duplicate);
  assert.equal(W.restoreWorkoutData(repaired), repaired);
});

test('Train routine identities are repaired without removing routines or changing the first scheduled match', () => {
  const user = profile(exercise('bench'));
  const duplicate = 'mxd4se4j6369n46c';
  user.plan = [
    { id: duplicate, name: 'Gym', exercises: [exercise('bench')] },
    { id: duplicate, name: 'Home', exercises: [exercise('wallpush')] },
    { id: 'routine-1', name: 'Existing repair ID', exercises: [exercise('walk')] },
  ];
  user.workoutSchedule = { routineId: duplicate, date: '2026-12-08' };
  const restored = W.restoreWorkoutData({ users: [user] });
  const [gym, home, walk] = restored.users[0].plan;
  assert.equal(gym, user.plan[0]);
  assert.equal(walk, user.plan[2]);
  assert.equal(home.exercises, user.plan[1].exercises);
  assert.equal(new Set([gym.id, home.id, walk.id]).size, 3);
  assert.equal(restored.users[0].workoutSchedule.routineId, gym.id);
  const updated = E.addWorkoutExercise(restored.users[0], 'bike', home.id);
  assert.deepEqual(updated.plan.map(routine => routine.exercises.length), [1, 2, 1]);
  assert.equal(W.restoreWorkoutData(restored), restored);
});
