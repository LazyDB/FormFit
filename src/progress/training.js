const E = require('../engine');
const { exercises } = require('../exercises/catalog');
const { validateSet } = require('../workouts/model');
const { elapsed } = require('../workouts/timing');
const M = require('./measurements');

const regionNames = {
  chest: 'Chest', upperBack: 'Upper back', lats: 'Lats', traps: 'Trapezius',
  frontDelts: 'Front shoulders', sideDelts: 'Side shoulders', rearDelts: 'Rear shoulders',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abdominals', obliques: 'Obliques',
  lowerBack: 'Lower back', glutes: 'Glutes', quads: 'Quadriceps', hamstrings: 'Hamstrings', calves: 'Calves',
  adductors: 'Adductors', hipFlexors: 'Hip flexors', shins: 'Shins',
};
const knownRegions = {
  Chest:'chest', 'Upper back':'upperBack', Lats:'lats', Biceps:'biceps', Triceps:'triceps', Forearms:'forearms',
  'Lower back':'lowerBack', Glutes:'glutes', Quads:'quads', Hamstrings:'hamstrings', Calves:'calves',
  Adductors:'adductors', 'Hip flexors':'hipFlexors', Shins:'shins',
};

function region(muscle, exercise) {
  if (muscle === 'Core') return /rotation|lateral flexion/i.test(exercise.pattern) ? 'obliques' : 'abs';
  if (muscle === 'Upper back' && exercise.pattern === 'Shoulder elevation') return 'traps';
  if (muscle === 'Shoulders') {
    if (/Horizontal pull|Shoulder rotation/i.test(exercise.pattern)) return 'rearDelts';
    if (/Shoulder abduction|Shoulder mobility/i.test(exercise.pattern)) return 'sideDelts';
    return 'frontDelts';
  }
  return knownRegions[muscle];
}

function contributions(exercise) {
  if (!exercise || exercise.category !== 'Strength') return [];
  const primary = [...new Set(exercise.primary.map(muscle => region(muscle, exercise)).filter(Boolean))];
  const secondary = [...new Set(exercise.secondary.map(muscle => region(muscle, exercise)).filter(id => id && !primary.includes(id)))];
  return [
    ...primary.map(id => ({ id, role:'primary', weight:1 / primary.length })),
    ...secondary.map(id => ({ id, role:'secondary', weight:0.5 / secondary.length })),
  ];
}
const contributionIndex = new Map(exercises.map(exercise => [exercise.id, contributions(exercise)]));
const weighted = exercise => exercise?.kind === 'reps' && exercise.id !== 'pullup' && E.usesExternalLoad(exercise);
function setVolume(exercise, set) {
  const weight=M.number(set.weight), reps=M.number(set.reps);
  return weighted(exercise) && weight>0 && Number.isInteger(reps) && reps>0 ? weight*reps : null;
}
function estimatedMax(exercise, set) {
  const reps=M.number(set.reps), weight=M.number(set.weight);
  const effort=M.number(set.rpe), reserve=M.number(set.rir);
  const nearLimit=reserve!=null?reserve>=0&&reserve<=2:effort>=8&&effort<=10;
  if (!weighted(exercise) || exercise.category!=='Strength' || !Number.isInteger(reps) || reps<2 || reps>10 || !(weight>0) || !nearLimit) return null;
  return weight*(1+reps/30);
}
function sessions(history) {
  const seen=new Set();
  return history.filter(session=>{
    if (!session?.id || !session.date || !Array.isArray(session.entries) || seen.has(session.id)) return false;
    seen.add(session.id);
    return true;
  }).sort((a,b)=>a.date.localeCompare(b.date)||(a.ended||0)-(b.ended||0));
}
function indexHistory(history) {
  const results=[], byExercise=new Map(), signatures=new Set();
  for (const session of sessions(history)) {
    const seen=new Set(), rows=[];
    for (const entry of session.entries) {
      const movement=E.exercise(entry.id);
      for (const set of entry.sets||[]) {
        if (!set.done || (set.id && seen.has(set.id))) continue;
        if (set.id) seen.add(set.id);
        rows.push({exercise:entry.id,movement,set,working:set.type!=='Warm-up',volume:setVolume(movement,set)});
      }
    }
    if (!rows.length) continue;
    // Earlier identity repairs may have rekeyed a copy of the same session.
    if (session.started && rows.every(row=>row.set.id)) {
      const signature=JSON.stringify([session.started,session.date,rows.map(row=>[
        row.exercise,row.set.id,row.set.type,row.set.weight,row.set.reps,row.set.distance,row.set.rpe,row.set.rir,
      ])]);
      if(signatures.has(signature))continue;
      signatures.add(signature);
    }
    const duration=M.number(session.durationMs) ?? (session.started&&session.ended?elapsed(session,session.ended):null);
    results.push({...session,rows,duration,types:[...new Set(rows.map(row=>row.movement?.category).filter(Boolean))]});
    const groups=new Map();
    for(const row of rows){
      if(!groups.has(row.exercise))groups.set(row.exercise,[]);
      groups.get(row.exercise).push(row);
    }
    for(const [id,group] of groups){
      if(!byExercise.has(id))byExercise.set(id,[]);
      byExercise.get(id).push({id:session.id,date:session.date,name:session.name,rows:group});
    }
  }
  return {sessions:results,byExercise};
}

