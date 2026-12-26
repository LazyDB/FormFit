const {targets}=require('./nutrition/targets');
const {foods,meals}=require('./data.js');
const {exerciseIndex}=require('./exercises/catalog');
let idSequence = 0;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10)+'-'+(idSequence++).toString(36);
const dateKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const finite=(v,min=0,max=1e6)=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(+v)&&+v>=min&&+v<=max;
const exercise=id=>exerciseIndex.get(id);
const usesExternalLoad=e=>!['Bodyweight','Band'].includes(e.equipment)&&(e.kind==='reps'||e.pattern==='Carry');
const defaultProfile={name:'',age:'30',height:'175',weight:'75',sex:'unspecified',goal:'Recomposition',level:'Absolute beginner',activity:'Light',equipment:'Gym',days:'2',minutes:'40',diet:'Omnivore',budget:'90',pushups:'0',kneepushups:'0',medical:false};
function validateProfile(p){if(!String(p.name||'').trim())return 'Enter a profile name.';if(!finite(p.age,18,100)||!finite(p.height,120,230)||!finite(p.weight,35,300))return 'Enter adult age, height (cm) and weight (kg) within supported ranges.';if(!finite(p.budget,0,10000)||!finite(p.pushups,0,500)||!finite(p.kneepushups,0,500))return 'Check budget and push-up entries.';return null;}
function prescribe(id,p){const e=exercise(id);return {id,sets:e.kind==='minutes'?1:p.level==='Advanced'?3:2,reps:e.kind==='minutes'?10:e.kind==='seconds'?15:p.level==='Absolute beginner'?10:12,rest:e.kind==='minutes'?0:90};}
function plan(p){let home=p.equipment==='Home (bodyweight)',band=p.equipment==='Home (bands)',db=p.equipment==='Home (dumbbells)';let ids=home?[['chairsquat','inclinepush','bridge','deadbug','calf'],['stepup','wallpush','split','plank','stretch']]:band?[['chairsquat','inclinepush','bandrow','bridge','deadbug'],['stepup','wallpush','bandcurl','split','plank']]:db?[['goblet','inclinepush','dbrow','bridge','deadbug'],['stepup','dbpress','dbrow','curl','plank']]:[['legpress','chestpress','pulldown','legcurl','plank','shoulderpress'],['chairsquat','row','chestpress','lateral','curl','deadbug']];if(!home&&!band&&!db&&['Intermediate','Advanced'].includes(p.level))ids=[['goblet','dbbench','row','rdl','fullplank','lateral'],['legpress','dbpress','pulldown','legcurl','curl','triceps']];if(p.level==='Absolute beginner'&&+p.pushups===0&&+p.kneepushups===0)ids=ids.map(x=>x.map(id=>id==='inclinepush'?'wallpush':id==='wallpush'?'wall-push-hold':id));if(['General fitness','Endurance'].includes(p.goal))ids=ids.map(x=>+p.minutes<=20?[...x.slice(0,3),'walk']:[...x,'walk']);const beginner=['Absolute beginner','Beginner'].includes(p.level);const n=Math.max(2,Math.min(beginner?3:5,+p.days||2));return Array.from({length:n},(_,i)=>({id:'day'+i,name:'Full Body '+String.fromCharCode(65+i),exercises:ids[i%ids.length].slice(0,+p.minutes<=20?4:7).map(id=>prescribe(id,p))}));}
function sumFood(items){return items.reduce((a,f)=>{const q=+f.qty||0;for(const k of ['kcal','protein','carbs','fat','cost'])a[k]+=(+f[k]||0)*q;return a;},{kcal:0,protein:0,carbs:0,fat:0,cost:0});}
function mealPlan(p,variant=0){const t=targets(p);if(t.blocked)return [];const veg=p.diet==='Vegetarian',vegan=p.diet==='Vegan';const options=vegan?[[7],[8],[10],[4,9]]:veg?[[0,7],[6,8],[2,10],[4,9]]:[[0,7],[1,5,6,8],[2,10],[3,4,9]];let candidates=[];for(const a of options[0])for(const b of options[1])for(const c of options[2])for(const d of options[3]){let base=[a,b,c,d].map(i=>({...meals[i],items:meals[i].items.map(j=>({...foods[j],qty:1}))}));const sum=sumFood(base.flatMap(m=>m.items));const scale=Math.max(.55,Math.min(2,t.kcal/sum.kcal));base=base.map(m=>({...m,items:m.items.map(f=>({...f,qty:Math.round(scale*100)/100}))}));const total=sumFood(base.flatMap(m=>m.items));candidates.push({base,total,score:Math.abs(total.kcal-t.kcal)/100+Math.max(0,t.protein-total.protein)/5+Math.max(0,total.cost-(+p.budget/7))*8});}candidates.sort((a,b)=>a.score-b.score||a.total.cost-b.total.cost);const affordable=candidates.filter(x=>x.total.cost<=+p.budget/7&&x.total.protein>=t.protein*.85);const pool=affordable.length?affordable.slice(0,4):candidates.slice(0,Math.min(2,candidates.length));return pool[variant%pool.length].base;}
function grocery(p){const map={};for(let i=0;i<7;i++)for(const meal of mealPlan(p,i))for(const f of meal.items){if(!map[f.id])map[f.id]={...f,qty:0};map[f.id].qty+=f.qty;}return Object.values(map);}
function makeUser(profile){return {id:uid(),profile,plan:plan(profile),days:{},history:[],measurements:[{id:uid(),date:dateKey(),weight:+profile.weight,waist:null,notes:'Starting profile'}],photos:[],skills:{full:+profile.pushups,knee:+profile.kneepushups},active:null,grocery:{},notes:'',saved:[],checkins:[]};}
function getDay(user,date){return user.days[date]||{foods:[],water:0,steps:0,sleep:0,soreness:0,energy:0};}
function startEntry({id, rest, sets, reps, maxReps, tempo, superset}) {
  return {id, entryId:uid(), rest, target:reps, maxReps, tempo, superset,
    sets:Array.from({length:sets}, () => ({id:uid(), weight:'', reps:String(reps), done:false, type:'Working', rir:''}))};
}
function startSession(routine) {
  return {id:uid(), date:dateKey(), started:Date.now(), name:routine.name, routineId:routine.id, restUntil:0, entries:routine.exercises.map(startEntry)};
}
function addWorkoutExercise(user, exerciseId, routineId = null) {
  const movement = exercise(exerciseId);
  if (!movement) return user;
  const prescription = prescribe(exerciseId, user.profile);
  if (routineId !== null) {
    if (!user.plan.some(routine => routine.id === routineId)) return user;
    return {...user, plan:user.plan.map(routine => routine.id === routineId
      ? {...routine, exercises:[...routine.exercises, prescription]} : routine)};
  }
  if (!user.active) return {...user, active:startSession({name:movement.name, exercises:[prescription]})};
  return {...user, active:{...user.active, entries:[...user.active.entries, startEntry(prescription)]}};
}

