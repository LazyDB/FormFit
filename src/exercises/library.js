const { exercises, exerciseIndex, levels } = require('./catalog');

const collections = [
  { id: 'foundations', label: 'Start here', description: 'Low-entry movements with simple setups', icon: 'footsteps-outline',
    ids: ['wall-push-hold', 'wallpush', 'inclinepush', 'counter-sit-to-stand', 'chairsquat', 'heel-slide', 'bridge', 'standing-hip-hinge', 'seated-march', 'walk'] },
  { id: 'gym', label: 'Gym machines', description: 'Guided resistance', icon: 'barbell-outline',
    matches: exercise => exercise.equipment === 'Machine' && exercise.category === 'Strength' },
  { id: 'home', label: 'At home', description: 'Bodyweight and bands', icon: 'home-outline',
    matches: exercise => ['Bodyweight', 'Band'].includes(exercise.equipment) && exercise.category === 'Strength' },
  { id: 'cardio', label: 'Cardio', description: 'Build a steady rhythm', icon: 'heart-outline', matches: exercise => exercise.category === 'Cardio' },
  { id: 'mobility', label: 'Mobility', description: 'Explore comfortable ranges', icon: 'body-outline', matches: exercise => exercise.category === 'Mobility' },
];

const sorted = [...exercises].sort((a, b) => a.name.localeCompare(b.name));
const searchIndex = new Map(exercises.map(exercise => [exercise.id, normalize([
  exercise.name, exercise.equipment, exercise.level, exercise.pattern, exercise.category, ...exercise.primary, ...exercise.secondary,
  exercise.equipment === 'Band' ? 'resistance band' : '',
].join(' '))]));
const equipment = [...new Set(exercises.map(exercise => exercise.equipment))].sort();
const muscles = [...new Set(exercises.flatMap(exercise => [...exercise.primary, ...exercise.secondary]))].sort();
const emptyFilters = { equipment: '', muscle: '', level: '' };

function normalize(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function searchExercises({ query = '', view = 'all', filters = emptyFilters, saved = [], recent = [] } = {}) {
  const collection = collections.find(entry => entry.id === view);
  let source = sorted;
  if (view === 'recent') source = recent.map(id => exerciseIndex.get(id)).filter(Boolean);
  if (view === 'saved') {
    const savedIds = new Set(saved);
    source = sorted.filter(exercise => savedIds.has(exercise.id));
  }
  if (collection?.ids) source = collection.ids.map(id => exerciseIndex.get(id)).filter(Boolean);
  if (collection?.matches) source = sorted.filter(collection.matches);
  const tokens = normalize(query).split(' ').filter(Boolean);
  return source.filter(exercise =>
    (!filters.equipment || exercise.equipment === filters.equipment) &&
    (!filters.level || exercise.level === filters.level) &&
    (!filters.muscle || exercise.primary.includes(filters.muscle) || exercise.secondary.includes(filters.muscle)) &&
    tokens.every(token => searchIndex.get(exercise.id).includes(token))
  );
}

function toggleFavourite(user, id) {
  if (!exerciseIndex.has(id)) return user;
  const saved = user.saved || [];
  return { ...user, saved: saved.includes(id) ? saved.filter(entry => entry !== id) : [...saved, id] };
}

function recordExerciseView(user, id) {
  if (!exerciseIndex.has(id) || user.exerciseRecent?.[0] === id) return user;
  return { ...user, exerciseRecent: [id, ...(user.exerciseRecent || []).filter(entry => entry !== id)].slice(0, 20) };
}

function saveExerciseNote(user, id, value) {
  if (!exerciseIndex.has(id)) return user;
  const exerciseNotes = { ...user.exerciseNotes };
  const note = value.trim().slice(0, 1500);
  if (note) exerciseNotes[id] = note;
  else delete exerciseNotes[id];
  return { ...user, exerciseNotes };
}

module.exports = { collections, emptyFilters, equipment, levels, muscles, searchExercises, toggleFavourite, recordExerciseView, saveExerciseNote };

function openExerciseGuide(route, id) {
  const path = route?.path || [];
  const existing = path.lastIndexOf(id);
  const next = existing < 0 ? [...path, id] : path.slice(0, existing + 1);
  return { fromLibrary: false, ...route, path: next };
}

function backFromExerciseGuide(route) {
  return route.fromLibrary || route.path.length > 1 ? { ...route, path: route.path.slice(0, -1) } : null;
}

module.exports.openExerciseGuide = openExerciseGuide;
module.exports.backFromExerciseGuide = backFromExerciseGuide;
