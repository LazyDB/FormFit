const E=require('../engine');
const {dateShift}=require('../nutrition/diary');
const V=require('./evidence');
const S=require('./skills');
const C=require('./periods');
const Q=require('./quests');
const L=require('./levels');
const D=require('./definitions');

const defaults={
  enabled:true,showXP:true,showQuests:true,showStreaks:true,showAttributes:true,celebrations:true,haptics:true,motion:true,announce:false,attributes:D.attributes.map(item=>item.id),
  questPrefs:['hydration','nutrition','skill','cardio'],trees:['push','strength','cardio','mobility'],hydration:2000,
};
const prefsKeys=['enabled','showXP','showQuests','showStreaks','showAttributes','celebrations','haptics','motion','announce'];
const questPreferences=['hydration','nutrition','skill','cardio'];
const avatarDefaults={theme:'midnight',avatar:'orbit',border:'halo',title:'trail'};
const defaultAdventure=(user,now)=>({
  version:1,joinedDate:C.dayOf(now),joinedAt:now,baseline:V.captureBaseline(user,C.dayOf(now),now),
  settings:{...defaults},ledger:[],levelHistory:[],manual:{},ability:{},quests:{},pauses:[],
  hydrationGoals:{},dayFreezes:{},cosmetic:{...avatarDefaults},journey:null,journeys:{},celebratedLevel:1,celebratedAchievements:[],
});

function enable(user,now){
  if(user.adventure)return settings(user,{enabled:true},now);
  return reconcile({...user,adventure:defaultAdventure(user,now)},now);
}
function settings(user,patch,now){
  if(!user.adventure)return user;
  const old=user.adventure.settings;
  const next={...old};
  for(const key of prefsKeys)if(typeof patch[key]==='boolean')next[key]=patch[key];
  if(Number.isInteger(patch.hydration)&&patch.hydration>=500&&patch.hydration<=5000)next.hydration=patch.hydration;
  if(Array.isArray(patch.questPrefs))next.questPrefs=[...new Set(patch.questPrefs.filter(value=>questPreferences.includes(value)))];
  if(Array.isArray(patch.attributes))next.attributes=[...new Set(patch.attributes.filter(value=>D.attributes.some(item=>item.id===value)))];
  if(Array.isArray(patch.trees))next.trees=[...new Set(patch.trees.filter(value=>S.trees.some(tree=>tree.id===value)))];
  const pauses=user.adventure.pauses;
  const today=C.dayOf(now);
  if(!old.enabled&&next.enabled){
    const last=pauses.at(-1);
    return reconcile({...user,adventure:{...user.adventure,settings:next,pauses:last?.reason==='disabled'&&!last.end?
      [...pauses.slice(0,-1),{...last,end:today}]:pauses}},now);
  }
  const turningOff=old.enabled&&!next.enabled;
  const paused=turningOff&&!pauses.some(item=>!item.end)?[...pauses,{start:dateShift(today,1),reason:'disabled'}]:pauses;
  let dayFreezes=user.adventure.dayFreezes||{};
  if(turningOff&&!dayFreezes[today]){
    const evidence=V.buildEvidence(user,user.adventure,today);
    const buckets=Object.fromEntries(Object.entries(evidence.buckets).map(([key,items])=>[key,Object.fromEntries(items
      .filter(item=>item.date===today).map(item=>[item.id,item.value]))]));
    dayFreezes={...dayFreezes,[today]:{buckets,source:evidence.source.filter(item=>item.date===today).map(item=>item.key),
      nodes:evidence.nodeRewards.filter(item=>item.date===today).map(item=>item.key),
      sessions:evidence.sessions.filter(item=>item.date===today).map(item=>item.id)}};
  }
  return {...user,adventure:{...user.adventure,settings:next,pauses:paused,dayFreezes}};
}