function replaceWorkoutExercise(user, sessionId, index, exerciseId) {
  const active = user.active;
  const entry = active?.entries[index];
  const movement = exercise(exerciseId);
  if (active?.id !== sessionId || !entry || !movement || entry.id === exerciseId) return user;
  const prescription = prescribe(exerciseId, user.profile);
  const completed = entry.sets.filter(set => set.done);
  const pendingCount = entry.sets.length - completed.length;
  const compatible = exercise(entry.id)?.kind === movement.kind;
  const replacement = startEntry({...prescription, superset:entry.superset,
    sets:compatible ? pendingCount || prescription.sets : prescription.sets,
    rest:compatible ? entry.rest : prescription.rest});
  const replacementEntries = completed.length ? [
    {...entry, sets:completed, originalSetCount:entry.originalSetCount ?? entry.sets.length}, replacement,
  ] : [replacement];
  return {...user, active:{...active, entries:active.entries.flatMap((value, i) => i === index ? replacementEntries : [value])}};
}

function replaceRoutineEntry(current, exerciseId, profile) {
  const movement = exercise(exerciseId);
  if (!current || !movement || current.id === exerciseId) return current;
  const replacement = prescribe(exerciseId, profile);
  if (current.superset) replacement.superset = current.superset;
  if (exercise(current.id)?.kind === movement.kind) {
    replacement.sets = current.sets;
    replacement.rest = current.rest;
  }
  return replacement;
}

