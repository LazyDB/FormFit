const assert=require('node:assert/strict');
const test=require('node:test');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const E=require('../src/engine');
const A=require('../src/adventure/state');
const L=require('../src/adventure/levels');
const D=require('../src/adventure/definitions');
const Q=require('../src/adventure/quests');
const C=require('../src/adventure/periods');
const S=require('../src/adventure/skills');
const V=require('../src/adventure/evidence');
const W=require('../src/progress/training');

const mon='2026-12-07',tue='2026-12-08',wed='2026-12-09',oldDay='2026-12-06';
const time=(day,hour=10)=>new Date(day+`T${String(hour).padStart(2,'0')}:00:00`).getTime();
const now=time(mon);
const profile=(patch={})=>E.makeUser({...E.defaultProfile,...patch});
const opt=(user=profile())=>A.enable(user,now);
const set=(id,reps=6,weight=0,details={})=>({id,reps:String(reps),weight:String(weight),type:'Working',done:true,rir:'2',...details});
function session(id,date,exercise,sets,patch={}){
  return {id,date,name:'Routine',routineId:'day0',started:time(date,11),ended:time(date,12),durationMs:60_000,
    entries:[{id:exercise,sets}],...patch};
}
function activity(user,type,date,exercise){return A.reconcile(A.activity(user,{type,exercise},time(date,13)),time(date,13));}
const active=(user,type)=>user.adventure.ledger.filter(item=>item.active&&(!type||item.type===type));
const installDay=(user,date,day)=>({...user,days:{...user.days,[date]:{foods:[],water:0,sleep:0,energy:0,soreness:0,...day}}});

test('configurable level thresholds are monotonic, precise and extend past level 100',()=>{
  assert.equal(L.threshold(1),0);
  assert.equal(L.threshold(2),100);
  assert.equal(L.threshold(3),215);
  assert.equal(L.progression(99).level,1);
  assert.equal(L.progression(100).level,2);
  assert.equal(L.progression(L.threshold(4)).rank.name,'Initiate');
  assert.equal(L.progression(L.threshold(100)).rank.name,'Ascendant');
  assert.equal(L.progression(L.threshold(170)).level,170);
  assert.equal(L.progression(150,{base:50,growth:0}).level,4);
  assert.equal(L.progression(-20).xp,0);
});

test('existing and retrodated legacy records stay intact and never backfill launch XP',()=>{
  const original=profile();
  original.history=[session('historical',mon,'bench',[set('old',8,40)],{ended:time(mon,9)}),{
    ...session('legacy',oldDay,'bench',[set('ancient',6,30)]),ended:undefined,
  }];
  original.days[mon]={foods:[{entryId:'meal',id:'f0',kcal:200,qty:1}],water:2500,sleep:8,energy:2};
  const joined=opt(original);
  assert.equal(joined.history,original.history);
  assert.equal(joined.days,original.days);
  assert.equal(joined.measurements,original.measurements);
  assert.equal(A.total(joined.adventure.ledger),0);
  const edited={...joined,history:joined.history.map(item=>item.id==='legacy'?{...item,date:mon}:item)};
  assert.equal(A.total(A.reconcile(edited,time(mon,13)).adventure.ledger),0);
});

test('workout evidence is idempotent across restart, duplicate saves and historical deletion',()=>{
  let user=opt();
  const workout=session('new',mon,'bench',[set('set1',6,40)]);
  user=A.reconcile({...user,history:[workout,workout,{...workout,id:'copied-workout'}]},time(mon,13));
  assert.equal(active(user,'workout').length,1);
  assert.equal(active(user,'workout')[0].xp,100);
  const before=user.adventure.ledger;
  const loaded=JSON.parse(JSON.stringify(user));
  const restarted=A.reconcile(loaded,time(mon,14));
  assert.equal(restarted,loaded);
  assert.equal(A.total(before),A.total(restarted.adventure.ledger));
  const removed=A.reconcile({...restarted,history:[]},time(mon,15));
  assert.equal(active(removed,'workout').length,0);
  assert.equal(removed.adventure.ledger.find(item=>item.type==='workout').active,false);
  const added=A.reconcile({...removed,history:[workout]},time(mon,16));
  assert.equal(added.adventure.ledger.filter(item=>item.type==='workout').length,1);
  assert.equal(active(added,'workout')[0].id,active(user,'workout')[0].id);
});

