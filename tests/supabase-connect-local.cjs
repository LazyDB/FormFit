// Runs against a disposable loopback gateway. The host guard keeps all destructive fixtures local.
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {createClient} = require('@supabase/supabase-js');

const url = process.env.ATHLUNE_TEST_URL;
const publishable = process.env.ATHLUNE_TEST_PUBLISHABLE_KEY;
const secret = process.env.ATHLUNE_TEST_SERVER_KEY;
assert.match(url || '',/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/?$/);
assert.ok(publishable && secret,'Supply only disposable loopback credentials');
const client = key=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const admin = client(secret);
const anon = client(publishable);
const ids = [];
const clean = process.argv.includes('--gate');
const tag = randomUUID().slice(0,8);
const pass = () => 'AthluneQa!'+randomUUID()+'A8';
const check = response=>{
  if (response.error) throw new Error([response.error.code,response.error.message].join(' '));
  return response.data;
};
const call = (who,action,params = {}) => who.rpc('athlune_connect',{action,params}).then(check);
const permission = (discoverable,requests,extra = {}) => ({discoverable,requests,show_achievements:false,
  show_consistency:false,activity_sharing:false,...extra});
const profileInput = (username,label) => ({username,display_name:label,avatar:'orbit',bio:'Synthetic training bio',
  interests:['Strength','Mobility']});
const isError = (result,error)=>assert.equal(result.error,error);

async function account(letter) {
  const email = `connect-${letter}-${tag}@example.com`;
  const password = pass();
  const {user} = check(await admin.auth.admin.createUser({email,password,email_confirm:true}));
  ids.push(user.id);
  const auth = client(publishable);
  const session = check(await auth.auth.signInWithPassword({email,password})).session;
  return {auth,id:user.id,email,password,session,handle:`connect${letter}_${tag}`};
}
const change = (kind,record_id,payload,parent_id = null)=>({kind,record_id,payload,parent_id,deleted:false,
  operation_id:randomUUID(),base_revision:0});
async function workout(who) {
  const row = check(await who.auth.rpc('athlune_create_profile',{origin:randomUUID(),title:'Private profile'}));
  const date = new Date().toISOString().slice(0,10);
  const reply = check(await who.auth.rpc('athlune_push',{target:row.id,changes:[
    change('profile','profile',{name:'Private profile',weight:68}),
    change('workout','workout',{date,name:'Private note sentinel',note:'Do not share'}),
    change('exercise','entry',{exercise:'legpress',position:0},'workout'),
    change('set','set',{done:true,reps:'10',position:0},'entry'),
  ]}));
  assert.ok(reply.every(item=>item.status==='accepted'));
  return row.id;
}

