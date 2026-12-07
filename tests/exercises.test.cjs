const assert = require('node:assert/strict');
const test = require('node:test');
const { exercises } = require('../src/data');
const E = require('../src/engine');
const L = require('../src/exercises/library');
const { exerciseVideo, resolveVideo } = require('../src/exercises/media');

const legacyIds = 'legpress chestpress pulldown row shoulderpress legcurl chairsquat wallpush inclinepush kneepush pushup plank deadbug bridge dbrow dbpress dbbench goblet rdl lateral curl triceps bandrow bandcurl stepup calf walk bike sideplank squat bench deadlift pullup stretch split fullplank'.split(' ');

test('expanded catalog keeps every legacy ID and contains complete, linked guides', () => {
  assert.ok(exercises.length >= 150);
  assert.equal(new Set(exercises.map(exercise => exercise.id)).size, exercises.length);
  assert.equal(new Set(exercises.map(exercise => exercise.name.toLowerCase())).size, exercises.length);
  for (const id of legacyIds) assert.ok(E.exercise(id), id);
  assert.deepEqual(L.equipment, ['Band', 'Barbell', 'Bodyweight', 'Cable', 'Dumbbell', 'Machine']);
  assert.deepEqual(new Set(exercises.map(exercise => exercise.category)), new Set(['Strength', 'Cardio', 'Mobility']));
  for (const exercise of exercises) {
    assert.match(exercise.id, /^[a-z][a-z0-9-]*$/);
    for (const key of ['name', 'pattern', 'category', 'breathing', 'mistake', 'safety']) assert.ok(exercise[key]);
    for (const key of ['primary', 'setup', 'execution']) assert.ok(exercise[key].length);
    for (const id of [exercise.alt, exercise.easier, exercise.harder].filter(Boolean)) {
      assert.ok(E.exercise(id), `${exercise.id} links to ${id}`);
      assert.notEqual(id, exercise.id);
    }
  }
});

test('instant search combines tokens and all filters, including secondary muscles', () => {
  const match = L.searchExercises({
    query: ' INCLINE   dumbbell ',
    filters: { equipment: 'Dumbbell', level: 'Intermediate', muscle: 'Triceps' },
  });
  assert.deepEqual(match.map(exercise => exercise.id), ['db-incline-press']);
  assert.ok(L.searchExercises({ query: 'single-arm cable row' }).some(exercise => exercise.id === 'cable-single-row'));
  assert.deepEqual(L.searchExercises({ query: 'bike', filters: { equipment: 'Band' } }), []);
});

test('collections and favourites use the same search pipeline', () => {
  assert.equal(L.searchExercises({ view: 'foundations' })[0].id, 'wall-push-hold');
  assert.ok(L.searchExercises({ view: 'foundations' }).some(exercise => exercise.id === 'wallpush'));
  assert.ok(L.searchExercises({ view: 'mobility' }).every(exercise => exercise.category === 'Mobility'));
  assert.deepEqual(L.searchExercises({ view: 'saved', query: 'push', saved: ['wallpush', 'bike', 'missing'] }).map(exercise => exercise.id), ['wallpush']);
  assert.equal(E.exercise('wallpush').harder, 'inclinepush');
});

test('favourites, notes and recent history work with unchanged legacy profiles', () => {
  const legacy = { saved: ['wallpush'] };
  let user = L.toggleFavourite(legacy, 'inclinepush');
  user = L.toggleFavourite(user, 'wallpush');
  assert.deepEqual(legacy.saved, ['wallpush']);
  assert.deepEqual(user.saved, ['inclinepush']);
  user = L.saveExerciseNote(user, 'wallpush', '  Move feet closer  ');
  assert.equal(user.exerciseNotes.wallpush, 'Move feet closer');
  user = L.saveExerciseNote(user, 'wallpush', ' ');
  assert.deepEqual(user.exerciseNotes, {});
  for (const exercise of exercises.slice(0, 25)) user = L.recordExerciseView(user, exercise.id);
  user = L.recordExerciseView(user, 'wallpush');
  assert.equal(user.exerciseRecent.length, 20);
  assert.equal(new Set(user.exerciseRecent).size, 20);
  assert.equal(L.recordExerciseView(user, 'wallpush'), user);
  assert.equal(L.searchExercises({ view: 'recent', recent: user.exerciseRecent })[0].id, 'wallpush');
});