test('reward rules cap workouts and reject painful or high-effort RPG evidence',()=>{
  const candidates=[
    session('one',mon,'bench',[set('a',6,30)]),session('two',mon,'bench',[set('b',6,30)],{started:time(mon,13)}),
    session('pain',tue,'bench',[set('c',6,32)],{entries:[{id:'bench',pain:true,sets:[set('c',6,32)]}]}),
    session('failure',wed,'bench',[set('d',6,34,{type:'Failure'})]),
  ];
  let user=A.reconcile({...opt(),history:candidates},time(wed,14));
  assert.equal(active(user,'workout').length,1);
  user=installDay(user,mon,{recovery:{pain:true}});
  user=A.reconcile(user,time(wed,15));
  assert.equal(active(user,'workout').length,0);
  const rules={test:{xp:15,daily:1,label:'Configured'}};
  const results=A.applyLimits([{type:'test',date:mon,key:'same'},{type:'test',date:mon,key:'same'},
    {type:'test',date:mon,key:'second'},{type:'test',date:tue,key:'new'}],rules);
  assert.deepEqual(results.map(item=>item.xp),[15,15]);
});

test('hydration and balanced meal rewards require evidence and cap at once per day',()=>{
  let user=opt();
  assert.equal(V.balanced([{id:'f0',meal:'Lunch',qty:1,kcal:200,protein:3,carbs:10,fat:1}]),false);
  const meal=[{entryId:'first',id:'f1',meal:'Lunch',qty:1,kcal:450,protein:18,carbs:40,fat:10},
    {entryId:'second',id:'f2',meal:'Lunch',qty:1,kcal:100,protein:3,carbs:17,fat:2}];
  user=A.reconcile(installDay(user,mon,{foods:meal,water:2000}),time(mon,15));
  assert.equal(active(user,'nutrition').length,1);
  assert.equal(active(user,'hydration').length,1);
  const id=active(user,'hydration')[0].id;
  user=A.reconcile(installDay(user,mon,{foods:[...meal,...meal],water:3000}),time(mon,16));
  assert.equal(active(user,'hydration')[0].id,id);
  assert.equal(active(user,'nutrition').length,1);
  user=A.reconcile(installDay(user,mon,{foods:[],water:1000}),time(mon,17));
  assert.equal(active(user,'nutrition').length,0);
  assert.equal(active(user,'hydration').length,0);
});

test('daily quests prefer the existing schedule, and rest replaces training suggestions',()=>{
  const planned={...profile(),workoutSchedule:{date:mon,routineId:'day0'}};
  const activeUser=opt(planned);
  assert.ok(activeUser.adventure.quests[`daily/${mon}`].some(quest=>quest.rule==='scheduled'));
  const resting=opt(installDay(planned,mon,{activity:{rest:true}}));
  const daily=resting.adventure.quests[`daily/${mon}`];
  assert.ok(daily.some(quest=>quest.rule==='gentle'));
  assert.ok(!daily.some(quest=>['scheduled','cardio','skill'].includes(quest.rule)));
  assert.equal(resting.workoutSchedule,planned.workoutSchedule);
});

test('expired quests cannot earn rewards from later backdated logs',()=>{
  let user=opt();
  assert.ok(user.adventure.quests[`daily/${mon}`].some(quest=>quest.rule==='recovery'));
  user=A.reconcile(user,time(tue));
  user=A.reconcile(installDay(user,mon,{sleep:8,energy:2}),time(tue,12));
  const prior=user.adventure.quests[`daily/${mon}`].find(item=>item.rule==='recovery');
  assert.equal(prior.expired,true);
  assert.equal(prior.earned,false);
  assert.equal(prior.progress,1);
  assert.ok(!active(user,'quest').some(item=>item.key===`quest/${prior.id}`));
});

