const E = require('../engine');

const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const MINUTE = 60000;
const DAY = 24 * 60 * MINUTE;

function programme(routine) {
  const {name,exercises} = E.routineImport(E.routineExport(routine));
  return {format:'formfit-routine-v1',name:name.trim(),exercises};
}

function localStart(date, clock) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const parsed = new Date(date+'T'+clock+':00');
  const actual = [parsed.getHours(),parsed.getMinutes()].map(value=>String(value).padStart(2,'0')).join(':');
  return Number.isFinite(parsed.getTime()) && E.dateKey(parsed)===date && actual===clock ? parsed.toISOString() : null;
}

function canStart(session,now = Date.now()) {
  const start = Date.parse(session.starts_at);
  return !session.cancelled && !session.completed && session.state==='accepted' && now>=start-30*MINUTE && now<=start+DAY;
}

function sessionPhase(session,now = Date.now()) {
  if (session.cancelled) return 'Cancelled';
  if (session.completed) return 'Completed';
  const starts = Date.parse(session.starts_at);
  if (now < starts) return 'Scheduled';
  if (!Number.isFinite(session.minutes)) return 'Started';
  return now < starts + session.minutes * MINUTE ? 'In progress' : 'Ended';
}

function importProgramme(user,sharedId,snapshot) {
  if (!uuidPattern.test(sharedId)) throw Error('The programme identifier is invalid.');
  const id = 'shared-'+sharedId;
  const existing = user.plan.find(routine=>routine.id===id);
  if (existing) return {user,routine:existing,imported:false};
  const routine = {...E.routineImport(JSON.stringify(snapshot)),id};
  return {user:{...user,plan:[...user.plan,routine]},routine,imported:true};
}

function startTraining(user,session,now = Date.now()) {
  if (!uuidPattern.test(session.id) || !canStart(session,now)) throw Error('This session is outside its workout window.');
  const id = 'training-'+session.id;
  if (user.active?.id===id) return user;
  if (user.active || user.history.some(workout=>workout.id===id)) throw Error('Finish your active workout or return to your saved workout.');
  // Start from the session's approved snapshot. An edited library copy stays independent.
  const routine = {...E.routineImport(JSON.stringify(session.snapshot)),id:'shared-'+session.programme_id};
  return {...user,active:{...E.startSession(routine),id,started:now,date:E.dateKey(new Date(now))},
    trainingPending:{...user.trainingPending,[session.id]:id}};
}

function completionQueue(user) {
  const records = new Set((user?.history||[]).map(row=>row.id));
  return Object.entries(user?.trainingPending||{}).filter(([,workout])=>records.has(workout)).map(([session])=>session);
}

function react(row,next) {
  const counts = {like:'likes',celebrate:'celebrates'};
  const out = {...row,mine_reaction:next};
  if (row.mine_reaction) out[counts[row.mine_reaction]] = Math.max(0,out[counts[row.mine_reaction]]-1);
  if (next) out[counts[next]]++;
  return out;
}

module.exports = {programme,localStart,canStart,sessionPhase,importProgramme,startTraining,completionQueue,react};
