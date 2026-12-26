const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const E = require('../src/engine');
const R = require('../src/cloud/records');
const S = require('../src/cloud/sync');
const {secureStorage, callbackFor, configFor, AUTH_ROOT, AUTH_DEV_ROOT} = require('../src/cloud/authProtocol');

const accountId = 'account-a';
const cloudId = 'cloud-a';
const day = '2026-03-03';
const clone = value => structuredClone(value);

function person(id) {
  return {...R.emptyUser(id),profile:{...E.defaultProfile,name:'Synthetic athlete'}};
}
function workout(id, sets = ['set-1']) {
  return {id,date:day,name:'Synthetic workout',started:1000,ended:2000,
    entries:[{id:'legpress',entryId:id+'-exercise',rest:90,sets:sets.map(id=>({id,done:true,reps:'10',weight:'5'}))}]};
}
function diary(user, entries) {
  return {...user,days:{...user.days,[day]:{...E.getDay(user,day),foods:entries.map(id=>({id:'synthetic-food',entryId:id,name:id,qty:1,kcal:5,meal:'Lunch'}))}}};
}
function testServer() {
  const rows = {};
  const receipts = new Map();
  let revision = 0;
  let wire = [];
  let fail = false;
  const api = {
    async push(id,changes) {
      assert.equal(id,cloudId);
      const replies = [];
      for (const change of changes) {
        const key = R.keyOf(change);
        let receipt = receipts.get(change.operation_id);
        const parent = R.parentKey(change);
        const children = Object.values(rows).some(value => !value.deleted && R.parentKey(value) === key);
        let status = 'accepted';
        if (receipt) {
          assert.equal(receipt.key,key);
        } else if ((rows[key]?.revision ?? 0) !== change.base_revision) {
          status = 'conflict';
        } else if (!change.deleted && parent && (!rows[parent] || rows[parent].deleted)) {
          status = 'parent_missing';
        } else if (change.deleted && children) {
          status = 'children_exist';
        } else {
          const {operation_id,base_revision,...row} = change;
          rows[key] = {...row,revision:++revision};
          receipt = {key,revision};
          receipts.set(operation_id,receipt);
          wire.push(clone(rows[key]));
        }
        replies.push({status,operation_id:change.operation_id,row:clone(rows[key] || null),applied_revision:receipt?.revision});
      }
      if (fail) {
        fail = false;
        throw new Error('Simulated lost acknowledgement');
      }
      return replies;
    },
    async pull(id,cursor,limit) {
      assert.equal(id,cloudId);
      return Object.values(rows).filter(row=>row.revision>cursor).sort((a,b)=>a.revision-b.revision).slice(0,limit).map(clone);
    },
    async summary() {
      return {active:Object.values(rows).filter(row=>!row.deleted).length,revision};
    },
  };
  return {api,rows,wire:()=>wire,loseAcknowledgement:()=>{fail=true;},clearWire:()=>{wire=[];}};
}

function device(api, user, ledger = S.initial(accountId,cloudId,user.id), photoIO) {
  let disk = S.put({version:1,activeId:user.id,users:[user]},ledger);
  let current = clone(disk);
  let valid = true;
  const read = () => current;
  const bridge = {read, async flush(){disk = clone(current);}, async write(fn){current = fn(current); disk = clone(current);}};
  const run = S.createRunner({bridge, api, uuid:randomUUID, photoIO, current:{accountId,cloudId,valid:()=>valid}});
  return {
    read, run, bridge,
    user:()=>S.ownedUser(read(),S.selected(read(),accountId)),
    ledger:()=>S.selected(read(),accountId),
    pause:()=>{valid=false;}, restart:()=>{current=clone(disk);},
    async update(fn){await bridge.write(store=>({...store,users:store.users.map(value=>value.id===user.id?fn(value):value)}));},
    async resolve(key, choice) {
      await bridge.write(store=>{
        const active=S.selected(store,accountId);
        const next=S.resolve(active,S.ownedUser(store,active),key,choice);
        return S.put(store,next.ledger,next.user);
      });
    },
  };
}
async function restore(api, id) {
  const rows = await api.pull(cloudId,0,100);
  const result = S.mergeRemote(S.initial(accountId,cloudId,id,{cursor:rows.at(-1).revision}),person(id),rows,{},true);
  return device(api,result.user,result.ledger);
}

