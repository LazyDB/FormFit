const E=require('../engine');
const D=require('../nutrition/diary');
const W=require('../workouts/model');
const C=require('./context');

const equipment=['Gym','Home (bodyweight)','Home (bands)','Home (dumbbells)'];
const gyms=['Machine','Cable','Dumbbell','Barbell','Band','Bodyweight'];
const integral=(n,min,max)=>Number.isInteger(Number(n))&&W.numeric(n,min,max);
const shape=scope=>JSON.stringify(scope);
const error=message=>({error:message});
const safeActive=user=>!user.active?.entries.some(entry=>entry.pain);
function replacements(user,id) {
  const choices={'Home (bodyweight)':W.homeEquipment.bodyweight,'Home (bands)':W.homeEquipment.bands,'Home (dumbbells)':W.homeEquipment.dumbbells};
  const beginner=['Absolute beginner','Beginner'].includes(user.profile.level);
  return W.substitutions(id,{strict:true,equipment:choices[user.profile.equipment]}).filter(item=>!beginner||item.level==='Beginner');
}
function snapshot(user,kind) {
  if(kind==='program')return {profile:user.profile,plan:user.plan,workoutSchedule:user.workoutSchedule??null};
  if(kind==='schedule')return {workoutSchedule:user.workoutSchedule??null,workoutPlans:user.workoutPlans??[]};
  return {active:user.active??null};
}
function make(user,input,date,now) {
  if(!input||!['program','schedule','session','replace'].includes(input.kind))return error('This action is unsupported.');
  if(date!==E.dateKey(new Date(now)))return error('Open today’s coach before changing your plan.');
  if(user.coach?.safety?.[date]||user.coach?.break?.reason==='Injury'||user.days[date]?.recovery?.pain||!safeActive(user))return error('Resolve the safety concern before changing a workout.');
  const kind=input.kind;
  const before=snapshot(user,kind);
  if(kind==='schedule'){
    const current=user.workoutSchedule;
    if(!current||!D.validDate(input.date)||input.date<date||input.date>D.dateShift(date,14)||
      input.date===current.date||user.days[input.date]?.activity?.rest||!user.plan.some(item=>item.id===current.routineId&&item.exercises.length))
      return error('Choose a different date within 14 days that is available for this saved routine.');
    const next=W.planWorkout(user,current.routineId,input.date);
    return {before,after:snapshot(next,kind),kind,impact:'Move the existing slot. Historical workouts stay in place.'};
  }
  if(kind==='program'){
    if(user.active)return error('Finish your active workout before changing the programme.');
    if(!integral(input.days,1,5)||!integral(input.minutes,10,90)||!equipment.includes(input.equipment)||
      !Object.hasOwn(C.strategies,input.goal))return error('Choose valid days, time, equipment and a goal.');
    const days=Number(input.days);
    if(days>Number(user.profile.days||2)+1||(['Absolute beginner','Beginner'].includes(user.profile.level)&&days>3))
      return error('Increase by at most one day at a time. Beginner plans support up to three days.');
    const profile={...user.profile,days:String(days),minutes:String(input.minutes),equipment:input.equipment,goal:input.goal};
    const plan=E.plan(profile).slice(0,days);
    if(input.exclude){
      if(!E.exercise(input.exclude))return error('Choose a known exercise to avoid.');
      const gear=profile.equipment==='Gym'?gyms:W.homeEquipment[profile.equipment.includes('bands')?'bands':profile.equipment.includes('dumbbells')?'dumbbells':'bodyweight'];
      for(const routine of plan){
        routine.exercises=routine.exercises.flatMap(entry=>{
          if(entry.id!==input.exclude)return [entry];
          const matched=W.substitutions(entry.id,{equipment:gear,strict:true}).find(item=>
            !['Absolute beginner','Beginner'].includes(profile.level)||item.level==='Beginner');
          return matched?[E.prescribe(matched.id,profile)]:[];
        });
      }
    }
    if(plan.some(item=>!item.exercises.length))return error('This change leaves an empty routine.');
    // A newly generated programme has new routine identities to keep past comparisons accurate.
    const ids=new Map(plan.map((item,index)=>[item.id,'coach-'+now+'-'+index]));
    const revised=plan.map(item=>({...item,id:ids.get(item.id)}));
    const workoutSchedule=user.workoutSchedule?.date>=date&&ids.has(user.workoutSchedule.routineId)?
      {...user.workoutSchedule,routineId:ids.get(user.workoutSchedule.routineId)}:null;
    return {before,after:{profile,plan:revised,workoutSchedule},kind,impact:'Replace the saved routine list with this programme. Review any custom routines or schedule changes shown before applying.'};
  }
  if(user.days[date]?.activity?.rest)return error('Today is marked as rest. Choose a training day for a workout adjustment.');
  const routine=user.plan.find(item=>item.id===input.routineId&&item.exercises.length);
  const active=user.active||(routine&&E.startSession(routine));
  if(!active)return error('Choose a saved routine or start a workout first.');
  const scoped={...user,active};
  if(kind==='replace'){
    if(!user.active)return error('Start a workout before selecting a replacement.');
    const entry=user.active.entries.find(item=>item.entryId===input.entryId);
    const movement=entry&&E.exercise(entry.id);
    const replacement=movement&&replacements(user,entry.id).find(item=>item.id===input.exerciseId);
    if(!replacement||(['Absolute beginner','Beginner'].includes(user.profile.level)&&replacement.level!=='Beginner'))
      return error('Choose a supported replacement for this exercise.');
    const next=E.replaceWorkoutExercise(scoped,active.id,active.entries.indexOf(entry),replacement.id);
    return {before,after:snapshot(next,kind),kind,impact:'Replace unfinished work. Completed sets remain under the original exercise.'};
  }
  const options={mode:input.mode,now};
  if(input.mode==='short'){
    if(!integral(input.minutes,5,120))return error('Enter 5–120 minutes.');
    options.minutes=Number(input.minutes);
  }else if(input.mode==='busy'){
    if(!Array.isArray(input.equipment)||!input.equipment.length||input.equipment.some(id=>!gyms.includes(id)))return error('Choose available equipment.');
    options.equipment=[...new Set(input.equipment)];
  }else if(input.mode!=='recovery')return error('Choose a shorter, busy-gym or recovery session.');
  const next=W.adjustWorkout(scoped,active.id,options);
  if(next.active===active||shape(next.active.entries)===shape(active.entries))return error('No suitable change was found. Try another option.');
  return {before,after:snapshot(next,kind),kind,impact:(user.active?'Only remaining work changes. ':'Confirming starts this adjusted routine. ')+
    'Time is an estimate. Check that alternatives fit your equipment and ability.'};
}
function preview(user,input,date,now) {
  const outcome=make(user,input,date,now);
  if(outcome.error)return outcome;
  return {...outcome,date,input,stamp:shape(outcome.before),owner:user.id};
}
function accept(user,proposal,now) {
  if(!proposal||proposal.kind!==proposal.input?.kind||proposal.owner!==user.id||proposal.stamp!==shape(snapshot(user,proposal.kind)))return error('The source changed. Preview the adjustment again.');
  const next=make(user,proposal.input,proposal.date,now);
  if(next.error)return next;
  // Candidate equipment, set counts, and the short-mode time budget can change while a preview is open.
  const description=value=>value.active?value.active.entries.map(entry=>[entry.id,entry.sets.map(set=>[set.reps,set.weight,set.done,set.type])]):value;
  if(next.kind==='session'||next.kind==='replace'){
    if(shape(description(next.after))!==shape(description(proposal.after)))return error('The preview changed. Review the new session before confirming.');
  }else if(next.kind==='program'){
    if(shape(next.after.plan.map(item=>item.exercises))!==shape(proposal.after.plan.map(item=>item.exercises)))return error('The preview changed. Review it again.');
  }
  return {user:{...user,...next.after,coach:{...user.coach,undo:{kind:next.kind,before:next.before,stamp:shape(next.after)}}}};
}
function undo(user) {
  const saved=user.coach?.undo;
  if(!saved)return error('There is no adjustment to undo.');
  if(saved.stamp!==shape(snapshot(user,saved.kind)))return error('The plan or workout changed since confirmation. Undo would overwrite newer work.');
  return {user:{...user,...saved.before,coach:{...user.coach,undo:null}}};
}
module.exports={preview,accept,undo,replacements,equipment,gyms};