const maximum=values=>values.reduce((best,value)=>value==null?best:best==null?value:Math.max(best,value),null);
const minimum=values=>values.reduce((best,value)=>value==null?best:best==null?value:Math.min(best,value),null);
const positive=value=>M.number(value)>0?M.number(value):null;
const repBand=reps=>reps<=5?'Load 1–5 reps':reps<=10?'Load 6–10 reps':'Load 11+ reps';
function performances(index, exerciseId) {
  const movement=E.exercise(exerciseId);
  if(!movement)return [];
  return (index.byExercise.get(exerciseId)||[]).map(session=>{
    const working=session.rows.filter(row=>row.working);
    const stats={};
    if(weighted(movement)||movement.pattern==='Carry')stats.load=maximum(working.map(row=>positive(row.set.weight)));
    if(movement.id==='pullup')stats.assistance=minimum(working.map(row=>{
      const value=M.number(row.set.weight);
      return value!=null&&value>=0?value:null;
    }));
    if(movement.kind==='reps')stats.reps=maximum(working.map(row=>positive(row.set.reps)));
    else {
      const times=working.map(row=>positive(row.set.reps)).filter(value=>value!=null);
      stats.duration=times.length?times.reduce((sum,value)=>sum+value,0)*(movement.kind==='minutes'?60:1):null;
      if(movement.kind==='seconds')stats.hold=maximum(times);
      const distances=working.map(row=>positive(row.set.distance)).filter(value=>value!=null);
      if(movement.category==='Cardio'||movement.pattern==='Carry')stats.distance=distances.length?distances.reduce((sum,value)=>sum+value,0):null;
    }
    const volume=working.filter(row=>row.volume!=null);
    if(weighted(movement)){
      stats.volume=volume.length?volume.reduce((sum,row)=>sum+row.volume,0):null;
      stats.estimate=maximum(working.map(row=>estimatedMax(movement,row.set)));
    }
    const bands={};
    for(const row of volume){
      const band=repBand(Number(row.set.reps));
      bands[band]=Math.max(bands[band]||0,Number(row.set.weight));
    }
    return {...session,stats,bands};
  });
}

const statsLabels={load:'Max load',assistance:'Lowest assistance',reps:'Max repetitions',volume:'Working-set volume',
  estimate:'Estimated 1RM',duration:'Session duration',hold:'Longest hold',distance:'Session distance'};