test('two clients exchange independent workouts, sets and food entries and preserve unrelated profiles', async () => {
  const remote = testServer();
  const a = device(remote.api,{...person('local-a'),history:[workout('workout-a',['set-a','set-b'])]});
  await a.bridge.write(store=>({...store,users:[...store.users,{...person('shared-phone'),notes:'UNRELATED PROFILE'}]}));
  await a.run();
  const b = await restore(remote.api,'local-b');
  assert.deepEqual(b.user().history[0].entries[0].sets.map(set=>set.id),['set-a','set-b']);
  await b.update(user=>diary({...user,history:[...user.history,workout('workout-b')]},['food-b']));
  await a.update(user=>diary(user,['food-a']));
  await Promise.all([a.run(),b.run()]);
  await a.run();
  await b.run();
  assert.deepEqual(a.user().history.map(row=>row.id),['workout-a','workout-b']);
  assert.deepEqual(E.getDay(a.user(),day).foods.map(row=>row.entryId).sort(),['food-a','food-b']);
  assert.deepEqual(E.getDay(b.user(),day).foods.map(row=>row.entryId).sort(),['food-a','food-b']);
  assert.equal(a.read().users[1].notes,'UNRELATED PROFILE');
  assert.ok(!JSON.stringify(remote.rows).includes('UNRELATED PROFILE'));
  assert.equal(S.selected(a.read(),'account-b'),undefined);
  assert.equal(a.ledger().lastSuccess > 0,true);
  remote.clearWire();
  await b.run();
  assert.equal(remote.wire().length,0);
});

test('interrupted acknowledgement survives restart, preserves later local edits and deduplicates the wire', async () => {
  const remote = testServer();
  const a = device(remote.api,person('local-a'));
  remote.loseAcknowledgement();
  await assert.rejects(a.run(),/lost acknowledgement/);
  assert.equal(Object.keys(a.ledger().pending).length,2);
  await a.update(user=>({...user,profile:{...user.profile,name:'Edited offline'}}));
  a.restart();
  await a.run();
  const rows = remote.wire().filter(row=>row.kind==='profile');
  assert.deepEqual(rows.map(row=>row.payload.name),['Synthetic athlete','Edited offline']);
  assert.equal(Object.keys(a.ledger().pending).length,0);
  assert.equal(a.user().profile.name,'Edited offline');
});

test('same-set conflicts preserve both versions, resolution is explicit and deletes do not reappear', async () => {
  const remote = testServer();
  const a = device(remote.api,{...person('local-a'),history:[workout('workout-a')]});
  await a.run();
  const b = await restore(remote.api,'local-b');
  const setReps = reps => user => ({...user,history:user.history.map(session=>({...session,
    entries:session.entries.map(entry=>({...entry,sets:entry.sets.map(set=>({...set,reps}))})),
  }))});
  await a.update(setReps('12'));
  await b.update(setReps('15'));
  remote.clearWire();
  await a.run();
  assert.deepEqual(remote.wire().map(row=>R.keyOf(row)),['set:set-1']);
  await b.run();
  assert.equal(b.user().history[0].entries[0].sets[0].reps,'15');
  assert.equal(b.ledger().conflicts['set:set-1'].row.payload.reps,'12');
  await b.resolve('set:set-1','device');
  await b.run();
  await a.run();
  assert.equal(a.user().history[0].entries[0].sets[0].reps,'15');
  await b.update(user=>({...user,history:[]}));
  await b.run();
  await a.run();
  assert.deepEqual(a.user().history,[]);
  await a.run();
  assert.ok(remote.rows['set:set-1'].deleted);
  assert.ok(remote.rows['workout:workout-a'].deleted);
});

test('restoring workout revisions preserves workout chronology even when IDs sort in reverse', async () => {
  const remote = testServer();
  const older = {...workout('z-older',['older-set']),date:'2026-03-01'};
  const newer = {...workout('a-newer',['newer-set']),date:'2026-03-05'};
  const a = device(remote.api,{...person('local-a'),history:[older,newer]});
  await a.run();
  await a.update(user=>({...user,history:user.history.map(item=>item.id===older.id?{...item,note:'Edited later'}:item)}));
  await a.run();
  const b = await restore(remote.api,'local-b');
  assert.deepEqual(b.user().history.map(item=>item.id),[older.id,newer.id]);
  assert.equal(b.user().history[0].note,'Edited later');
  assert.equal(E.prior(b.user(),'legpress')[0].id,'newer-set');
});

