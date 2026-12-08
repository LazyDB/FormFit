const E=require('../engine');
const trees=[
  {id:'push',label:'Push-ups',icon:'body-outline'},
  {id:'pull',label:'Pull-ups',icon:'barbell-outline'},
  {id:'squat',label:'Squats',icon:'accessibility-outline'},
  {id:'core',label:'Core stability',icon:'shield-outline'},
  {id:'plank',label:'Plank endurance',icon:'hourglass-outline'},
  {id:'cardio',label:'Walking and running',icon:'footsteps-outline'},
  {id:'mobility',label:'Mobility',icon:'flower-outline'},
  {id:'strength',label:'General strength',icon:'fitness-outline'},
];
const definitions=[
  ['wall','push','Wall push-up',[],['wallpush'],4,'reps','Foundation','Stand near the wall. Keep your body aligned and use a small range.'],
  ['high-incline','push','High incline', ['wall'],['inclinepush'],4,'reps','Foundation','Use a fixed counter or high rail. Choose a height that keeps the effort comfortable.',true],
  ['low-incline','push','Lower incline',['high-incline'],['inclinepush'],4,'reps','Developing','Use a stable lower support only when control feels comfortable.',true],
  ['kneeling','push','Knee push-up',['high-incline'],['kneepush'],4,'reps','Developing','Brace gently from knees to shoulders and lower within a comfortable range.'],
  ['eccentric','push','Controlled descent',['low-incline|kneeling'],['pushup'],2,'reps','Developing','Lower slowly to a mat and reset from your knees. Use assisted resets.',true],
  ['first-push','push','First full push-up',['low-incline|kneeling'],['pushup'],1,'reps','Developing','Keep the load manageable. Stop before form changes.'],
  ['five-push','push','Five controlled push-ups',['first-push'],['pushup'],5,'reps','Developing','Use your ordinary working sets. Leave a comfortable margin.'],
  ['ten-push','push','Ten controlled push-ups',['five-push'],['pushup'],10,'reps','Advanced','Log regular practice. Break the session into manageable sets.'],
  ['fifteen-push','push','Push-up endurance',['ten-push'],['pushup'],15,'reps','Advanced','Use a regular controlled set. Skip attempts that require straining.'],
  ['pull-pattern','pull','Pulling pattern',[],['pulldown','bandrow'],6,'reps','Foundation','Start with a light band row or pulldown and keep shoulders relaxed.'],
  ['assisted-pull','pull','Assisted pull-up',['pull-pattern'],['pullup'],3,'reps','Developing','Use generous machine assistance. Follow the machine setup instructions.'],
  ['first-pull','pull','First unassisted pull-up',['assisted-pull'],['pullup'],1,'zeroAssist','Advanced','Only count a previously logged comfortable set with 0 kg assistance.'],
  ['seat','squat','Supported sit-to-stand',[],['chairsquat'],5,'reps','Foundation','Use a stable chair and optional hand support.'],
  ['squat-control','squat','Loaded squat pattern',['seat'],['goblet','legpress'],6,'reps','Developing','Use a light, familiar load and keep the depth comfortable.'],
  ['squat-stable','squat','Split stance',['seat'],['split'],5,'reps','Developing','Hold a fixed support. Keep both feet well planted.'],
  ['core-foundation','core','Dead bug control',[],['deadbug'],4,'reps','Foundation','Breathe steadily and keep the trunk still.'],
  ['core-bridge','core','Bridge stability',['core-foundation'],['bridge'],6,'reps','Developing','Lift the hips slowly through a comfortable range.'],
  ['core-side','core','Side support',['core-foundation'],['sideplank'],12,'seconds','Developing','Start with bent knees. Stop before your shoulder or trunk loses alignment.'],
  ['plank-knee','plank','Knee plank',[],['plank'],12,'seconds','Foundation','Use a mat and keep breathing through the hold.'],
  ['plank-full','plank','Forearm plank',['plank-knee'],['fullplank'],15,'seconds','Developing','Choose a comfortable hold and finish before losing form.'],
  ['plank-steady','plank','Steady 30-second hold',['plank-full'],['fullplank'],30,'seconds','Advanced','Count a regular hold, without testing your limit.'],
  ['walk-foundation','cardio','Comfortable walk',[],['walk'],5,'minutes','Foundation','Walk somewhere familiar at a pace that allows conversation.'],
  ['walk-steady','cardio','Build a walking rhythm',['walk-foundation'],['walk'],12,'minutes','Developing','Use an easy pace and take breaks as needed.'],
  ['walk-distance','cardio','One kilometre on foot',['walk-foundation'],['walk','walk-jog'],1,'distance','Developing','Record a familiar walking or walk–run route at a comfortable pace.'],
  ['gentle-jog','cardio','Comfortable walk–jog',['walk-steady'],['walk-jog'],5,'minutes','Developing','Alternate short easy jogging intervals with walking. Walk throughout if that suits you better.'],
  ['mobility-start','mobility','Gentle mobility',[],['stretch'],3,'minutes','Foundation','Move slowly and stay within a comfortable range.'],
  ['mobility-steady','mobility','Mobility practice',['mobility-start'],['stretch'],6,'minutes','Developing','Choose relaxed movements and breathe naturally.'],
  ['strength-row','strength','Controlled row',[],['row','dbrow','bandrow'],6,'reps','Foundation','Pick a version using equipment you have. Keep the effort comfortable.'],
  ['strength-press','strength','Controlled press',['strength-row'],['chestpress','dbbench','wallpush'],6,'reps','Developing','Use a controlled press with room to stop before strain.'],
  ['strength-hinge','strength','Hip hinge',['strength-row'],['rdl','bridge'],6,'reps','Developing','Bend softly at the knees and practise moving at the hips.'],
];
const skillNodes=definitions.map(([id,tree,name,requires,exercises,target,metric,difficulty,instructions,tagged],i)=>({
  id,tree,name,requires:requires.map(path=>path.split('|')),exercises,target,metric,difficulty,instructions,tagged:!!tagged,
  reward:difficulty==='Foundation'?55:difficulty==='Developing'?75:100,index:i,
}));
const index=new Map(skillNodes.map(node=>[node.id,node]));
function validateTree(nodes){
  const byId=new Map(nodes.map(node=>[node.id,node]));
  if(byId.size!==nodes.length)return 'Duplicate skill ID';
  const visiting=new Set(),done=new Set();
  function check(id){
    if(!byId.has(id))return `Unknown prerequisite ${id}`;
    if(visiting.has(id))return `Cyclic prerequisite ${id}`;
    if(done.has(id))return '';
    visiting.add(id);
    for(const prior of byId.get(id).requires.flat()){
      const issue=check(prior);
      if(issue)return issue;
    }
    visiting.delete(id);done.add(id);
    return '';
  }
  for(const node of nodes){
    if(!node.exercises.length||node.exercises.some(id=>!E.exercise(id)))return `Unknown exercise in ${node.id}`;
    const issue=check(node.id);
    if(issue)return issue;
  }
  return '';
}

