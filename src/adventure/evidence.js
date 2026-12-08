const E=require('../engine');
const F=require('../nutrition/foods');
const D=require('../nutrition/diary');
const W=require('../progress/training');
const P=require('../progress/reports');
const R=require('../progress/recovery');
const S=require('./skills');
const C=require('./periods');

const skillExercises=new Set(S.skillNodes.flatMap(node=>node.exercises));
const foodKey=item=>item.entryId||JSON.stringify([item.id,item.name,item.qty,item.meal]);
const checkinKey=item=>item.id||JSON.stringify([item.date,item.full,item.knee]);
const milestoneEligible=id=>['first-push','first-pull','plank'].includes(id)||/^days-\d+$/.test(id);
function recoveryEvidence(day){
  const data=R.recoveryDay(day);
  return ['sleep','quality','energy','fatigue','stress'].filter(key=>data[key]!=null).length>=2;
}
function balanced(foods){
  const groups=new Map();
  for(const entry of foods){
    const meal=D.mealOf(entry);
    if(!groups.has(meal))groups.set(meal,[]);
    groups.get(meal).push(entry);
  }
  return [...groups.values()].some(items=>{
    const ids=new Set(items.map(item=>item.id||item.name?.trim().toLowerCase()).filter(Boolean));
    const total=F.totals(items);
    return ids.size>=2&&F.macroKeys.every(key=>total[key]>0&&total.missing[key]===0);
  });
}
function captureBaseline(user,day,now){
  const current=E.getDay(user,day);
  const index=W.indexHistory(user.history||[]);
  return {
    cutoff:now,
    sessions:(user.history||[]).map(item=>item.id),
    food:(current.foods||[]).map(foodKey),
    recovery:recoveryEvidence(current),
    water:Number(current.water)||0,
    milestones:P.milestones(user,index).map(item=>item.id).filter(milestoneEligible),
    checkins:(user.checkins||[]).filter(item=>item.date>=day).map(checkinKey),
  };
}
function safeRows(session,category){
  return session.rows.filter(row=>row.working&&(!category||row.movement?.category===category)&&row.set.type!=='Failure'&&
    !(Number(row.set.rpe)>=9)&&!(row.set.rir!==''&&row.set.rir!=null&&Number(row.set.rir)<1));
}
function cardioMinutes(rows){
  return rows.reduce((sum,row)=>sum+(row.movement?.kind==='minutes'?Math.max(0,Number(row.set.reps)||0):0),0);
}