test('a cloud workout deletion surfaces a conflicting unsynced child on the second device', async () => {
  const remote = testServer();
  const a = device(remote.api,{...person('local-a'),history:[workout('workout-a')]});
  await a.run();
  const b = await restore(remote.api,'local-b');
  await b.update(user=>({...user,history:[workout('workout-a',['set-1','new-local-set'])]}));
  await a.update(user=>({...user,history:[]}));
  await a.run();
  await b.run();
  assert.ok(b.ledger().conflicts['workout:workout-a']);
  assert.deepEqual(b.user().history[0].entries[0].sets.map(set=>set.id),['set-1','new-local-set']);
  await b.resolve('workout:workout-a','device');
  await b.run();
  await a.run();
  assert.ok(a.user().history[0].entries[0].sets.some(set=>set.id==='new-local-set'));
});

test('migration verifies remote contents and holds incomplete sync without marking success', async () => {
  const remote = testServer();
  const user = person('local-a');
  const a = device(remote.api,user,S.initial(accountId,cloudId,user.id,{migration:{localCount:2,verified:false}}));
  remote.loseAcknowledgement();
  await assert.rejects(a.run());
  assert.equal(a.ledger().migration.verified,false);
  assert.equal(a.ledger().lastSuccess,null);
  await a.run();
  assert.equal(a.ledger().migration.verified,true);
  assert.equal(a.ledger().migration.cloudCount,2);
});

test('late acknowledgements cannot modify a switched profile or account', async () => {
  const remote = testServer();
  let a;
  const api = {...remote.api, async push(...args) {
    const response = await remote.api.push(...args);
    a.pause();
    await a.bridge.write(store=>({...store,activeId:'local-b',users:[...store.users,person('local-b')]}));
    return response;
  }};
  a = device(api,person('local-a'));
  await assert.rejects(a.run(),/sync paused/);
  assert.deepEqual(a.read().users[1],person('local-b'));
  assert.equal(S.selected(a.read(),accountId),undefined);
  assert.equal(Object.keys(S.ledgers(a.read())[S.bindingKey(accountId,cloudId)].pending).length,2);
});

test('allowlists keep imported health, derivative rewards, coach state and nested fields local', async () => {
  const remote = testServer();
  const fixture = 'SYNTHETIC_HEALTH_FINGERPRINT';
  const user = diary({...person('local-a'),
    healthMovement:{source:fixture},coach:{steps:fixture},adventure:{ledger:[{aggregate:fixture}],xp:900},
    skills:{full:200},healthPrefs:{device:fixture},photos:[{id:'photo',uri:fixture}],
    measurements:[{id:'health-weight',date:day,weight:88,source:'health-connect'}, {id:'manual-weight',date:day,weight:70}],
  },['food-a']);
  user.days[day] = {...user.days[day],steps:0,stepsLogged:true,sleep:7,importedSteps:fixture};
  user.days[day].foods[0].importDetails = {id:fixture};
  const a = device(remote.api,user);
  await a.run();
  assert.ok(!JSON.stringify(remote.rows).includes(fixture));
  assert.deepEqual(remote.rows['manual_activity:'+day].payload,{steps:0,sleep:7});
  assert.equal(remote.rows['measurement:manual-weight'].payload.weight,70);
  assert.equal(remote.rows['measurement:health-weight'],undefined);
  const b = await restore(remote.api,'local-b');
  assert.equal(b.user().adventure,undefined);
  assert.equal(b.user().coach,undefined);
  assert.equal(b.user().skills.full,0);
  assert.deepEqual(b.user().photos,[]);
});

test('chunked session writes are atomic, retain Unicode and leave no readable head after logout', async () => {
  const data = new Map();
  let fail = false;
  const native = {
    get:async key=>data.get(key)??null,
    set:async (key,value)=>{
      assert.ok(Buffer.byteLength(value)<=1200);
      if (fail && value.length===1200) throw Error('Write interrupted');
      data.set(key,value);
    },
    remove:async key=>{data.delete(key);},
  };
  const store = secureStorage(native,randomUUID);
  const text = JSON.stringify({access:'x'.repeat(3300),user:'守 🏋'.repeat(500)});
  await store.setItem('session',text);
  assert.equal(await store.getItem('session'),text);
  fail = true;
  await assert.rejects(store.setItem('session',text+'new'),/interrupted/);
  assert.equal(await store.getItem('session'),text);
  await store.removeItem('session');
  assert.equal(await store.getItem('session'),null);
  assert.equal(data.size,0);
});

