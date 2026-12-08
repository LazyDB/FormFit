const E=require('../engine');
const D=require('../nutrition/diary');
const N=require('../nutrition/analytics');
const T=require('../nutrition/targets');
const M=require('./measurements');
const W=require('./training');
const R=require('./recovery');

const activityLabels={strength:'Strength',cardio:'Cardio',recovery:'Recovery',planned:'Planned',rest:'Rest',nutrition:'Nutrition',
  measurement:'Measurement',photo:'Photo',notes:'Note'};
const preferences=user=>user.progressPrefs || {};
const updatePrefs=(user,patch)=>({...user,progressPrefs:{...preferences(user),...patch}});
const samePose=(a,b)=>(a?.pose||'Unspecified')===(b?.pose||'Unspecified');

function calendar(user,index) {
  const days={};
  const get=date=>days[date] ||= { date, types:new Set(), sessions:[], measurements:0, photos:0 };
  for(const session of index.sessions) {
    const day=get(session.date);
    day.sessions.push(session);
    if(session.types.includes('Strength'))day.types.add('strength');
    if(session.types.includes('Cardio'))day.types.add('cardio');
    if(session.mode==='recovery'||session.types.includes('Mobility'))day.types.add('recovery');
  }
  for(const plan of [...(user.workoutPlans||[]),user.workoutSchedule].filter(Boolean)) {
    const day=get(plan.date);
    day.types.add('planned');
    day.planned=plan;
  }
  for(const [date,data] of Object.entries(user.days)){
    const extra=data.activity || {};
    const types=[];
    if(data.foods?.length)types.push('nutrition');
    if(data.recovery || data.sleep>0 || data.energy || data.soreness)types.push('recovery');
    if(extra.rest)types.push('rest');
    if(extra.note || data.nutritionNote || data.recovery?.notes)types.push('notes');
    if(types.length){
      const day=get(date);
      for(const type of types)day.types.add(type);
      day.note=extra.note;
      day.rest=extra.rest;
    }
  }
  for(const record of user.measurements || [])if(record.date){const day=get(record.date);day.types.add('measurement');day.measurements++;}
  for(const photo of user.photos || [])if(photo.date&&!photo.deleting){const day=get(photo.date);day.types.add('photo');day.photos++;}
  return days;
}