async function main() {
  assert.ok((await anon.rpc('athlune_connect',{action:'search',params:{query:'abc'}})).error);
  const A = await account('a');
  if (clean) {
    isError(await call(A.auth,'me'),'connect_unavailable');
    isError(await call(A.auth,'save_profile',profileInput(A.handle,'Gate fixture')),'connect_unavailable');
    assert.equal((await call(A.auth,'export')).connect,null);
    console.log('PASS default-disabled Connect with an authenticated client and unaffected export');
    return;
  }
  const [B,C] = await Promise.all([account('b'),account('c')]);
  assert.equal((await call(A.auth,'me')).profile,null);
  assert.equal((await call(A.auth,'export')).connect,null);
  for (const invalid of ['A!C','Official','Athlune_Support','f_u_c_k']) {
    isError(await call(A.auth,'save_profile',profileInput(invalid,'Invalid name')),'invalid_username');
  }
  const ownerA = (await call(A.auth,'save_profile',profileInput(A.handle.toUpperCase(),'Alpha'))).profile;
  assert.equal(ownerA.username,A.handle);
  assert.equal(ownerA.discoverable,false);
  assert.equal(ownerA.requests,false);
  assert.notEqual(ownerA.id,A.id);
  isError(await call(B.auth,'save_profile',profileInput(A.handle.toUpperCase(),'Duplicate')),'username_taken');
  const ownerB = (await call(B.auth,'save_profile',profileInput(B.handle,'Bravo'))).profile;
  const ownerC = (await call(C.auth,'save_profile',profileInput(C.handle,'Charlie'))).profile;
  assert.deepEqual((await call(B.auth,'search',{query:A.handle,exact:true})).items,[]);
  isError(await call(B.auth,'profile',{id:ownerA.id}),'profile_unavailable');
  assert.ok((await B.auth.schema('athlune_connect_private').from('profiles').select('*')).error);
  assert.ok((await B.auth.schema('athlune_connect_private').from('reports').select('*')).error);
  const selection = await call(A.auth,'save_privacy',permission(true,true));
  assert.equal(selection.profile.requests,true);
  await call(B.auth,'save_privacy',permission(true,true));
  await call(C.auth,'save_privacy',permission(false,true));

  const hits = (await call(B.auth,'search',{query:'CONNECTA'})).items;
  const hit = hits.find(item=>item.id===ownerA.id);
  assert.deepEqual(Object.keys(hit).sort(),['avatar','display_name','id','relationship','requests','username']);
  assert.equal(hit.username,A.handle);
  assert.equal((await call(B.auth,'search',{query:A.handle,exact:true})).items.length,1);
  assert.deepEqual((await call(B.auth,'search',{query:'co'})).items,[]);
  assert.deepEqual((await call(B.auth,'search',{query:C.handle,exact:true})).items,[]);
  isError(await call(B.auth,'profile',{id:ownerC.id}),'profile_unavailable');
  assert.equal((await call(C.auth,'me',{id:ownerA.id})).profile.id,ownerC.id);
  console.log('PASS case-insensitive uniqueness, reserved and invalid handles, privacy defaults, approved search projection and direct schema denial');

  const prefsA = (await call(A.auth,'profile',{id:ownerB.id})).profile;
  assert.equal(prefsA.bio,undefined);
  assert.equal(prefsA.interests,undefined);
  isError(await call(A.auth,'send',{id:ownerA.id}),'profile_unavailable');
  const race = await Promise.all([call(A.auth,'send',{id:ownerB.id}),call(B.auth,'send',{id:ownerA.id})]);
  assert.equal(race.filter(result=>result.ok).length,1);
  assert.equal(race.filter(result=>result.error==='request_unavailable').length,1);
  const [sender,recipient] = race[0].ok?[[A,ownerA],[B,ownerB]]:[[B,ownerB],[A,ownerA]];
  assert.equal((await call(sender[0].auth,'outgoing')).items[0].id,recipient[1].id);
  assert.equal((await call(recipient[0].auth,'incoming')).items[0].id,sender[1].id);
  isError(await call(sender[0].auth,'accept',{id:recipient[1].id}),'request_unavailable');
  isError(await call(C.auth,'accept',{id:ownerA.id}),'request_unavailable');
  await call(recipient[0].auth,'accept',{id:sender[1].id}).then(data=>assert.equal(data.ok,true));
  assert.equal((await call(A.auth,'friends')).items[0].id,ownerB.id);
  assert.equal((await call(B.auth,'profile',{id:ownerA.id})).profile.bio,'Synthetic training bio');
  await call(B.auth,'remove',{id:ownerA.id}).then(data=>assert.equal(data.ok,true));
  assert.deepEqual((await call(A.auth,'friends')).items,[]);
  await call(A.auth,'send',{id:ownerB.id});
  await call(B.auth,'decline',{id:ownerA.id}).then(data=>assert.equal(data.ok,true));
  await call(A.auth,'send',{id:ownerB.id});
  isError(await call(A.auth,'send',{id:ownerB.id}),'request_unavailable');
  await call(A.auth,'cancel',{id:ownerB.id}).then(data=>assert.equal(data.ok,true));
  assert.deepEqual((await call(B.auth,'incoming')).items,[]);
  console.log('PASS real concurrent requests, recipient-only acceptance, decline, cancel, removal and duplicate prevention');

  const fitness = await workout(A);
  isError(await call(B.auth,'save_privacy',permission(true,true,{show_consistency:true,fitness_profile:fitness})),'cloud_profile_required');
  assert.equal((await call(A.auth,'save_privacy',permission(true,true,{show_achievements:true,show_consistency:true,
    achievements:['first-workout','ten-workouts'],fitness_profile:fitness}))).profile.workouts_28d,1);
  await call(A.auth,'send',{id:ownerB.id});
  await call(B.auth,'accept',{id:ownerA.id});
  const published = (await call(B.auth,'profile',{id:ownerA.id})).profile;
  assert.deepEqual(published.achievements,['first-workout']);
  assert.equal(published.workouts_28d,1);
  assert.ok(!JSON.stringify(published).includes('Private note sentinel'));
  assert.equal((await call(C.auth,'profile',{id:ownerA.id})).profile.workouts_28d,undefined);
  const tightened = await call(A.auth,'save_privacy',permission(false,true,{show_achievements:true,achievements:['first-workout']}));
  assert.equal(tightened.profile.workouts_28d,null);
  assert.deepEqual(tightened.profile.achievements,['first-workout']);
  await call(A.auth,'save_privacy',permission(true,true));
  assert.deepEqual((await call(B.auth,'profile',{id:ownerA.id})).profile.achievements,[]);

  const report = await call(B.auth,'report',{id:ownerA.id,reason:'spam',note:'Synthetic report'});
  assert.ok(report.receipt);
  assert.deepEqual(await call(B.auth,'report',{id:ownerA.id,reason:'spam',note:'Duplicate'}),report);
  assert.deepEqual((await call(A.auth,'export')).connect.reports,[]);
  assert.equal((await call(B.auth,'export')).connect.reports[0].id,report.receipt);
  assert.deepEqual((await call(C.auth,'export')).connect.reports,[]);

  const invitation = await call(A.auth,'create_invite');
  assert.match(invitation.code,/^[a-f0-9]{32}$/);
  assert.ok(!JSON.stringify(await call(A.auth,'invites')).includes(invitation.code));
  assert.ok(!JSON.stringify(await call(A.auth,'export')).includes(invitation.code));
  isError(await call(A.auth,'redeem_invite',{code:invitation.code}),'invite_unavailable');
  await call(B.auth,'block',{id:ownerA.id}).then(data=>assert.equal(data.ok,true));
  assert.deepEqual((await call(A.auth,'friends')).items,[]);
  assert.equal((await call(B.auth,'blocked')).items[0].id,ownerA.id);
  isError(await call(A.auth,'profile',{id:ownerB.id}),'profile_unavailable');
  isError(await call(B.auth,'profile',{id:ownerA.id}),'profile_unavailable');
  assert.deepEqual((await call(A.auth,'search',{query:B.handle,exact:true})).items,[]);
  isError(await call(B.auth,'redeem_invite',{code:invitation.code}),'invite_unavailable');
  assert.equal((await call(C.auth,'redeem_invite',{code:invitation.code})).ok,true);
  isError(await call(C.auth,'redeem_invite',{code:invitation.code}),'invite_unavailable');
  assert.equal((await call(A.auth,'incoming')).items[0].id,ownerC.id);
  assert.equal((await call(A.auth,'accept',{id:ownerC.id})).ok,true);
  await call(B.auth,'unblock',{id:ownerA.id});
  assert.deepEqual((await call(B.auth,'friends')).items,[]);
  const revoked = await call(A.auth,'create_invite');
  await call(A.auth,'revoke_invite',{id:revoked.id});
  isError(await call(B.auth,'redeem_invite',{code:revoked.code}),'invite_unavailable');
  await call(A.auth,'save_privacy',permission(true,false));
  isError(await call(B.auth,'send',{id:ownerA.id}),'request_unavailable');
  isError(await call(A.auth,'create_invite'),'requests_disabled');
  console.log('PASS private workout-derived snapshots, report isolation, invitation replay and revocation, both directions of blocking and unblock');

  const [one,two] = await Promise.all([account('budget1'),account('budget2')]);
  await call(one.auth,'save_profile',profileInput(one.handle,'Budget fixture'));
  await call(two.auth,'save_profile',profileInput(two.handle,'Budget observer'));
  const pagePrefix = `page${tag}_`;
  for (let index=0;index<13;index++) {
    const match = await account(`page${index}`);
    await call(match.auth,'save_profile',profileInput(pagePrefix+String(index).padStart(2,'0'),'Page fixture'));
    await call(match.auth,'save_privacy',permission(true,false));
  }
  const firstPage = await call(two.auth,'search',{query:pagePrefix});
  assert.equal(firstPage.items.length,12);
  assert.equal(firstPage.next,pagePrefix+'11');
  const secondPage = await call(two.auth,'search',{query:pagePrefix,after:firstPage.next});
  assert.deepEqual(secondPage.items.map(item=>item.username),[pagePrefix+'12']);
  assert.equal(secondPage.next,null);
  const searchBurst = await Promise.all(Array.from({length:32},()=>call(one.auth,'search',{query:'connect'})));
  assert.ok(searchBurst.some(response=>response.error==='rate_limited'));
  assert.ok((await call(two.auth,'search',{query:'connect'})).items);
  const another = client(publishable);
  check(await another.auth.signInWithPassword({email:B.email,password:B.password}));
  check(await B.auth.auth.signOut({scope:'local'}));
  assert.equal((await another.rpc('athlune_session_active')).data,true);
  const ended = createClient(url,publishable,{accessToken:async()=>B.session.access_token});
  assert.ok((await ended.rpc('athlune_connect',{action:'me'})).error);
  assert.ok((await ended.rpc('athlune_connect',{action:'profile',params:{id:ownerA.id}})).error);
  console.log('PASS literal prefix search, bounded keyset pagination, account-scoped rate limit and sign-out session denial');

  const deletion = check(await A.auth.functions.invoke('delete-athlune-account',{body:{password:A.password}}));
  assert.equal(deletion.result,'deleted');
  assert.ok((await A.auth.auth.getUser()).error);
  assert.deepEqual((await call(C.auth,'friends')).items,[]);
  assert.deepEqual((await call(another,'export')).connect.reports,[]);
  assert.deepEqual(check(await admin.from('athlune_profiles').select('id').eq('id',fitness)),[]);
  await call(C.auth,'leave');
  assert.equal((await call(C.auth,'me')).profile,null);
  assert.equal(check(await C.auth.auth.getUser()).user.id,C.id);
  console.log('PASS account deletion cascades social and fitness data, and leaving Connect preserves Auth');
}

main().finally(async ()=>{
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}).catch(error=>{
  console.error(error.stack?.split('\n').slice(0,8).join('\n'));
  process.exitCode = 1;
});