function applyLimits(source,rewards=D.rewards){
  const unique=new Set(),counts=new Map();
  const results=[];
  for(const event of [...source].sort((a,b)=>a.date.localeCompare(b.date)||a.key.localeCompare(b.key))){
    const rule=rewards[event.type];
    if(!rule||!Number.isFinite(rule.xp)||rule.xp<=0||unique.has(event.key))continue;
    unique.add(event.key);
    const daily=`${event.date}/${event.type}`;
    const count=counts.get(daily)||0;
    if(rule.daily!=null&&count>=rule.daily)continue;
    counts.set(daily,count+1);
    results.push({...event,xp:rule.xp,label:rule.label});
  }
  return results;
}
function achievements(evidence,today){
  return D.catalog.map(item=>{
    const scored=V.checkpoints(evidence,item.metric);
    let progress=0,earnedDate;
    for(const entry of scored){
      progress+=entry.value;
      if(!earnedDate&&progress>=item.target)earnedDate=entry.date;
    }
    return {...item,progress:Math.min(progress,item.target),earnedDate:earnedDate&&earnedDate<=today?earnedDate:null};
  });
}
function reconcileLedger(ledger,eligible,now){
  const next=new Map(eligible.map(event=>[event.key,event]));
  let changed=false;
  const updated=ledger.map(entry=>{
    const desired=next.get(entry.key);next.delete(entry.key);
    if(desired&&entry.active&&entry.xp===desired.xp&&entry.date===desired.date)return entry;
    if(!desired&&!entry.active)return entry;
    changed=true;
    return desired?{...entry,...desired,active:true,changedAt:now}:{...entry,active:false,changedAt:now};
  });
  for(const event of next.values()){
    changed=true;
    updated.push({...event,id:`reward/${event.key}`,active:true,awardedAt:now,changedAt:now});
  }
  return changed?updated:ledger;
}
const total=ledger=>ledger.reduce((sum,entry)=>sum+(entry.active?entry.xp:0),0);

function reconcile(user,now){
  const old=user.adventure;
  if(!old?.settings.enabled)return user;
  const today=C.dayOf(now);
  const horizon=old.furthestDay&&old.furthestDay>today?old.furthestDay:today;
  if(horizon<old.joinedDate)return user;
  // Today's goal stays fixed once that day has been opened.
  const hydrationGoals=old.hydrationGoals[today]!=null?old.hydrationGoals:{...old.hydrationGoals,[today]:old.settings.hydration};
  const adventure={...old,hydrationGoals};
  const evidence=V.buildEvidence(user,adventure,horizon);
  const quests=Q.reconcileQuests(adventure,evidence,today,user);
  const trophies=achievements(evidence,horizon);
  const eligible=[
    ...applyLimits(evidence.source),...evidence.nodeRewards,...quests.rewards,
    ...trophies.filter(item=>item.earnedDate).map(item=>({type:'achievement',key:`achievement/${item.id}`,date:item.earnedDate,xp:item.xp,label:item.name})),
  ];
  const ledger=reconcileLedger(old.ledger,eligible,now);
  const before=L.progression(total(old.ledger)),after=L.progression(total(ledger));
  const highest=Math.max(1,...old.levelHistory.map(item=>item.to));
  const levelHistory=after.level>before.level&&after.level>highest?
    [...old.levelHistory,{id:`level/${after.level}`,from:before.level,to:after.level,date:today,rank:after.rank.name,rankUp:before.rank.name!==after.rank.name}]:old.levelHistory;
  if(hydrationGoals===old.hydrationGoals&&quests.quests===old.quests&&ledger===old.ledger&&levelHistory===old.levelHistory&&today===old.reconciledDay&&horizon===old.furthestDay)return user;
  return {...user,adventure:{...adventure,quests:quests.quests,ledger,levelHistory,reconciledDay:today,furthestDay:horizon}};
}

function activity(user,action,now){
  const old=user.adventure;
  const today=C.dayOf(now);
  if(!old?.settings.enabled||C.pausedOn(today,old.pauses))return user;
  let key;
  if(action.type==='education'){
    if(!E.exercise(action.exercise))return user;
    key=`education/${today}/${action.exercise}`;
  }else if(action.type==='review'){
    const evidence=V.buildEvidence(user,old,today);
    if(!V.score(evidence,'habitDays',C.period('weekly',today)))return user;
    key=`review/${C.weekOf(today)}`;
  }else if(['prep','gentle'].includes(action.type))key=`${action.type}/${today}`;
  else return user;
  if(old.manual[key])return user;
  return {...user,adventure:{...old,manual:{...old.manual,[key]:{type:action.type,date:today,exercise:action.exercise}}}};
}
function togglePause(user,now){
  const old=user.adventure;
  if(!old?.settings.enabled)return user;
  const current=old.pauses.at(-1);
  const today=C.dayOf(now);
  const pauses=current&&!current.end?[...old.pauses.slice(0,-1),{...current,end:today}]:[...old.pauses,{start:dateShift(today,1),reason:'break'}];
  return {...user,adventure:{...old,pauses}};
}
function selectAbility(user,id){
  const node=S.index.get(id);
  if(!node||!user.adventure?.settings.enabled)return user;
  return {...user,adventure:{...user.adventure,ability:{...user.adventure.ability,[node.tree]:id}}};
}

