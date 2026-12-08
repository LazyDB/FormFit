const E = require('../engine');
const M = require('../progress/measurements');
const T = require('../progress/training');
const R = require('../progress/recovery');
const P = require('../progress/reports');
const G = require('../nutrition/planner');
const D = require('../nutrition/diary');
const S = require('../adventure/skills');
const { coachingContext } = require('../health/integrations');

const defaults = { frequency:'Daily', tone:'Supportive', training:true, nutrition:true, recovery:true, skills:true,
  briefing:true, weekly:true, gamification:true, reminders:true };
const prefs = user => ({...defaults,...user.coach?.preferences});
const strategies = {
  Recomposition:'Compare strength, waist and consistent training.',
  'Muscle gain':'Track comparable strength sets, regular meals and recovery.',
  'Weight gain':'Review longer-term weight and meal patterns alongside recovery.',
  'Fat loss':'Consider several weeks of logs and sustainable habits.',
  'Weight maintenance':'Review your usual weight range and training routine.',
  Strength:'Compare controlled repetitions and loads on the same exercise.',
  Endurance:'Compare time and distance at a sustainable effort.',
  'General fitness':'Balance manageable movement, regular meals and recovery.',
};
function symptoms(text) {
  if (/\b(chest (pain|pressure|tightness)|faint(ed|ing)?|passed out|blacked out|severe breathlessness|severe (shortness of breath|difficulty breathing)|(can['’]?t|cannot) breathe)\b/i.test(text)) return 'urgent';
  if (/\b(pain|painful|hurts?|injur(y|ed))\b/i.test(text)) return 'pain';
  return null;
}
function plateau(index,id,end) {
  const movement=E.exercise(id);
  if(!movement||!E.usesExternalLoad(movement)||movement.kind!=='reps'||id==='pullup')return null;
  const days=new Map();
  for(const session of T.performances(index,id)){
    if(session.date>end||session.date<D.dateShift(end,-55))continue;
    const valid=session.rows.filter(row=>row.set.type==='Working'&&row.volume>0&&
      (M.has(row.set.rir)?Number(row.set.rir)>=0&&Number(row.set.rir)<=10:Number(row.set.rpe)>=1&&Number(row.set.rpe)<=10));
    if(!valid.length)continue;
    const best=valid.reduce((a,b)=>Number(b.set.weight)>Number(a.set.weight)||
      Number(b.set.weight)===Number(a.set.weight)&&Number(b.set.reps)>Number(a.set.reps)?b:a);
    days.set(session.date,{date:session.date,load:Number(best.set.weight),reps:Number(best.set.reps),
      effort:M.has(best.set.rir)?10-Number(best.set.rir):Number(best.set.rpe)});
  }
  const sample=[...days.values()].slice(-4), first=sample[0];
  return sample.length===4&&M.daySpan(first.date,sample[3].date)>=21&&
    sample.every(point=>point.load===first.load&&point.reps===first.reps&&Math.abs(point.effort-first.effort)<=1)?
    {id,count:4,load:first.load,reps:first.reps,from:first.date,to:sample[3].date}:null;
}
function build(user,date=E.dateKey(),days=7,health=null) {
  const history=(user.history||[]).filter(item=>D.validDate(item?.date)&&item.date<=date&&Array.isArray(item.entries)&&
    item.entries.every(entry=>entry&&Array.isArray(entry.sets)));
  const index=T.indexHistory(history), records=T.records(index);
  const range=M.windowFor(date,days), report=P.rangeReport(user,index,records,range);
  const day=E.getDay(user,date), recovery=R.recoveryDay(day), readiness=R.readiness(user,date,index.sessions);
  const symptom=user.coach?.safety?.[date];
  const caution=symptom==='urgent'?'urgent':symptom==='pain'||user.coach?.break?.reason==='Injury'||user.active?.entries?.some(entry=>entry.pain)||
    readiness.state==='Stop the painful activity'?'pain':readiness.state==='Consider a lighter day'?'light':null;
  const schedule=user.workoutSchedule;
  const routines=user.plan.filter(item=>item.exercises.length);
  const scheduled=routines.find(item=>item.id===schedule?.routineId);
  const validSchedule=scheduled&&D.validDate(schedule.date);
  const routine=day.activity?.rest?null:validSchedule&&schedule.date<=date?scheduled:routines[index.sessions.length%routines.length];
  const target=E.targets(user.profile,user.nutrition?.targets,user.nutrition?.context);
  const mealPlan=user.nutrition?.plans?.[G.weekKey(date)];
  const budget=mealPlan?G.budget(G.grocery(mealPlan,user.nutrition?.pantry,user.nutrition?.prices?.[mealPlan.currency])):null;
  const adventure=user.adventure?.settings?.enabled?user.adventure:null;
  const skillHistory=index.sessions.filter(item=>!item.entries.some(entry=>entry.pain)&&!user.days[item.date]?.recovery?.pain);
  const skillProgress=S.calculate(skillHistory,adventure?.ability||{});
  const skill=S.skillNodes.find(item=>(adventure?.settings.trees||['push']).includes(item.tree)&&skillProgress[item.id]?.available&&
    !skillProgress[item.id].done&&S.allowedExercise(user.profile,item)&&
    (!['Absolute beginner','Beginner'].includes(user.profile.level)||item.difficulty==='Foundation'));
  const last=index.sessions.at(-1);
  return {date,range,healthContext:coachingContext(user,health,date,range.start),profile:user.profile,preferences:prefs(user),index,records,report,day,recovery,readiness,caution,
    plan:{routine,schedule:validSchedule?schedule:null,missed:!!(validSchedule&&schedule.date<date),active:user.active||null},
    last,gap:last?M.daySpan(last.date,date):null,target,mealPlan,budget,settings:G.settings(user,target),skill,skillProgress,
    quests:adventure&&prefs(user).gamification?Object.values(adventure.quests||{}).flat().filter(item=>
      !item.expired&&!item.earned&&!item.abandoned&&item.start<=date&&item.end>=date):[],
    focus:strategies[user.profile.goal]||strategies['General fitness']};
}
module.exports={build,prefs,defaults,strategies,symptoms,plateau};
