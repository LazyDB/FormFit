const { stepReading } = require('../health/model');
const { shiftDate } = require('./model');

function trainingDays(dates, history) {
  const completed = new Set(history.map(session => session.date));
  return dates.filter(date => completed.has(date));
}

function stepSeries(user, health, end) {
  return Array.from({ length: 7 }, (_, index) => {
    const key = shiftDate(end, index - 6);
    return { key, value: stepReading(user, health, key).value };
  });
}

module.exports = { trainingDays, stepSeries };
