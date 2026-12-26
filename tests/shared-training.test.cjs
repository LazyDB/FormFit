const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const T = require('../src/connect/training');
const E = require('../src/engine');
const local = require('../src/automation/rules');

const id='00000000-0000-4000-8000-000000000010';
const other='00000000-0000-4000-8000-000000000011';
const input={name:'Test strength',exercises:[{id:'legpress',sets:3,reps:8,rest:60,weight:70,note:'Private'}]};
const person=()=>({...E.makeUser(E.defaultProfile),plan:[],history:[]});

test('shared snapshots strip private fields, preserve exercise IDs, and import independently once',()=>{
  const snapshot=T.programme(input);
  assert.deepEqual(snapshot.exercises,[{id:'legpress',sets:3,reps:8,rest:60}]);
  const imp=T.importProgramme(person(),id,snapshot);
  const changed={...imp.user,plan:[{...imp.routine,name:'Personal copy'}]};
  const repeat=T.importProgramme(changed,id,snapshot);
  assert.equal(repeat.imported,false);
  assert.equal(repeat.routine.name,'Personal copy');
  assert.equal(imp.routine.id,'shared-'+id);
  assert.equal(snapshot.name,'Test strength');
});

test('local date conversion validates civil times and stores a canonical instant',()=>{
  const date='2027-06-12';
  assert.equal(T.localStart(date,'12:30'),new Date(date+'T12:30:00').toISOString());
  for (const [day,time] of [['2027-02-30','12:30'],[date,'24:00'],[date,'5:30']]) assert.equal(T.localStart(day,time),null);
});

test('Melbourne and Los Angeles convert the same training wall clock to different UTC instants',()=>{
  const code = "process.stdout.write(require('./src/connect/training').localStart('2027-06-12','18:00'))";
  const inZone = TZ=>execFileSync(process.execPath,['-e',code],{encoding:'utf8',env:{...process.env,TZ}});
  assert.equal(inZone('Australia/Melbourne'),'2027-06-12T08:00:00.000Z');
  assert.equal(inZone('America/Los_Angeles'),'2027-06-13T01:00:00.000Z');
});

test('each training session owns one offline personal workout and queues only saved completions',()=>{
  const now=Date.now();
  const session={id,programme_id:other,starts_at:new Date(now+60000).toISOString(),state:'accepted',snapshot:T.programme(input)};
  assert.equal(T.sessionPhase(session,now),'Scheduled');
  assert.equal(T.sessionPhase({...session,minutes:45},now+120000),'In progress');
  assert.equal(T.sessionPhase({...session,minutes:45},now+3600000),'Ended');
  let started=T.startTraining(person(),session,now);
  assert.equal(started.active.id,'training-'+id);
  assert.deepEqual(T.completionQueue(started),[]);
  assert.equal(T.startTraining(started,session,now),started);
  started.active.entries[0].sets[0].done=true;
  const saved=E.finishSession(started,started.active.id,now+1000);
  assert.deepEqual(T.completionQueue(saved),[id]);
  assert.throws(()=>T.startTraining(saved,session,now));
});

test('reactions replace one state and stay reversible on transport failure',()=>{
  const before={likes:4,celebrates:1,mine_reaction:'like'};
  const changed=T.react(before,'celebrate');
  assert.deepEqual(changed,{likes:3,celebrates:2,mine_reaction:'celebrate'});
  assert.deepEqual(T.react(changed,'like'),before);
  assert.deepEqual(T.react(changed,null),{likes:3,celebrates:1,mine_reaction:null});
});

test('training reminders are generic, opt-in, capped by settings and scoped to the local profile',()=>{
  const now=new Date(2027,5,12,12).getTime();
  const upcoming=[{id,starts_at:new Date(now+3600000).toISOString()}];
  const user=person();
  assert.deepEqual(local.schedule(user,now,upcoming),[]);
  const [event]=local.schedule({...user,trainingReminders:true},now,upcoming);
  assert.equal(event.at,now+1800000);
  assert.equal(event.title,'Athlune');
  assert.deepEqual(local.payload({namespace:local.namespace,profile:user.id,kind:event.kind,route:event.route},user.id),
    {route:'Connect',kind:'training'});
  assert.deepEqual(local.schedule({...user,trainingReminders:true,reminders:{vacation:true}},now,upcoming),[]);
});
