const E = require('../engine');

function shiftDate(key, count) {
  const date = new Date(key + 'T12:00:00');
  date.setDate(date.getDate() + count);
  return E.dateKey(date);
}

function weekEnding(date, today) {
  const age = Math.max(0, (Date.parse(today) - Date.parse(date)) / 86400000);
  const end = shiftDate(today, -7 * Math.floor(age / 7));
  return Array.from({ length: 7 }, (_, i) => shiftDate(end, i - 6));
}

function nextAction(user, date, today) {
  if (user.active) return { kind: 'resume', session: user.active };
  const day = E.getDay(user, date);
  if (date !== today) return { kind: 'review', day };
  const scheduled = user.plan.find(item => item.id === user.workoutSchedule?.routineId && item.exercises.length);
  if (day.activity?.rest || (scheduled && user.workoutSchedule.date > today)) {
    return { kind: 'recovery', upcoming: scheduled && user.workoutSchedule.date > today ? user.workoutSchedule.date : null };
  }
  const routine = scheduled || user.plan[user.history.length % user.plan.length];
  return routine?.exercises.length ? { kind: 'start', routine } : { kind: 'plan' };
}

module.exports = { shiftDate, weekEnding, nextAction };
