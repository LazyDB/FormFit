const legacy = require('./legacy');
const expanded = require('./expanded');

// Legacy training fields (including kind and muscle) remain available to existing callers.
const original = {
  legpress: ['Squat', 'Quads', 'Glutes,Adductors', 3],
  chestpress: ['Horizontal push', 'Chest', 'Triceps,Shoulders', 2],
  pulldown: ['Vertical pull', 'Lats', 'Biceps,Upper back', 2],
  row: ['Horizontal pull', 'Upper back', 'Lats,Biceps', 2],
  shoulderpress: ['Vertical push', 'Shoulders', 'Triceps', 2],
  legcurl: ['Knee flexion', 'Hamstrings', 'Calves', 2],
  chairsquat: ['Squat', 'Quads', 'Glutes', 1],
  wallpush: ['Horizontal push', 'Chest', 'Triceps,Shoulders', 2],
  inclinepush: ['Horizontal push', 'Chest', 'Triceps,Shoulders', 2],
  kneepush: ['Horizontal push', 'Chest', 'Triceps,Shoulders', 2],
  pushup: ['Horizontal push', 'Chest', 'Triceps,Shoulders,Core', 2],
  plank: ['Anti-extension', 'Core', 'Shoulders,Glutes', 2],
  deadbug: ['Anti-extension', 'Core', 'Hip flexors', 2],
  bridge: ['Hip extension', 'Glutes', 'Hamstrings,Core', 2],
  dbrow: ['Horizontal pull', 'Lats', 'Upper back,Biceps', 2],
  dbpress: ['Vertical push', 'Shoulders', 'Triceps', 1],
  dbbench: ['Horizontal push', 'Chest', 'Triceps,Shoulders', 2],
  goblet: ['Squat', 'Quads', 'Glutes,Core', 2],
  rdl: ['Hinge', 'Hamstrings', 'Glutes,Lower back', 1],
  lateral: ['Shoulder abduction', 'Shoulders', 'Upper back', 1],
  curl: ['Elbow flexion', 'Biceps', 'Forearms', 2],
  triceps: ['Elbow extension', 'Triceps', '', 2],
  bandrow: ['Horizontal pull', 'Upper back', 'Lats,Biceps', 2],
  bandcurl: ['Elbow flexion', 'Biceps', 'Forearms', 2],
  stepup: ['Lunge', 'Quads', 'Glutes,Calves', 2],
  calf: ['Ankle extension', 'Calves', '', 1],
  walk: ['Locomotion', 'Quads', 'Glutes,Calves', 1],
  bike: ['Locomotion', 'Quads', 'Glutes,Calves', 1],
  sideplank: ['Anti-lateral flexion', 'Core', 'Shoulders,Glutes', 2],
  squat: ['Squat', 'Quads', 'Glutes,Core', 2],
  bench: ['Horizontal push', 'Chest', 'Triceps,Shoulders', 2],
  deadlift: ['Hinge', 'Glutes', 'Hamstrings,Quads,Lower back', 2],
  pullup: ['Vertical pull', 'Lats', 'Biceps,Upper back', 2],
  stretch: ['Full-body mobility', 'Shoulders,Calves', 'Glutes', 0],
  split: ['Lunge', 'Quads', 'Glutes,Adductors', 1],
  fullplank: ['Anti-extension', 'Core', 'Shoulders,Glutes', 1],
};

