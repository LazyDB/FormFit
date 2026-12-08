const test = require('node:test');
const assert = require('node:assert/strict');
const { nextAction, weekEnding } = require('../src/today/model');

const date = '2026-12-08';
const routine = { id: 'r', name: 'Long Workout Name', exercises: [{ id: 'row' }] };
const profile = { plan: [routine], days: {}, history: [] };

test('Today prioritises an active workout, explicit recovery and existing routines', () => {
  const rest = { ...profile, days: { [date]: { activity: { rest: true } } } };
  assert.equal(nextAction(rest, date, date).kind, 'recovery');
  assert.equal(nextAction({ ...rest, active: { name: 'Workout' } }, date, date).kind, 'resume');
  assert.equal(nextAction(profile, date, date).routine, routine);
  assert.equal(nextAction({ ...profile, plan: [] }, date, date).kind, 'plan');
  assert.equal(nextAction(profile, '2026-12-07', date).kind, 'review');
});

test('Today honours a real scheduled workout and shows preparation before its date', () => {
  const scheduled = { ...profile, workoutSchedule: { date: '2026-12-10', routineId: 'r' } };
  assert.deepEqual(nextAction(scheduled, date, date), { kind: 'recovery', upcoming: '2026-12-10' });
  assert.equal(nextAction(scheduled, '2026-12-10', '2026-12-10').kind, 'start');
  assert.equal(nextAction({ ...scheduled, workoutSchedule: { ...scheduled.workoutSchedule, routineId: 'missing' } }, date, date).kind, 'start');
});

test('Calendar shows seven unique local dates and keeps historical selection in view', () => {
  assert.deepEqual(weekEnding('2027-01-02', '2027-01-03'),
    ['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
  assert.ok(weekEnding('2026-11-10', date).includes('2026-11-10'));
  assert.deepEqual(weekEnding('2026-11-10', date), weekEnding('2026-11-04', date));
});
