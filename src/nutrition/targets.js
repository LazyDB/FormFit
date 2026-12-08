const { numeric } = require('./foods');
const method = 'Mifflin–St Jeor resting energy × activity, plus a modest goal adjustment. Weekly training adds a small allowance when outside-training activity is sedentary or light.';

function estimate(profile, context = {}) {
  const { age, height, weight } = profile;
  const bmi = Number(weight) / (Number(height) / 100) ** 2;
  const blocked = !numeric(age, 18, 100) || !numeric(height, 120, 230) || !numeric(weight, 35, 300) ||
    !Number.isFinite(bmi) || bmi < 18.5 || profile.medical || profile.pregnant || context.pregnant || context.special;
  const warning = blocked ? 'Automatic targets are paused. Ask a qualified clinician or dietitian for an individual target.' : null;
  if (blocked) return { bmi, warning, blocked: true, kcal: null, protein: null, fat: null, carbs: null };
  const sexTerm = profile.sex === 'female' ? -161 : profile.sex === 'male' ? 5 : -78;
  const resting = 10 * weight + 6.25 * height - 5 * age + sexTerm;
  const activity = { Sedentary: 1.2, Light: 1.375, Moderate: 1.55, High: 1.725 }[profile.activity] || 1.375;
  const sessions = Math.max(0, Math.min(5, Number(profile.days) || 0));
  const minutes = Math.min(90, Math.max(0, Number(profile.minutes) || 0));
  const training = activity <= 1.375 ? Math.min(150, 3 * Number(weight) * sessions * minutes / 420) : 0;
  const maintenance = resting * activity + training;
  const adjustment = profile.goal === 'Fat loss' && bmi >= 20 ? -Math.min(250, maintenance * 0.10) : ['Muscle gain','Weight gain'].includes(profile.goal) ? 150 : 0;
  const kcal = Math.max(1600, Math.round((maintenance + adjustment) / 50) * 50);
  const gramsPerKg = ['Intermediate', 'Advanced'].includes(profile.level) ? 1.8 : 1.6;
  const protein = Math.round(Math.min(200, weight * gramsPerKg) / 5) * 5;
  const fat = Math.round(kcal * 0.28 / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { bmi, warning, blocked: false, kcal, protein, fat, carbs, maintenance, adjustment, training };
}

function validateManual(values) {
  if (!numeric(values.kcal, 1600, 5000) || !numeric(values.protein, 0, 300) ||
      !numeric(values.carbs, 0, 900) || !numeric(values.fat, 0, 250)) return 'Enter 1,600–5,000 kcal and valid macro amounts.';
  const energy = values.protein * 4 + values.carbs * 4 + values.fat * 9;
  return Math.abs(energy - values.kcal) > Math.max(100, values.kcal * 0.075) ? 'Macro energy needs to match the calorie target approximately.' : '';
}

function targets(profile, manual, context) {
  const automatic = estimate(profile, context);
  if (automatic.blocked || !manual || validateManual(manual)) return automatic;
  return { ...automatic, ...Object.fromEntries(['kcal','protein','carbs','fat'].map(key => [key, Number(manual[key])])), manual: true };
}

module.exports = { targets, validateManual, method };