const progressions = {
  'counter-sit-to-stand': [null, 'chairsquat'],
  chairsquat: ['counter-sit-to-stand', 'goblet'],
  goblet: ['chairsquat', 'squat'],
  'wall-push-hold': [null, 'wallpush'],
  wallpush: ['wall-push-hold', 'inclinepush'],
  inclinepush: ['wallpush', 'kneepush'],
  kneepush: ['inclinepush', 'pushup'],
  pushup: ['kneepush', 'decline-push'],
  'decline-push': ['pushup', null],
  plank: ['heel-slide', 'fullplank'],
  fullplank: ['plank', 'plank-shoulder-tap'],
  'heel-slide': [null, 'deadbug'],
  deadbug: ['heel-slide', 'bird-dog'],
  bridge: [null, 'single-leg-bridge'],
  split: ['counter-sit-to-stand', 'db-split-squat'],
  stepup: ['counter-sit-to-stand', 'db-step-up'],
  calf: [null, 'single-leg-calf'],
  'seated-march': [null, 'march'],
  march: ['seated-march', 'step-touch'],
  'step-touch': ['march', null],
  walk: ['seated-march', 'incline-treadmill-walk'],
  bike: ['recumbent-bike', 'stairmill'],
  sideplank: [null, 'full-side-plank'],
  pullup: ['pulldown', null],
  deadlift: ['standing-hip-hinge', null],
  rdl: ['standing-hip-hinge', 'barbell-rdl'],
};

const equipmentSafety = {
  Machine: 'Check the machine labels, lock adjustments in place and start with light resistance.',
  Cable: 'Lock the pulley and attachment in place. Keep clear of the stack on the return.',
  Band: 'Check the band for damage and confirm any anchor cannot slip before loading it.',
  Barbell: 'Practise with light loads. Use appropriate rack safeties or a trained spotter where needed.',
  Dumbbell: 'Choose a load you can set up and put down without losing control.',
  Bodyweight: 'Use a stable surface and stay within a comfortable range.',
};

function makeExercise(base, pattern, primary, secondary, setup, execution) {
  const category = pattern.endsWith('mobility') ? 'Mobility' : pattern === 'Locomotion' ? 'Cardio' : 'Strength';
  const breathing = category === 'Cardio'
    ? 'Breathe rhythmically. At an easy pace you should be able to speak comfortably.'
    : base.kind === 'seconds' || category === 'Mobility'
      ? 'Breathe steadily through the position. Ease the effort if you need to hold your breath.'
      : 'Inhale during the return or before the rep. Exhale through the effort while maintaining control.';
  return {
    ...base, pattern, category, primary: primary.split(','), secondary: secondary ? secondary.split(',') : [],
    setup, execution, breathing, safety: equipmentSafety[base.equipment],
  };
}

const basics = legacy.map(exercise => {
  const [pattern, primary, secondary, setupSteps] = original[exercise.id];
  const setup = setupSteps ? exercise.steps.slice(0, setupSteps) : ['Stand near fixed support with room to move through a pain-free range.'];
  return makeExercise(exercise, pattern, primary, secondary, setup, exercise.steps.slice(setupSteps));
});

const additions = expanded.map(([id, name, equipment, level, pattern, primary, secondary, alt, guide, kind = 'reps']) => {
  const [setup, execution, mistake] = guide.split('|');
  return makeExercise({ id, name, equipment, level, alt, kind, steps: [setup, execution], mistake, muscle: [primary, secondary.split(',')[0]].filter(Boolean).join(' / ') },
    pattern, primary, secondary, [setup], [execution]);
});

const byId = new Map([...basics, ...additions].map(exercise => [exercise.id, exercise]));
const levels = ['Beginner', 'Intermediate', 'Advanced'];

function suggestedVariations(exercise) {
  if (progressions[exercise.id]) return progressions[exercise.id];
  const alternatives = [...byId.values()].filter(candidate =>
    candidate.id !== exercise.id && candidate.pattern === exercise.pattern && candidate.primary.some(muscle => exercise.primary.includes(muscle)));
  const rank = levels.indexOf(exercise.level);
  const easier = alternatives.find(candidate => candidate.id === exercise.alt && levels.indexOf(candidate.level) < rank)
    || alternatives.find(candidate => levels.indexOf(candidate.level) < rank);
  const harder = alternatives.find(candidate => levels.indexOf(candidate.level) > rank);
  return [easier?.id ?? null, harder?.id ?? null];
}

const exercises = [...byId.values()].map(exercise => {
  const [easier, harder] = suggestedVariations(exercise);
  return { ...exercise, easier, harder };
});
const exerciseIndex = new Map(exercises.map(exercise => [exercise.id, exercise]));

module.exports = { exercises, exerciseIndex, levels };
