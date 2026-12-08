const { recordsFor, stepReading } = require('./model');
const { dateKey } = require('../engine');

function coachingContext(user, health, date, start = date) {
  if (!health) return null;
  const sleep = recordsFor(health, 'SleepSession');
  const steps = stepReading(user, health, date);
  const movement = Object.entries(health.buckets?.Steps || {}).filter(([day, bucket]) =>
    day >= start && day <= date && bucket.value != null);
  const nights = new Set(sleep.filter(record => record.date >= start && record.date <= date).map(record => record.date));
  return { steps, sleep: sleep.find(record => record.date === date) ?? null, movementDays: movement.length, sleepNights: nights.size };
}

function movementRewards(user, health, now) {
  const previous = user.healthMovement;
  const prefs = user.healthPrefs;
  if (!health?.granted.includes('Steps') || !prefs?.rewardsSince || !user.adventure?.settings.enabled ||
    prefs.steps === 'manual') return undefined;
  const day = dateKey(new Date(now));
  const today = health.buckets?.Steps?.[day];
  if (!previous && today?.value == null) return undefined;
  const past = previous?.days || {};
  const earned = { ...past };
  if (user.adventure.reconciledDay && day < user.adventure.reconciledDay) return previous;
  const goal = previous?.day === day ? previous.goal : prefs.goal || 6000;
  for (const [date, threshold] of Object.entries(earned)) {
    const bucket = health.buckets?.Steps?.[date];
    if (user.days?.[date]?.activity?.rest || bucket && (bucket.value == null || bucket.value < threshold)) delete earned[date];
  }
  if (today?.value >= goal && health.lastSync >= prefs.rewardsSince && !user.days?.[day]?.activity?.rest) earned[day] = goal;
  if (previous?.day === day && previous.goal === goal && JSON.stringify(past) === JSON.stringify(earned)) return previous;
  return { day, goal, days: earned };
}

function applyMovement(user, health, now) {
  const movement = movementRewards(user, health, now);
  if (movement) return movement === user.healthMovement ? user : { ...user, healthMovement: movement };
  const ledger = user.adventure?.ledger;
  if (ledger?.some(entry => entry.type === 'movementGoal')) {
    return { ...user, healthMovement: undefined, adventure: { ...user.adventure,
      ledger: ledger.filter(entry => entry.type !== 'movementGoal') } };
  }
  return user.healthMovement ? { ...user, healthMovement: undefined } : user;
}

module.exports = { coachingContext, movementRewards, applyMovement };