function prerequisitesMet(node,states,ability){
  return ability[node.tree]===node.id || node.requires.every(group=>group.some(id=>states[id]?.done));
}

function evidence(node,session){
  if(node.tagged&&session.adventureSkill!==node.id)return 0;
  let best=0;
  for(const row of session.rows){
    if(!row.working||!node.exercises.includes(row.exercise)||row.set.type==='Failure'||Number(row.set.rpe)>=9||(row.set.rir!==''&&row.set.rir!=null&&Number(row.set.rir)<1))continue;
    if(node.metric==='zeroAssist'&&(row.set.weight===''||row.set.weight==null||Number(row.set.weight)!==0))continue;
    const value=node.metric==='distance'?Number(row.set.distance):Number(row.set.reps);
    if(Number.isFinite(value))best=Math.max(best,value);
  }
  return best;
}
function calculate(sessions,ability={}){
  const states={};
  for(const node of skillNodes){
    const available=prerequisitesMet(node,states,ability);
    const candidates=sessions.map(session=>({id:session.id,date:session.date,value:evidence(node,session)}));
    const prerequisiteDates=ability[node.tree]===node.id?[]:node.requires.map(group=>group.map(id=>states[id]?.date).filter(Boolean).sort()[0]).filter(Boolean);
    const earliest=prerequisiteDates.sort().at(-1);
    const completion=candidates.find(value=>value.value>=node.target&&(!earliest||value.date>=earliest));
    const best=candidates.reduce((value,item)=>Math.max(value,item.value),0);
    states[node.id]={available,progress:Math.min(best,node.target),done:!!(available&&completion),
      date:available?completion?.date:undefined,source:available?completion?.id:undefined};
  }
  return states;
}
function allowedExercise(profile,node){
  const gear={
    'Home (bodyweight)':['Bodyweight'],
    'Home (bands)':['Bodyweight','Band'],
    'Home (dumbbells)':['Bodyweight','Dumbbell'],
  }[profile.equipment];
  return node.exercises.find(id=>!gear||gear.includes(E.exercise(id)?.equipment));
}
function practice(user,nodeId,now){
  const node=index.get(nodeId);
  const id=node&&allowedExercise(user.profile,node);
  if(!id||user.active||node.metric==='zeroAssist'||user.adventure?.settings?.enabled!==true)return user;
  const movement=E.exercise(id);
  const reps=movement.kind==='reps'?Math.min(node.target,5):movement.kind==='seconds'?Math.min(node.target,15):node.metric==='distance'?8:Math.min(node.target,8);
  const routine={name:`Practice · ${node.name}`,exercises:[{...E.prescribe(id,user.profile),sets:1,reps}]};
  const session=E.startSession(routine);
  return {...user,active:{...session,started:now,date:E.dateKey(new Date(now)),adventureSkill:node.id}};
}
module.exports={trees,skillNodes,index,validateTree,prerequisitesMet,evidence,calculate,allowedExercise,practice};