test('auth links require the expected purpose and reject fragments, expired state and duplicate codes', () => {
  const now = 100;
  const pending = {purpose:'recover',expires:now+1};
  const valid = AUTH_ROOT + 'recover?code=synthetic-code-0123456789';
  assert.deepEqual(callbackFor(valid,pending,now),{purpose:'recover',code:'synthetic-code-0123456789'});
  assert.deepEqual(callbackFor(valid,pending,now+1),{invalid:true});
  assert.deepEqual(callbackFor(valid.replace('recover','confirm'),pending,now),{invalid:true});
  assert.deepEqual(callbackFor(valid+'&code=second',pending,now),{invalid:true});
  assert.deepEqual(callbackFor(valid+'&access_token=token',pending,now),{invalid:true});
  assert.equal(callbackFor(valid+'#access_token=x',pending,now),null);
  assert.equal(callbackFor(valid.replace('auth/','attacker/'),pending,now),null);
  assert.equal(callbackFor(valid,pending,now,AUTH_DEV_ROOT),null);
  assert.equal(configFor('http://localhost:54321','sb_publishable_fixture'),null);
  assert.equal(configFor('https://dev.example','sb_secret_fixture'),null);
  assert.equal(configFor('https://YOUR_DEVELOPMENT_PROJECT.supabase.co','sb_publishable_REPLACE_ME'),null);
  assert.deepEqual(configFor('https://dev.example/','sb_publishable_fixture'),{url:'https://dev.example',key:'sb_publishable_fixture'});
});

test('photo consent gates private copies and tombstones remove the cloud object', async () => {
  const remote = testServer();
  const files = new Set();
  let uploads = 0;
  const photoIO = {
    async upload(ledger, photo) {
      assert.equal(ledger.accountId,accountId);
      files.add(photo.id);
      uploads++;
      return 6000;
    },
    async download(ledger,id) {
      assert.ok(files.has(id));
      return 'file:///private-cloud-copy.jpg';
    },
    async remove(ledger,id) {files.delete(id);},
  };
  const user = {...person('local-photo'),photos:[{id:'fixture-photo',date:day,pose:'Front',uri:'file:///device-original.jpg'}]};
  const a = device(remote.api,user,S.initial(accountId,cloudId,user.id),photoIO);
  await a.run();
  assert.equal(uploads,0);
  assert.equal(remote.rows['photo:fixture-photo'],undefined);
  await a.bridge.write(store=>S.put(store,{...a.ledger(),photos:true}));
  await a.run();
  await a.run();
  assert.equal(uploads,1);
  assert.equal(a.user().photos[0].uri,'file:///device-original.jpg');
  assert.deepEqual(remote.rows['photo:fixture-photo'].payload,{date:day, pose:'Front', bytes:6000});
  const defaultB = await restore(remote.api,'local-photo-b');
  assert.equal(defaultB.user().photos.length,0);
  const b = device(remote.api,defaultB.user(),{...defaultB.ledger(),photos:true},photoIO);
  await b.run();
  assert.equal(b.user().photos[0].uri,'file:///private-cloud-copy.jpg');
  await a.update(current=>({...current,photos:[]}));
  await a.run();
  await b.run();
  assert.equal(remote.rows['photo:fixture-photo'].deleted,true);
  assert.equal(files.size,0);
  assert.deepEqual(b.user().photos,[]);
  assert.equal(uploads,1);
});

test('server validation failures isolate rejected records and keep their local data', async () => {
  const remote = testServer();
  const api = {...remote.api,async push(id,rows) {
    if (rows.some(row=>row.record_id==='rejected-food')) throw Object.assign(new Error('Invalid fixture'),{code:'23514'});
    return remote.api.push(id,rows);
  }};
  const a = device(api,diary(person('local-a'),['valid-food','rejected-food']));
  await a.run();
  assert.equal(E.getDay(a.user(),day).foods.length,2);
  assert.ok(remote.rows['food:valid-food']);
  assert.ok(a.ledger().failed['food:rejected-food']);
  assert.equal(a.ledger().lastSuccess,null);
  assert.equal(S.status(a.ledger(),a.user()).failed,1);
});