test('same-day manual confirmations, personal challenges and postponement stay deterministic',()=>{
  let user=activity(opt(),'prep',mon);
  const saved=activity(user,'prep',mon);
  assert.equal(saved,user);
  assert.equal(active(user,'prep').length,1);
  const original=user.adventure;
  const next=Q.addPersonal(original,'distance','3',mon);
  assert.equal(next.quests.personal[0].target,3);
  assert.equal(Q.addPersonal(next,'distance','3',mon),next);
  assert.equal(Q.addPersonal(next,'distance','25',mon),next);
  const id=next.quests.personal[0].id;
  const paused=Q.personalAction(next,id,'postpone',mon);
  assert.equal(paused.quests.personal[0].until,'2026-12-14');
  assert.ok(Q.personalAction(paused,id,'abandon',mon).quests.personal[0].abandoned);
});

test('skills validate branching and reject invalid or cyclic graphs',()=>{
  assert.equal(S.validateTree(S.skillNodes),'');
  const template={id:'a',requires:[['b']],exercises:['wallpush']};
  assert.match(S.validateTree([template]),/Unknown prerequisite/);
  assert.match(S.validateTree([template,{...template,id:'b',requires:[['a']]}]),/Cyclic/);
  assert.match(S.validateTree([{...template,requires:[],exercises:['missing']}]),/Unknown exercise/);
  const a=session('wall',mon,'wallpush',[set('w',5)]);
  const b=session('incline',tue,'inclinepush',[set('i',5)],{adventureSkill:'high-incline'});
  const c=session('knee',tue,'kneepush',[set('k',5)]);
  const d=session('push',wed,'pushup',[set('p',1)]);
  const state=S.calculate(W.indexHistory([a,b,c,d]).sessions);
  assert.equal(state.wall.done,true);
  assert.equal(state['high-incline'].done,true);
  assert.equal(state['low-incline'].done,false);
  assert.equal(state['first-push'].done,true);
  assert.equal(state['five-push'].done,false);
  assert.equal(S.calculate(W.indexHistory([d]).sessions,{push:'first-push'})['first-push'].done,true);
  assert.equal(S.calculate([],{push:'first-push'})['first-push'].done,false);
});

test('guided practice uses existing workouts and preserves scheduled routine ownership',()=>{
  let user=opt({...profile({equipment:'Home (bodyweight)'}),workoutSchedule:{date:mon,routineId:'day0'}});
  const scheduled=user.workoutSchedule;
  const started=S.practice(user,'wall',now);
  assert.equal(started.active.adventureSkill,'wall');
  assert.equal(started.active.entries[0].id,'wallpush');
  assert.equal(started.active.entries[0].sets.length,1);
  assert.equal(started.workoutSchedule,scheduled);
  assert.equal(S.practice(started,'wall',now),started);
  assert.equal(S.practice(user,'first-pull',now),user);
});

test('achievement tiers are data-driven and reconcile when a qualifying record is removed',()=>{
  assert.ok(D.catalog.length>=50);
  assert.equal(D.catalog.length,new Set(D.catalog.map(item=>item.id)).size);
  let user=activity(opt(),'education',mon,'wallpush');
  assert.ok(A.view(user,now).trophies.find(item=>item.id==='education-1').earnedDate);
  assert.ok(active(user,'achievement').some(item=>item.key==='achievement/education-1'));
  user=A.reconcile({...user,adventure:{...user.adventure,manual:{}}},time(mon,16));
  assert.equal(A.view(user,now).trophies.find(item=>item.id==='education-1').earnedDate,null);
  assert.equal(active(user,'achievement').length,0);
});

test('weekly streaks skip scheduled rest weeks and full break weeks without losing past credit',()=>{
  const today='2026-12-29';
  const days=['2026-12-07','2026-12-21'];
  const scheduled=new Set(['2026-12-07','2026-12-21']);
  assert.equal(C.streak(days,mon,today,[],1,scheduled).count,2);
  const breakDays=[{start:'2026-12-14',end:'2026-12-21'}];
  assert.equal(C.streak(days,mon,today,breakDays).count,2);
  assert.equal(C.streak(days,mon,today,[]).count,1);
});