function buildEvidence(user,adventure,today){
  const {joinedDate:join,baseline}=adventure;
  const freezes=adventure.dayFreezes||{};
  const full=W.indexHistory(user.history||[]);
  const eligible=day=>typeof day==='string'&&day>=join&&day<=today&&!C.pausedOn(day,adventure.pauses||[]);
  const fixedIds=new Set(baseline.sessions);
  const completed=full.sessions.filter(session=>eligible(session.date)&&!fixedIds.has(session.id)&&(!freezes[session.date]||freezes[session.date].sessions.includes(session.id))&&
    (!session.ended||session.ended>=baseline.cutoff)&&!session.entries.some(entry=>entry.pain)&&!user.days[session.date]?.recovery?.pain);
  const confirmed=completed.map(session=>({...session,rows:safeRows(session)})).filter(session=>session.rows.length);
  const ids=new Map(confirmed.map(session=>[session.id,session]));
  const source=[];
  const buckets={workoutDays:[],cardioDays:[],skillDays:[],mobilityDays:[],recoveryDays:[],nutritionDays:[],balancedDays:[],
    hydrationDays:[],reviewWeeks:[],prepDays:[],recordDays:[],guides:[],skillsCompleted:[],habitDays:[],habitWeeks:[],
    pushSkills:[],strengthSkills:[],firstPush:[],scheduledDays:[],gentleDays:[],walkDistance:[],movementGoalDays:[]};
  const record=(metric,date,id=date,value=1)=>buckets[metric].push({date,id,value});
  function add(type,id,date){source.push({type,key:`${type}/${id}`,date});}
  if(user.healthPrefs?.rewardsSince){
    for(const date of Object.keys(user.healthMovement?.days||{})){
      if(eligible(date)&&!user.days[date]?.activity?.rest&&!user.days[date]?.recovery?.pain){
        add('movementGoal',date,date);
        record('movementGoalDays',date);
      }
    }
  }
  const scheduled=[...(user.workoutPlans||[]),user.workoutSchedule].filter(Boolean);
  const scheduledWeeks=new Set(scheduled.filter(plan=>eligible(plan.date)&&!user.days[plan.date]?.activity?.rest).map(plan=>C.weekOf(plan.date)));
  for(const session of confirmed){
    const restDay=user.days[session.date]?.activity?.rest;
    const strength= session.rows.filter(row=>row.movement?.category==='Strength').length;
    const plannedStrength=session.entries.filter(entry=>E.exercise(entry.id)?.category==='Strength')
      .reduce((sum,entry)=>sum+entry.sets.filter(set=>set.type!=='Warm-up').length,0);
    const mobility= session.rows.some(row=>row.movement?.category==='Mobility'&&Number(row.set.reps)>0);
    if(session.mode==='recovery'||mobility){add('recovery',session.id,session.date);record('gentleDays',session.date);}
    if(mobility)record('mobilityDays',session.date);
    if(strength>=Math.max(1,Math.ceil(plannedStrength/2))&&session.routineId&&session.mode!=='recovery'){
      if(!restDay){add('workout',session.id,session.date);record('workoutDays',session.date);}
      const planned=scheduled.find(item=>item.routineId===session.routineId&&item.date===session.date&&(!item.completedSessionId||item.completedSessionId===session.id));
      if(planned&&!restDay)record('scheduledDays',session.date);
    }
    if(session.rows.some(row=>skillExercises.has(row.exercise))){
      if(!restDay){add('skill',session.id,session.date);record('skillDays',session.date);}
    }
    if(cardioMinutes(session.rows.filter(row=>row.movement?.category==='Cardio'))>=5){
      add('cardio',session.id,session.date);record('cardioDays',session.date);
    }
    const distance=session.rows.filter(row=>['walk','treadmill-walk','walk-jog'].includes(row.exercise)).reduce((sum,row)=>sum+Math.max(0,Number(row.set.distance)||0),0);
    if(distance>0)record('walkDistance',session.date,session.id,distance);
  }
  for(const item of W.records(full)){
    if(!eligible(item.date)||user.days[item.date]?.activity?.rest)continue;
    if(item.key!=='load'&&item.key!=='reps'||item.key==='reps'&&item.value>20||
        item.key==='load'&&item.previous>0&&item.value/item.previous>1.100001)continue;
    const sessionId=item.id.slice(item.exercise.length+1,-(item.key.length+1));
    const session=ids.get(sessionId);
    if(!session?.rows.some(row=>row.exercise===item.exercise&&row.movement?.category==='Strength'&&
        Number(row.set[item.key==='load'?'weight':'reps'])===item.value))continue;
    add('record',item.id,item.date);record('recordDays',item.date);
  }

  const states=S.calculate(confirmed.filter(session=>!user.days[session.date]?.activity?.rest),adventure.ability||{});
  const nodeRewards=[];
  for(const node of S.skillNodes){
    const state=states[node.id];
    if(!state.done)continue;
    nodeRewards.push({type:'skillNode',key:`skillNode/${node.id}`,date:state.date,xp:node.reward,label:node.name});
    record('skillsCompleted',state.date,node.id);
    if(node.tree==='push')record('pushSkills',state.date,node.id);
    if(node.tree==='strength')record('strengthSkills',state.date,node.id);
    if(node.id==='first-push')record('firstPush',state.date);
  }

  const baselineCheckins=new Set(Array.isArray(baseline.checkins)?baseline.checkins:[]);
  const skillCheckins=(user.checkins||[]).filter(item=>eligible(item.date)&&!baselineCheckins.has(checkinKey(item))&&
    !user.days[item.date]?.activity?.rest&&!user.days[item.date]?.recovery?.pain);
  for(const item of skillCheckins){
    if(Math.max(Number(item.full)||0,Number(item.knee)||0)>0){
      add('skill',`checkin/${item.date}`,item.date);record('skillDays',item.date);
    }
    if(Number(item.full)>0)record('firstPush',item.date);
  }
  const baselineFood=new Set(baseline.food);
  for(const [day,log] of Object.entries(user.days)){
    if(!eligible(day))continue;
    const foods=(log.foods||[]).filter(item=>day!==join||!baselineFood.has(foodKey(item)));
    if(foods.length)record('nutritionDays',day);
    if(balanced(foods)){add('nutrition',day,day);record('balancedDays',day);}
    if(recoveryEvidence(log)&&(day!==join||!baseline.recovery)){add('checkin',day,day);record('recoveryDays',day);}
    const goal=adventure.hydrationGoals?.[day]||adventure.settings.hydration;
    if(Number(log.water)>=goal&&(day!==join||baseline.water<goal)){
      add('hydration',day,day);record('hydrationDays',day);
    }
  }
  for(const event of Object.values(adventure.manual||{})){
    if(!eligible(event.date))continue;
    if(event.type==='education'&&E.exercise(event.exercise)){add('education',`${event.date}/${event.exercise}`,event.date);record('guides',event.date,event.exercise);}
    if(event.type==='prep'){add('prep',event.date,event.date);record('prepDays',event.date);}
    if(event.type==='review'){const week=C.weekOf(event.date);add('review',week,event.date);record('reviewWeeks',event.date,week);}
    if(event.type==='gentle'){add('recovery',`reported/${event.date}`,event.date);record('gentleDays',event.date);}
  }

  const milestoneBaseline=new Set(baseline.milestones);
  const milestoneProgress=P.milestones(user,full).filter(item=>milestoneEligible(item.id)&&!milestoneBaseline.has(item.id));
  for(const item of milestoneProgress){
    let date;
    if(item.id==='first-push'){
      date=confirmed.find(session=>session.rows.some(row=>row.exercise==='pushup'&&Number(row.set.reps)>0))?.date||skillCheckins.find(item=>Number(item.full)>0)?.date;
      if(date)record('firstPush',date);
    }else if(item.id==='first-pull'){
      date=confirmed.find(session=>session.rows.some(row=>row.exercise==='pullup'&&row.set.weight!==''&&row.set.weight!=null&&Number(row.set.weight)===0&&Number(row.set.reps)>0))?.date;
    }else if(item.id==='plank'){
      date=confirmed.find(session=>session.rows.some(row=>row.exercise==='fullplank'&&Number(row.set.reps)>0))?.date;
    }else {
      if(confirmed.length)date=confirmed.at(-1).date;
    }
    if(date)add('milestone',item.id,date);
  }
  for(const [metric,items] of Object.entries(buckets)){
    buckets[metric]=items.flatMap(item=>{
      const freeze=freezes[item.date];
      if(!freeze)return [item];
      const cap=freeze.buckets[metric]?.[item.id];
      return cap==null?[]:[{...item,value:Math.min(item.value,cap)}];
    });
  }
  const habitDates=new Set(['workoutDays','cardioDays','skillDays','gentleDays','recoveryDays','nutritionDays','prepDays','movementGoalDays'].flatMap(metric=>buckets[metric].map(item=>item.date)));
  for(const day of habitDates)record('habitDays',day);
  const weeks=C.weekGroups(habitDates);
  for(const [week,count] of weeks){
    if(count>=2){
      const days=[...habitDates].filter(day=>C.weekOf(day)===week).sort();
      record('habitWeeks',days[1],week);
    }
  }
  return {buckets,
    source:source.filter(item=>!freezes[item.date]||freezes[item.date].source.includes(item.key)),
    nodeRewards:nodeRewards.filter(item=>!freezes[item.date]||freezes[item.date].nodes.includes(item.key)),
    sessions:confirmed,states,scheduledWeeks,scheduled};
}

function checkpoints(evidence,key,window){
  const items=(evidence.buckets[key]||[]).filter(item=>!window||C.inWindow(item.date,window));
  const unique=new Map();
  for(const item of [...items].sort((a,b)=>a.date.localeCompare(b.date))){
    if(!unique.has(item.id))unique.set(item.id,item);
  }
  return [...unique.values()];
}
function score(evidence,key,window){
  return checkpoints(evidence,key,window).reduce((value,item)=>value+item.value,0);
}
module.exports={captureBaseline,balanced,recoveryEvidence,buildEvidence,checkpoints,score};