function applyJourney(user,id,action,now){
  const old=user.adventure;
  if(!old?.settings.enabled)return user;
  if(action==='leave')return {...user,adventure:{...old,journey:null}};
  const definition=D.journeys.find(journey=>journey.id===id);
  if(!definition)return user;
  const prior=old.journeys[id];
  const today=C.dayOf(now);
  const item=prior||{start:today,pauses:[]};
  const tail=item.pauses.at(-1);
  const pauses=action==='pause'&&!tail?.end&&tail?item.pauses:
    action==='pause'?[...item.pauses,{start:today}]:tail&&!tail.end?[...item.pauses.slice(0,-1),{...tail,end:today}]:item.pauses;
  return {...user,adventure:{...old,journey:id,journeys:{...old.journeys,[id]:{...item,pauses}}}};
}
function journeyProgress(adventure,evidence,today){
  const definition=D.journeys.find(item=>item.id===adventure.journey);
  const status=adventure.journeys[adventure.journey];
  if(!definition||!status)return null;
  const filtered={buckets:Object.fromEntries(Object.entries(evidence.buckets).map(([key,values])=>
    [key,values.filter(item=>item.date>=status.start&&item.date<=today&&!C.pausedOn(item.date,status.pauses))]))};
  const stages=definition.stages.map(([name,metric,target,detail])=>({name,metric,target,detail,progress:Math.min(target,V.score(filtered,metric))}));
  return {...definition,stages,status,paused:C.pausedOn(today,status.pauses)};
}

function view(user,now){
  const adventure=user.adventure;
  if(!adventure?.settings.enabled)return null;
  const today=C.dayOf(now);
  const horizon=adventure.furthestDay&&adventure.furthestDay>today?adventure.furthestDay:today;
  const evidence=V.buildEvidence(user,adventure,horizon);
  const trophies=achievements(evidence,horizon);
  const level=L.progression(total(adventure.ledger));
  const active=adventure.ledger.filter(item=>item.active);
  const earned=new Set(active.filter(item=>item.type==='achievement').map(item=>item.key.slice('achievement/'.length)));
  const available=L.unlockedCosmetics(level.level,earned);
  const equipped=Object.fromEntries(Object.entries(avatarDefaults).map(([kind,fallback])=>[kind,
    available.find(item=>item.kind===kind&&item.id===adventure.cosmetic[kind])||available.find(item=>item.id===fallback)]));
  const dates=key=>V.checkpoints(evidence,key).map(item=>item.date).filter(date=>date<=today);
  const streaks=[
    {name:'Scheduled training',...C.streak(dates('scheduledDays'),adventure.joinedDate,today,adventure.pauses,1,evidence.scheduledWeeks)},
    {name:'Weekly habits',...C.streak(dates('habitDays'),adventure.joinedDate,today,adventure.pauses,2)},
    {name:'Skill practice',...C.streak(dates('skillDays'),adventure.joinedDate,today,adventure.pauses)},
    {name:'Recovery check-ins',...C.streak(dates('recoveryDays'),adventure.joinedDate,today,adventure.pauses)},
    {name:'Nutrition logging',...C.streak(dates('nutritionDays'),adventure.joinedDate,today,adventure.pauses,2)},
  ];
  const quests=Object.values(adventure.quests).flat();
  return {today,evidence,trophies,level,active,available,equipped,streaks,quests,journey:journeyProgress(adventure,evidence,today),
    paused:adventure.pauses.some(item=>!item.end),attributes:D.attributes.filter(item=>(adventure.settings.attributes||defaults.attributes).includes(item.id)).map(item=>({...item,value:V.score(evidence,item.metric)*item.factor})),
    insight:adventure.pauses.at(-1)?.end===today?'Welcome back. Choose one familiar habit that fits today.':null};
}

function equip(user,id,status){
  const item=status?.available.find(value=>value.id===id);
  if(!user.adventure||!item)return user;
  return {...user,adventure:{...user.adventure,cosmetic:{...user.adventure.cosmetic,[item.kind]:item.id}}};
}
function acknowledge(user,status){
  if(!user.adventure||!status)return user;
  return {...user,adventure:{...user.adventure,celebratedLevel:Math.max(user.adventure.celebratedLevel,status.level.level),
    celebratedAchievements:[...new Set([...user.adventure.celebratedAchievements,...status.trophies.filter(item=>item.earnedDate).map(item=>item.id)])]}};
}
function changed(current,next){
  return next.healthMovement!==current.healthMovement||next.adventure!==current.adventure||next.days!==current.days||next.history!==current.history||
    next.checkins!==current.checkins||next.workoutSchedule!==current.workoutSchedule||next.workoutPlans!==current.workoutPlans||next.profile!==current.profile;
}

module.exports={defaults,questPreferences,enable,settings,applyLimits,achievements,reconcileLedger,total,reconcile,activity,togglePause,
  selectAbility,applyJourney,view,equip,acknowledge,changed};