test('local calendar periods handle boundaries, time zones and a backwards local date',()=>{
  assert.deepEqual(C.period('weekly','2026-12-13'),{kind:'weekly',start:mon,end:'2026-12-13'});
  assert.equal(C.period('monthly','2028-02-27').end,'2028-02-29');
  const file=path.resolve(__dirname,'../src/adventure/periods.js');
  const at=Date.parse('2026-12-13T13:30:00Z');
  const day=TZ=>execFileSync(process.execPath,['-e',`process.stdout.write(require(${JSON.stringify(file)}).dayOf(${at}))`],{env:{...process.env,TZ},encoding:'utf8'});
  assert.equal(day('Australia/Melbourne'),'2026-12-14');
  assert.equal(day('America/Los_Angeles'),'2026-12-13');
  let user=activity(opt(),'education',tue,'wallpush');
  const amount=A.total(user.adventure.ledger);
  user=A.reconcile(user,time(mon,18));
  assert.equal(A.total(user.adventure.ledger),amount);
});

test('disabled mode preserves prior rewards and excludes activity during the break',()=>{
  let user=activity(opt(),'education',mon,'wallpush');
  const before=A.total(user.adventure.ledger);
  user=A.settings(user,{enabled:false},time(mon,15));
  user=installDay(user,mon,{water:2500});
  user=installDay(user,tue,{water:2500});
  const off=A.reconcile(user,time(tue,14));
  assert.equal(off,user);
  assert.equal(A.view(off,time(tue,14)),null);
  assert.equal(A.activity(off,{type:'education',exercise:'bench'},time(tue,14)),off);
  user=A.enable(off,time(wed,12));
  assert.equal(A.total(user.adventure.ledger),before);
  assert.equal(active(user,'hydration').length,0);
  user=A.reconcile(installDay(user,wed,{water:2000}),time(wed,14));
  assert.equal(active(user,'hydration').length,1);
});

test('settings are validated, character choices are cosmetic and storage is profile-scoped',()=>{
  const one=opt(), two=profile();
  const changed=A.settings(one,{showXP:false,hydration:20000,questPrefs:['hydration','invalid'],trees:['push','unknown'],attributes:['skill','other']},now);
  assert.equal(changed.adventure.settings.showXP,false);
  assert.equal(changed.adventure.settings.hydration,2000);
  assert.deepEqual(changed.adventure.settings.trees,['push']);
  assert.deepEqual(changed.adventure.settings.questPrefs,['hydration']);
  assert.deepEqual(changed.adventure.settings.attributes,['skill']);
  const status=A.view(changed,now);
  assert.equal(A.equip(changed,'solar',status),changed);
  const equipped=A.equip(changed,'midnight',status);
  assert.equal(equipped.profile,one.profile);
  assert.equal(equipped.plan,one.plan);
  assert.equal(A.reconcile(two,now),two);
  assert.equal(two.adventure,undefined);
  assert.equal(JSON.parse(JSON.stringify(equipped)).adventure.version,1);
});

test('journeys can be changed and resumed without editing workout history or schedules',()=>{
  const user=opt();
  const started=A.applyJourney(user,'foundation','start',now);
  const paused=A.applyJourney(started,'foundation','pause',time(tue));
  assert.ok(A.view(paused,time(tue)).journey.paused);
  const changed=A.applyJourney(paused,'push','start',time(wed));
  assert.equal(changed.adventure.journey,'push');
  assert.equal(changed.history,user.history);
  assert.equal(changed.workoutSchedule,user.workoutSchedule);
  const left=A.applyJourney(changed,null,'leave',now);
  assert.equal(left.adventure.journey,null);
  assert.ok(left.adventure.journeys.foundation);
});

test('weekly and monthly rewards use distinct qualifying days and remain idempotent',()=>{
  let user=opt();
  for(const day of [mon,tue,wed,'2026-12-14','2026-12-15']){
    user=A.reconcile(installDay(user,day,{sleep:8,energy:2}),time(day,12));
  }
  const rewards=active(user,'quest');
  assert.ok(rewards.some(item=>item.key.includes(`weekly/${mon}/habits`)&&item.xp===200));
  assert.ok(rewards.some(item=>item.key.includes('monthly/2026-12-01/monthHabits')&&item.xp===350));
  const again=A.reconcile(user,time('2026-12-15',18));
  assert.equal(again,user);
});

test('an unfinished planned workout does not award the planned-workout event',()=>{
  const entry={id:'bench',sets:[set('first',6,40),set('second',6,40,{done:false}),set('third',6,40,{done:false})]};
  const brief=session('brief',mon,'bench',[],{entries:[entry]});
  const user=A.reconcile({...opt(),history:[brief]},time(mon,14));
  assert.equal(active(user,'workout').length,0);
});