const statUnit={load:'kg',assistance:'kg',reps:'reps',volume:'kg·reps',estimate:'kg',duration:'s',hold:'s',distance:'km'};
function formatStat(value,key,units){
  if(value==null)return '—';
  const unit=statUnit[key]||'kg';
  if(units==='imperial'&&['kg','kg·reps'].includes(unit))return `${M.round(M.displayValue('weight',value,units))} ${unit==='kg'?'lb':'lb·reps'}`;
  if(units==='imperial'&&unit==='km')return `${M.round(value/1.609344,2)} mi`;
  return `${M.round(value)} ${unit}`;
}
function records(index) {
  const output=[];
  for(const id of index.byExercise.keys()){
    const best=new Map();
    for(const session of performances(index,id)){
      for(const [key,value] of [...Object.entries(session.stats),...Object.entries(session.bands)]){
        if(value==null||key==='estimate')continue;
        const last=best.get(key);
        const improved=key==='assistance'?value<last:value>last;
        if(last==null||improved){
          best.set(key,value);
          if(last!=null)output.push({id:`${id}-${session.id}-${key}`,exercise:id,date:session.date,key,value,previous:last,
            unit:statUnit[key]||'kg',label:statsLabels[key]||key});
        }
      }
    }
  }
  return output.sort((a,b)=>b.date.localeCompare(a.date));
}

function summary(rows) {
  const result={workouts:rows.length,working:0,warmup:0,volume:0,volumeRows:0,duration:0,durationRows:0,dayCount:0,
    effort:null,effortRows:0,exercises:{},routines:{}};
  const dates=new Set();
  let rpe=0;
  for(const row of rows){
    dates.add(row.date);
    const routine=row.routineId||row.name;
    result.routines[routine]=(result.routines[routine]||0)+1;
    if(row.duration!=null){result.duration+=row.duration;result.durationRows++;}
    for(const set of row.rows){
      if(!set.working){result.warmup++;continue;}
      result.working++;
      result.exercises[set.exercise]=(result.exercises[set.exercise]||0)+1;
      if(set.volume!=null){result.volume+=set.volume;result.volumeRows++;}
      const effort=M.number(set.set.rpe);
      if(effort>=1&&effort<=10){rpe+=effort;result.effortRows++;}
    }
  }
  result.dayCount=dates.size;
  result.effort=result.effortRows?rpe/result.effortRows:null;
  return result;
}
function muscleMap(history, range) {
  const stats=Object.fromEntries(Object.keys(regionNames).map(id=>[id,{id,sets:0,volume:0,volumeRows:0,last:null,days:new Set(),sessions:new Set(),exercises:new Map()}]));
  for(const session of history){
    if(range.end&&session.date>range.end)continue;
    const inRange=!range.start||session.date>=range.start;
    for(const row of session.rows){
      if(!row.working)continue;
      for(const item of contributionIndex.get(row.exercise)||[]){
        const target=stats[item.id];
        target.last=session.date;
        if(!inRange)continue;
        target.sets+=item.weight;
        if(row.volume!=null){target.volume+=row.volume*item.weight;target.volumeRows++;}
        target.days.add(session.date);
        target.sessions.add(session.id);
        const exercise=target.exercises.get(row.exercise)||{id:row.exercise,role:item.role,sets:0,last:null};
        exercise.sets++;
        exercise.last=session.date;
        target.exercises.set(row.exercise,exercise);
      }
    }
  }
  return stats;
}

function editHistoricalWorkout(user, sessionId, update) {
  return {...user,history:user.history.map(session=>session.id===sessionId?update(session):session)};
}
function editHistoricalSet(user, sessionId, index, setId, changes) {
  return editHistoricalWorkout(user,sessionId,session=>{
    const entry=session.entries[index];
    const set=entry?.sets.find(value=>value.id===setId);
    const movement=E.exercise(entry?.id);
    const next={...set,...changes};
    if(!set || !movement || (next.done&&validateSet(movement,next)))return session;
    for(const key of ['weight','reps','rpe','rir','distance'])if(M.has(next[key]))next[key]=String(M.number(next[key]));
    return {...session,entries:session.entries.map((value,i)=>i!==index?value:{...entry,sets:entry.sets.map(item=>item.id===setId?next:item)})};
  });
}

module.exports={regionNames,contributions,contributionIndex,setVolume,estimatedMax,indexHistory,performances,records,
  statsLabels,statUnit,formatStat,summary,muscleMap,editHistoricalWorkout,editHistoricalSet};