function rangeReport(user,index,records,range) {
  const rows=M.between(index.sessions,range);
  const training=W.summary(rows);
  const prior=M.previousWindow(range);
  const previous=prior?W.summary(M.between(index.sessions,prior)):null;
  const length=range.start?M.daySpan(range.start,range.end)+1:30;
  const nutrition=N.trends(user,range.end,Math.max(1,length));
  const sleep=R.recoverySeries(user,range,'sleep');
  const energy=R.recoverySeries(user,range,'energy');
  const averages=points=>points.length?points.reduce((sum,point)=>sum+point.value,0)/points.length:null;
  const measurements=['weight','waist','chest','hips'].flatMap(id=>{
    const points=M.between(M.series(user.measurements||[],id),range);
    return points.length>=2?[{id,change:points.at(-1).value-points[0].value,count:points.length}]:[];
  });
  const planned=[...(user.workoutPlans||[]),user.workoutSchedule].filter(Boolean);
  const relevantPlans=[...new Map(M.between(planned,range).map(plan=>[`${plan.date}-${plan.routineId}`,plan])).values()];
  const steady = [...index.byExercise.keys()].find(id=>{
    const last=M.between(W.performances(index,id),range).filter(session=>session.stats.load>0&&session.stats.reps>0).slice(-3);
    return last.length===3 && last.every(session=>session.stats.load===last[0].stats.load&&session.stats.reps===last[0].stats.reps);
  });
  return {range,length,training,previous,nutrition,steadyStrength:steady?E.exercise(steady)?.name:null,sleep:averages(sleep),sleepCount:sleep.length,energy:averages(energy),energyCount:energy.length,
    measurements, records:M.between(records,range), muscles:W.muscleMap(index.sessions,range),planned:relevantPlans.length,
    mealPlanDays:new Set(Object.values(user.nutrition?.plans||{}).flatMap(plan=>M.between(plan.days,range).map(day=>day.date))).size,
    completedPlans:relevantPlans.filter(plan=>plan.completedSessionId?
      index.sessions.some(session=>session.id===plan.completedSessionId):
      index.sessions.some(session=>session.date===(plan.completedDate||plan.date)&&session.routineId===plan.routineId)).length};
}
function insights(user,report) {
  const messages=[];
  const {training,nutrition,previous,records,measurements}=report;
  const weight=measurements.find(item=>item.id==='weight');
  const waist=measurements.find(item=>item.id==='waist');
  const strength=records.some(record=>record.key==='load' || record.key==='reps');
  if(strength && weight && Math.abs(weight.change)<1) messages.push('A strength record improved while your recorded weight stayed within 1 kg during this period.');
  if(strength && waist && waist.change< -1) messages.push('A strength record improved and your recorded waist measurement decreased. Review both trends over multiple check-ins.');
  if(previous && training.dayCount>previous.dayCount) messages.push(`You trained on ${training.dayCount} days, compared with ${previous.dayCount} in the previous equal-length period.`);
  const goal=T.targets(user.profile,user.nutrition?.targets,user.nutrition?.context);
  if(goal.protein && nutrition.protein?.count>=3 && nutrition.protein.value<goal.protein*.85) {
    messages.push(`Protein averaged below your current target on ${nutrition.protein.count} days with complete nutrient values. Review any unlogged meals before changing your plan.`);
  }
  if(report.sleepCount>=3 && report.sleep<6) messages.push(`Recorded sleep averaged ${M.round(report.sleep)} hours over ${report.sleepCount} check-ins. Consider recovery before adding training load.`);
  if(training.workouts && user.plan?.length) {
    const plannedRegions=new Set(user.plan.flatMap(routine=>(routine.exercises||[]).flatMap(entry=>
      (W.contributionIndex.get(entry.id)||[]).filter(item=>item.role==='primary').map(item=>item.id))));
    const gaps=[...plannedRegions].filter(id=>report.muscles[id].sets===0);
    if(gaps.length) messages.push(`Your saved routines include ${gaps.slice(0,3).map(id=>W.regionNames[id]).join(', ')} work. No completed sets for these regions were logged in this period.`);
  }
  if(!strength&&training.workouts>=3&&report.steadyStrength)messages.push(`${report.steadyStrength} has the same maximum recorded load and reps across three comparable sessions. Review form and recovery before changing targets.`);
  if(!messages.length)messages.push(training.workouts||nutrition.logged?'Keep logging consistently to make comparisons more useful.':'Log a workout, nutrition or recovery check-in to begin a report.');
  return messages;
}
function milestones(user,index) {
  const output=[];
  const push=user.checkins?.find(item=>item.full>0);
  const firstPush=index.byExercise.get('pushup')?.find(item=>item.rows.some(row=>Number(row.set.reps)>0));
  if(push||firstPush||user.skills?.full>0) output.push({id:'first-push',label:'First full push-up',detail:push?.date || firstPush?.date || 'Existing skill baseline'});
  const pull=index.byExercise.get('pullup')?.find(item=>item.rows.some(row=>M.number(row.set.weight)===0&&Number(row.set.reps)>0));
  if(pull)output.push({id:'first-pull',label:'First logged unassisted pull-up',detail:pull.date});
  const plank=W.performances(index,'fullplank').reduce((best,item)=>Math.max(best,item.stats.hold||0),0);
  if(plank>0)output.push({id:'plank',label:'Longest logged forearm plank',detail:`${plank} seconds`});
  const logged=new Set(index.sessions.map(item=>item.date)).size;
  for(const target of [5,10,25,50,100])if(logged>=target)output.push({id:`days-${target}`,label:`${target} training days logged`,detail:'Counts distinct days with a completed workout'});
  for(const goal of preferences(user).goals || []){
    const value=goal.metric==='weight'?M.series(user.measurements||[],'weight').at(-1)?.value:logged;
    const met=value!=null&&(goal.direction==='at-most'?value<=goal.target:value>=goal.target);
    const formatted=amount=>goal.metric==='weight'?M.format('weight',amount,preferences(user).units):`${amount} training days`;
    output.push({id:goal.id,label:goal.name,detail:`${met?'Reached':'In progress'} · ${value==null?'no data':formatted(value)} / ${formatted(goal.target)}`});
  }
  return output;
}
function reportText(report, options={}) {
  const {training,nutrition,range}=report;
  const top=Object.values(report.muscles).filter(item=>item.sets>0).sort((a,b)=>b.sets-a.sets).slice(0,3);
  const lines=[`FormFit report · ${range.start} to ${range.end}`,`Workouts: ${training.workouts} across ${training.dayCount} days`,
    `Working sets: ${training.working} · Warm-up sets: ${training.warmup}`,
    training.durationRows?`Recorded training: ${Math.round(training.duration/60000)} min (${training.durationRows} workouts)`:'Recorded duration unavailable',
    training.volumeRows?`Working-set volume: ${W.formatStat(training.volume,'volume',options.units)}`:'Applicable volume unavailable',
    `Nutrition logging: ${nutrition.logged}/${report.length} days`];
  if(nutrition.protein)lines.push(`Protein: ${M.round(nutrition.protein.value)} g average (${nutrition.protein.count} days with complete nutrient values)`);
  if(nutrition.calories)lines.push(`Calories: ${M.round(nutrition.calories.value)} kcal average (${nutrition.calories.count} days with complete nutrient values)`);
  if(report.sleepCount)lines.push(`Sleep: ${M.round(report.sleep)} h average (${report.sleepCount} check-ins)`);
  if(report.mealPlanDays)lines.push(`Days covered by a meal plan: ${report.mealPlanDays}`);
  if(report.planned)lines.push(`Planned workouts: ${report.completedPlans}/${report.planned} completed`);
  if(top.length)lines.push(`Top training regions: ${top.map(item=>W.regionNames[item.id]).join(', ')}`);
  if(report.records.length)lines.push(`Personal records improved: ${report.records.length}`);
  if(options.measurements)for(const point of report.measurements)lines.push(`${M.byId.get(point.id).label} change: ${M.format(point.id,point.change,options.units)}`);
  return lines.join('\n');
}
function exportsFor(user,report,includeMeasurements) {
  const range=report.range;
  const selected=M.between(W.indexHistory(user.history).sessions,range);
  return JSON.stringify({
    period:range,
    workouts:selected.map(({id,date,name,entries,durationMs,routineId})=>({
      id,date,name,durationMs,routineId,
      entries:entries.map(({id,sets})=>({id,sets:sets.map(({id,done,type,weight,reps,distance,rir,rpe})=>({id,done,type,weight,reps,distance,rir,rpe}))})),
    })),
    ...(includeMeasurements?{measurements:M.between(user.measurements||[],range).map(({notes,...record})=>record)}:{}),
  },null,2);
}

module.exports={activityLabels,preferences,updatePrefs,samePose,calendar,rangeReport,insights,milestones,reportText,exportsFor};