test('guide back navigation restores the picker and avoids variation cycles', () => {
  const root = { fromLibrary: true, path: [], onSelect: () => {} };
  const a = L.openExerciseGuide(root, 'wallpush');
  const b = L.openExerciseGuide(a, 'inclinepush');
  assert.deepEqual(L.backFromExerciseGuide(b), a);
  assert.deepEqual(L.backFromExerciseGuide(a), root);
  assert.deepEqual(L.openExerciseGuide(b, 'wallpush'), a);
  assert.equal(L.backFromExerciseGuide(L.openExerciseGuide(null, 'wallpush')), null);
});

test('adding and replacing exercises preserves finished sessions and honours workout units', () => {
  const user = E.makeUser(E.defaultProfile);
  const routineId = user.plan[0].id;
  const planned = E.addWorkoutExercise(user, 'band-pallof', routineId);
  assert.equal(planned.plan[0].exercises.at(-1).id, 'band-pallof');
  const replacedPlan = E.replaceRoutineExercise(planned, routineId, 0, 'bike');
  assert.deepEqual(replacedPlan.plan[0].exercises[0], { id: 'bike', sets: 1, reps: 10, rest: 0 });
  const first = E.addWorkoutExercise(replacedPlan, 'wallpush');
  first.active.entries[0].sets[0] = { ...first.active.entries[0].sets[0], done: true, rir: '2' };
  const finished = E.finishSession(first, first.active.id, Date.now());
  assert.equal(E.prior(finished, 'wallpush')[0].rir, '2');
  const second = E.addWorkoutExercise(finished, 'wallpush');
  second.active.entries[0].sets[0].rir = '6';
  const appended = E.addWorkoutExercise(second, 'fullplank');
  assert.equal(appended.active.id, second.active.id);
  assert.equal(appended.active.entries.length, 2);
  assert.equal(E.replaceWorkoutExercise(appended, 'stale-session', 0, 'bike'), appended);
  const swapped = E.replaceWorkoutExercise(appended, appended.active.id, 0, 'inclinepush');
  assert.equal(swapped.active.entries[0].sets[0].rir, '');
  const cardio = E.replaceWorkoutExercise(swapped, swapped.active.id, 0, 'bike');
  assert.equal(cardio.active.entries[0].sets.length, 1);
  assert.equal(cardio.active.entries[0].sets[0].reps, '10');
  assert.equal(cardio.active.entries[0].rest, 0);
  assert.equal(E.usesExternalLoad(E.exercise('db-farmer-carry')), true);
  assert.equal(E.usesExternalLoad(E.exercise('bike')), false);
  assert.equal(cardio.history, finished.history);
  assert.equal(cardio.history[0].entries[0].id, 'wallpush');
});

test('media requires attribution and a permitted source, and missing entries stay absent', () => {
  const rights = { credit: 'Example owner', licence: 'Permission recorded' };
  assert.equal(exerciseVideo('wallpush', 'file:///documents/'), null);
  assert.equal(resolveVideo({ url: 'https://example.invalid/clip.mp4' }, ''), null);
  assert.equal(resolveVideo({ ...rights, path: 'demonstrations/../private.mp4' }, 'file:///documents/'), null);
  assert.equal(resolveVideo({ ...rights, url: 'javascript:alert(1)' }, ''), null);
  assert.deepEqual(resolveVideo({ ...rights, path: 'demonstrations/demo.mp4' }, 'file:///documents/'), {
    ...rights, remote: false, uri: 'file:///documents/demonstrations/demo.mp4',
  });
  assert.equal(resolveVideo({ ...rights, url: 'https://example.invalid/clip.mp4' }, '').remote, true);
});