function replaceRoutineExercise(user, routineId, index, exerciseId) {
  const routine = user.plan.find(value => value.id === routineId);
  const current = routine?.exercises[index];
  const replacement = replaceRoutineEntry(current, exerciseId, user.profile);
  if (replacement === current) return user;
  return {...user, plan:user.plan.map(value => value.id === routineId ? {
    ...value, exercises:value.exercises.map((entry, i) => i === index ? replacement : entry),
  } : value)};
}

function finishSession(user, sessionId, ended, review = {}) {
  const session = user.active;
  if (!session || session.id !== sessionId || !finishedSets(session).length) return user;
  if (user.history.some(workout => workout.id === sessionId)) return {...user, active:null};
  const {note, difficulty, energy, durationMs} = review;
  const completed = {...session, ended, note, difficulty, energy, durationMs};
  return {...user, history:[...user.history, completed], active:null};
}
function finishedSets(s){return s.entries.flatMap(e=>e.sets.filter(x=>x.done).map(x=>({...x,exercise:e.id})));}
function volume(s){return finishedSets(s).filter(x=>exercise(x.exercise)?.kind==='reps'&&exercise(x.exercise)?.id!=='pullup'&&exercise(x.exercise)?.equipment!=='Bodyweight'&&exercise(x.exercise)?.equipment!=='Band').reduce((n,x)=>n+(+x.weight||0)*(+x.reps||0),0);}
function prior(user,id) {
  for (let index = user.history.length - 1; index >= 0; index--) {
    const sets = user.history[index].entries.filter(entry => entry.id === id).flatMap(entry => entry.sets.filter(set => set.done));
    if (sets.length) return sets;
  }
  return [];
}
function plateCalc(total,bar){if(!finite(total,0,1000)||!finite(bar,0,1000)||+total<+bar)return null;let left=Math.round((+total-+bar)*50)/100;let result=[];for(const plate of [25,20,15,10,5,2.5,1.25]){let n=Math.floor((left+1e-8)/plate);if(n){result.push(`${n} × ${plate} kg`);left-=n*plate;}}return {plates:result,remainder:Math.round(left*100)/100};}
function insight(u,date){const d=getDay(u,date);if(targets(u.profile,u.nutrition?.targets,u.nutrition?.context).warning)return 'Get advice from a qualified clinician or dietitian before using automated plans.';if(d.recovery?.pain)return 'Pain or concerning symptoms were recorded. Stop any painful activity and avoid increasing effort.';if(d.soreness>=4||d.energy===1||(d.sleep>0&&d.sleep<6))return 'Consider a lighter workout or rest today. Avoid increasing load when unusually tired.';if(u.history.length===0)return 'Start with manageable resistance. Your first session is about learning the movements.';return 'Consistency beats intensity. Review your last sets and add reps only if technique stays controlled.';}
function routineExport(routine){return JSON.stringify({format:'formfit-routine-v1',name:routine.name,exercises:routine.exercises});}
function routineImport(text){let x;try{x=JSON.parse(text)}catch{throw Error('Paste valid Athlune routine JSON.')}if(!x||x.format!=='formfit-routine-v1'||typeof x.name!=='string'||!x.name.trim()||x.name.length>100||!Array.isArray(x.exercises)||!x.exercises.length||x.exercises.length>30)throw Error('Invalid routine format.');for(const e of x.exercises){if(!e||!exercise(e.id)||!finite(e.sets,1,10)||!Number.isInteger(+e.sets)||!finite(e.reps,1,1000)||!finite(e.rest,0,600))throw Error('Routine contains invalid exercises or set targets.');}return {id:uid(),name:x.name,exercises:x.exercises.map(e=>({id:e.id,sets:+e.sets,reps:+e.reps,rest:+e.rest,
  ...(finite(e.maxReps,+e.reps,1000)&&Number.isInteger(+e.maxReps)?{maxReps:+e.maxReps}:{}),
  ...(typeof e.tempo==='string'&&/^\d-\d-\d-\d$/.test(e.tempo)?{tempo:e.tempo}:{}),
  ...(['A','B','C'].includes(e.superset)?{superset:e.superset}:{})}))};}
module.exports={routineExport,routineImport,uid,dateKey,finite,exercise,usesExternalLoad,defaultProfile,validateProfile,targets,plan,prescribe,sumFood,mealPlan,grocery,makeUser,getDay,startSession,addWorkoutExercise,replaceWorkoutExercise,replaceRoutineEntry,replaceRoutineExercise,finishSession,finishedSets,volume,prior,plateCalc,insight};
