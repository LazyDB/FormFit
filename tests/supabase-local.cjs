// Uses a disposable loopback Supabase project. It never reads the mobile .env.
const assert = require('node:assert/strict');
const {randomUUID, createHash} = require('node:crypto');
const {createClient} = require('@supabase/supabase-js');
const {AUTH_ROOT,callbackFor} = require('../src/cloud/authProtocol');
const {legalConfig,registrationReceipt,emailAuthMode} = require('../src/cloud/access');

const url = process.env.ATHLUNE_TEST_URL;
const key = process.env.ATHLUNE_TEST_PUBLISHABLE_KEY;
const secret = process.env.ATHLUNE_TEST_SERVER_KEY;
const mail = process.env.ATHLUNE_TEST_MAIL_URL;
const loopback = value => /^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/?$/.test(value || '');
if (!loopback(url) || !key || !secret || (mail && !loopback(mail))) {
  throw new Error('Set the ATHLUNE_TEST loopback URL and disposable local keys.');
}
const make = (apiKey,options) => createClient(url,apiKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'pkce',...options}});
const choose = result => {
  if (result.error) throw new Error(result.error.code || result.error.name);
  return result.data;
};
const admin = make(secret);
const accountIds = [];
const uploaded = [];
const bucketName = 'athlune-progress';
const photo = new Uint8Array([0xff,0xd8,0xff,0xd9]).buffer; // Storage authorisation fixture only.
const password = () => `Athlune-Test-${randomUUID()}!Aa3`;
const email = () => `fixture-${randomUUID()}@athlune.example`;
const anonymous = make(key);

async function account() {
  const address = email();
  const credential = password();
  const {user} = choose(await admin.auth.admin.createUser({email:address,password:credential,email_confirm:true}));
  accountIds.push(user.id);
  const client = make(key);
  choose(await client.auth.signInWithPassword({email:address,password:credential}));
  return {client, id:user.id, credential, address};
}
const change = (kind,record_id,payload,base_revision=0,parent_id=null,deleted=false) =>
  ({operation_id:randomUUID(),kind,record_id,payload,base_revision,parent_id,deleted});
const create = async (client,label) => choose(await client.rpc('athlune_create_profile',{origin:randomUUID(),title:label}));
const push = async (client,target,changes) => choose(await client.rpc('athlune_push',{target,changes}));
const pull = async (client,target,after_revision=0) => choose(await client.rpc('athlune_pull',{target,after_revision,page_size:100}));
const unauthorized = result => assert.ok(result.error, 'Expected access to be denied');

async function mailLink(address, subject) {
  for (let attempt=0; attempt<25; attempt++) {
    const list = await fetch(new URL('/api/v1/messages',mail));
    const messages = (await list.json()).messages;
    const message = messages.find(row => subject.test(row.Subject) && row.To?.some(recipient => recipient.Address === address));
    if (message) {
      const path = '/api/v1/message/' + encodeURIComponent(message.ID);
      const response = await fetch(new URL(path,mail));
      const data = await response.json();
      const match = (data.HTML || '').match(/href="([^"]+\/auth\/v1\/verify\?[^"]+)"/);
      assert.ok(match,'Confirmation URL missing from local email');
      const link = new URL(match[1].replaceAll('&amp;','&').replaceAll('&#43;','+'));
      assert.equal(link.origin,new URL(url).origin);
      return link;
    }
    await new Promise(resolve=>setTimeout(resolve,400));
  }
  throw new Error('Local email did not arrive');
}
function legalFixture() {
  const backend = 'https://127.0.0.1:9115';
  return legalConfig({backend,bundleBackend:backend,development:true,packageName:'com.formfit.fitness.dev'});
}

async function immediateRegistration() {
  const settings = await fetch(new URL('/auth/v1/settings',url),{headers:{apikey:key}});
  const mode = await settings.json();
  assert.equal(emailAuthMode(mode,false),null);
  assert.equal(emailAuthMode(mode,true),'development');

  const address = email();
  const credential = password();
  const legal = legalFixture();
  const data = registrationReceipt(legal,true,0);
  const signup = make(key,{flowType:'implicit'});
  const {session,user} = choose(await signup.auth.signUp({email:address,password:credential,options:{data}}));
  accountIds.push(user.id);
  assert.ok(session?.access_token && session?.refresh_token);
  const storage = new Map();
  const auth = {storage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),
    removeItem:key=>storage.delete(key)},persistSession:true};
  const client = make(key,auth);
  const adopted = choose(await client.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token}));
  assert.equal(adopted.session.user.id,user.id);
  const restarted = make(key,auth);
  assert.equal(choose(await restarted.auth.getSession()).session.user.id,user.id);
  assert.equal(choose(await restarted.rpc('athlune_session_active')),true);
  const receipt = choose(await restarted.from('athlune_legal_acceptances').select().single());
  assert.equal(receipt.privacy_version,legal.privacyVersion);
  assert.equal(receipt.terms_version,legal.termsVersion);
  assert.equal(receipt.terms_document,legal.terms);
  assert.equal(receipt.privacy_document,legal.privacy);
  assert.ok(Math.abs(Date.now()-Date.parse(receipt.accepted_at))<120000);
  assert.equal(choose(await make(key).auth.signInWithPassword({email:address,password:credential})).user.id,user.id);
  if (mail) {
    const messages = await fetch(new URL('/api/v1/messages',mail)).then(response=>response.json());
    assert.equal(messages.messages.some(row=>row.To?.some(recipient=>recipient.Address===address)),false);
  }
  console.log('PASS immediate sign-up, real token adoption, session restart, legal receipt and returning sign-in without email');
}

async function emailVerification() {
  if (!mail) return;
  const client = make(key);
  const address = email();
  const original = password();
  const redirect = AUTH_ROOT + 'confirm';
  const receiptTest = process.env.ATHLUNE_TEST_LEGAL === '1';
  const legal = legalFixture();
  const data = receiptTest ? registrationReceipt(legal,true,0) : undefined;
  const registration = choose(await client.auth.signUp({email:address,password:original,options:{emailRedirectTo:redirect,data}}));
  assert.equal(registration.session,null);
  accountIds.push(registration.user.id);
  unauthorized(await make(key).auth.signInWithPassword({email:address,password:original}));
  const response = await fetch(await mailLink(address,/confirm|sign.?up/i),{redirect:'manual'});
  const link = callbackFor(response.headers.get('location'),{purpose:'confirm',expires:Date.now()+60000});
  assert.ok(link?.code);
  const confirmed = choose(await client.auth.exchangeCodeForSession(link.code));
  assert.ok(confirmed.user.email_confirmed_at);
  if (receiptTest) {
    const receipts = api => api.from('athlune_legal_acceptances');
    const documentFields = 'privacy_document,privacy_version,terms_document,terms_version,accepted_at';
    const receipt = choose(await receipts(client).select(documentFields).single());
    assert.equal(receipt.terms_version,'draft-3.0.2');
    assert.equal(receipt.privacy_version,'draft-3.0.2');
    assert.equal(receipt.terms_document,legal.terms);
    assert.equal(receipt.privacy_document,legal.privacy);
    assert.ok(Math.abs(Date.now()-Date.parse(receipt.accepted_at))<120000);
    unauthorized(await receipts(anonymous).select(documentFields));
    const other = await account();
    assert.deepEqual(choose(await receipts(other.client).select(documentFields)),[]);
    unauthorized(await receipts(client).update({terms_version:'9999.0.0'}).eq('owner_id',confirmed.user.id));
    choose(await client.auth.updateUser({data:{terms_version:'9999.0.0'}}));
    assert.deepEqual(choose(await receipts(client).select(documentFields).single()),receipt);
  }
  choose(await client.auth.signOut({scope:'local'}));
  choose(await client.auth.resetPasswordForEmail(address,{redirectTo:AUTH_ROOT + 'recover'}));
  const recoveryLink = await mailLink(address,/recover|reset|password/i);
  const recovery = await fetch(recoveryLink,{redirect:'manual'});
  const reset = callbackFor(recovery.headers.get('location'),{purpose:'recover',expires:Date.now()+60000});
  if (!reset?.code) {
    const location = recovery.headers.get('location');
    const target = location && new URL(location);
    const fragment = new URLSearchParams(target?.hash.slice(1));
    throw new Error(`Recovery redirect rejected (status ${recovery.status}, route ${target?.protocol}//${target?.host}${target?.pathname}, query keys ${[...(target?.searchParams.keys() || [])]}, fragment keys ${[...fragment.keys()]}, error ${target?.searchParams.get('error_code') || fragment.get('error_code') || 'none'}, email redirect ${recoveryLink.searchParams.get('redirect_to')}, type ${recoveryLink.searchParams.get('type')})`);
  }
  const recovered = choose(await client.auth.exchangeCodeForSession(reset.code));
  assert.equal(recovered.redirectType,'recovery');
  const updated = password();
  choose(await client.auth.updateUser({password:updated}));
  unauthorized(await make(key).auth.signInWithPassword({email:address,password:original}));
  const verified = make(key);
  choose(await verified.auth.signInWithPassword({email:address,password:updated}));
  if (receiptTest) {
    const removed = choose(await verified.functions.invoke('delete-athlune-account',{body:{password:updated}}));
    assert.equal(removed.result,'deleted');
    assert.deepEqual(choose(await admin.from('athlune_legal_acceptances').select('terms_version').eq('owner_id',confirmed.user.id)),[]);
    console.log('PASS verified registration receipt, server timestamp, account isolation, immutability and account deletion cascade');
  }
  console.log('PASS Supabase Auth confirmation, PKCE recovery and password change via local mail');
}

async function onboarding() {
  if (process.env.ATHLUNE_TEST_ONBOARDING !== '1') return;
  const E = require('../src/engine');
  const R = require('../src/cloud/records');
  const a = await account();
  const b = await account();
  const anotherDevice = make(key);
  choose(await anotherDevice.auth.signInWithPassword({email:a.address,password:a.credential}));
  const origin = randomUUID();
  const profile = {...E.defaultProfile,name:'Synthetic onboarding',equipment:'Gym',days:'5',level:'Advanced'};
  const save = (client,expected,next_step,draft) => client.rpc('athlune_save_onboarding',
    {origin,expected,next_step,draft});
  const draft = R.payload('profile',profile);
  assert.equal(choose(await a.client.rpc('athlune_session_active')),true);
  unauthorized(await anonymous.rpc('athlune_session_active'));
  const first = choose(await save(a.client,0,0,draft));
  assert.equal(first.revision,1);
  assert.deepEqual(choose(await b.client.from('athlune_onboarding').select('answers')),[]);
  unauthorized(await b.client.from('athlune_onboarding').update({step:1}).eq('owner_id',a.id));
  unauthorized(await anonymous.rpc('athlune_save_onboarding',{origin,expected:0,next_step:0,draft}));
  unauthorized(await save(a.client,first.revision,1,{...draft,health:{importedSteps:300}}));
  const next = choose(await save(a.client,first.revision,1,draft));
  const restored = choose(await anotherDevice.from('athlune_onboarding').select('origin_key,step,answers,revision').single());
  assert.equal(restored.origin_key,origin);
  assert.equal(restored.step,1);
  assert.deepEqual(restored.answers,draft);
  unauthorized(await save(a.client,first.revision,2,draft));
  const final = choose(await save(anotherDevice,next.revision,2,draft));
  const user = E.makeUser(profile);
  const records = Object.values(R.project(user)).sort(R.sortRows);
  assert.ok(records.length<=50);
  const params = {origin,expected:final.revision,title:profile.name,changes:records.map(row=>({
    ...row,operation_id:randomUUID(),base_revision:0,
  }))};
  const completed = choose(await anotherDevice.rpc('athlune_finish_onboarding',params));
  const retry = choose(await a.client.rpc('athlune_finish_onboarding',params));
  assert.equal(completed.id,retry.id);
  assert.equal(completed.origin_key,origin);
  assert.equal((await pull(a.client,completed.id)).length,records.length);
  assert.equal(choose(await a.client.from('athlune_profiles').select('id')).length,1);
  assert.deepEqual(choose(await a.client.from('athlune_onboarding').select('answers').single()).answers,{});
  unauthorized(await save(a.client,final.revision,2,draft));
  const existing = await create(b.client,'Existing profile');
  unauthorized(await save(b.client,0,0,draft));
  assert.equal(choose(await b.client.from('athlune_profiles').select('id').single()).id,existing.id);
  const {session} = choose(await a.client.auth.getSession());
  choose(await admin.auth.admin.signOut(session.access_token,'global'));
  // GoTrue may still return a user for this bearer before its access JWT expires.
  assert.equal(choose(await a.client.rpc('athlune_session_active')),false);
  assert.equal(choose(await b.client.rpc('athlune_session_active')),true);
  for (const table of ['athlune_accounts','athlune_profiles','athlune_records','athlune_onboarding']) {
    assert.deepEqual(choose(await a.client.from(table).select('*')),[]);
  }
  unauthorized(await a.client.rpc('athlune_pull',{target:completed.id}));
  unauthorized(await a.client.rpc('athlune_create_profile',{origin:randomUUID(),title:'Disabled session'}));
  unauthorized(await a.client.rpc('athlune_push',{target:completed.id,changes:[]}));
  unauthorized(await save(a.client,0,0,draft));
  unauthorized(await a.client.rpc('athlune_finish_onboarding',params));
  console.log('PASS revoked sessions denied across cloud tables and RPCs while another session stays active');
  console.log('PASS immutable per-account onboarding, second-client draft resume, completion retry and existing profile preservation');
}

async function run() {
  if (process.env.ATHLUNE_TEST_AUTOCONFIRM === '1') await immediateRegistration();
  else await emailVerification();
  await onboarding();
  const a = await account();
  const b = await account();
  const a2 = make(key);
  choose(await a2.auth.signInWithPassword({email:a.address,password:a.credential}));
  const first = await create(a.client,'Synthetic A');
  const second = await create(b.client,'Synthetic B');
  const otherProfile = await create(a.client,'Second profile for A');
  unauthorized(await anonymous.rpc('athlune_create_profile',{origin:randomUUID(),title:'Anonymous fixture'}));
  unauthorized(await anonymous.from('athlune_records').select('record_id'));
  unauthorized(await anonymous.rpc('athlune_pull',{target:first.id}));
  assert.deepEqual(choose(await b.client.from('athlune_profiles').select('id').eq('id',first.id)),[]);
  unauthorized(await b.client.rpc('athlune_pull',{target:first.id}));
  unauthorized(await b.client.rpc('athlune_push',{target:first.id,changes:[change('saved','legpress',{})]}));
  unauthorized(await b.client.from('athlune_records').delete().eq('profile_id',first.id));
  unauthorized(await b.client.from('athlune_profiles').update({label:'Denied'}).eq('id',first.id));
  unauthorized(await b.client.from('athlune_profiles').insert({id:randomUUID(), owner_id:a.id, origin_key:'denied',label:'Denied'}));
  unauthorized(await b.client.rpc('athlune_begin_delete',{target:a.id}));
  unauthorized(await a.client.from('athlune_operations').select('operation_id'));
  console.log('PASS Supabase anon denial, account RLS, direct mutation denial and privileged RPC isolation');

  const workout = change('workout','fixture-workout',{name:'Synthetic workout',date:'2026-04-05'});
  const exercise = change('exercise','fixture-exercise',{exercise:'legpress',position:0},0,workout.record_id);
  const set = change('set','fixture-set',{done:true,reps:'8',position:0},0,exercise.record_id);
  let reply = await push(a.client,first.id,[workout,exercise,set]);
  assert.deepEqual(reply.map(row=>row.status),['accepted','accepted','accepted']);
  assert.equal((await push(a.client,first.id,[set]))[0].applied_revision,reply[2].applied_revision);
  assert.equal((await pull(a2,first.id)).find(row=>row.kind==='set').payload.reps,'8');
  assert.deepEqual(await pull(a2,otherProfile.id),[]);
  assert.deepEqual(await pull(b.client,second.id),[]);
  assert.equal((await push(a.client,otherProfile.id,[set]))[0].status,'parent_missing');
  const food = change('food','fixture-food',{foodId:'fixture',date:'2026-04-05',qty:1});
  const checkpoint = reply[2].row.revision;
  await push(a2,first.id,[food]);
  assert.deepEqual((await pull(a.client,first.id,checkpoint)).map(row=>row.kind),['food']);
  unauthorized(await a.client.rpc('athlune_push',{target:first.id,changes:[change('measurement','ineligible',{importedSteps:3000})]}));
  const edit = change('set',set.record_id,{done:true,reps:'9',position:0},checkpoint,exercise.record_id);
  reply = await push(a.client,first.id,[edit]);
  const stale = change('set',set.record_id,{done:true,reps:'10',position:0},checkpoint,exercise.record_id);
  assert.equal((await push(a2,first.id,[stale]))[0].status,'conflict');
  const drop = change('set',set.record_id,{},reply[0].row.revision,exercise.record_id,true);
  assert.equal((await push(a.client,first.id,[drop]))[0].status,'accepted');
  assert.equal((await pull(a2,first.id)).find(row=>row.kind==='set').deleted,true);
  assert.equal((await push(a2,first.id,[stale]))[0].status,'conflict');
  console.log('PASS Supabase multi-client exchange, isolation, idempotence, rejected field, revisions and tombstones');

  const object = `${a.id}/${first.id}/${createHash('sha256').update('fixture-photo').digest('hex')}.jpg`;
  const owner = a.client.storage.from(bucketName);
  const other = b.client.storage.from(bucketName);
  choose(await owner.upload(object,photo,{contentType:'image/jpeg'}));
  uploaded.push(object);
  assert.ok(choose(await owner.createSignedUrl(object,30)).signedUrl);
  unauthorized(await other.download(object));
  unauthorized(await other.createSignedUrl(object,30));
  unauthorized(await other.upload(object,photo,{contentType:'image/jpeg',upsert:true}));
  const blockedDelete = await other.remove([object]);
  assert.ok(blockedDelete.error || blockedDelete.data?.length === 0);
  assert.equal((await owner.download(object)).error,null);
  const publicPath = owner.getPublicUrl(object).data.publicUrl;
  const publicResponse = await fetch(publicPath);
  assert.equal(publicResponse.ok,false);
  unauthorized(await anonymous.storage.from(bucketName).download(object));
  const separateSession = make(key);
  const {session:photoSession} = choose(await separateSession.auth.signInWithPassword({email:a.address,password:a.credential}));
  choose(await admin.auth.admin.signOut(photoSession.access_token,'local'));
  unauthorized(await separateSession.storage.from(bucketName).createSignedUrl(object,30));
  unauthorized(await separateSession.storage.from(bucketName).upload(object,photo,{contentType:'image/jpeg',upsert:true}));
  unauthorized(await separateSession.functions.invoke('delete-athlune-account',{body:{password:a.credential}}));
  assert.ok(choose(await owner.createSignedUrl(object,30)).signedUrl);
  console.log('PASS Supabase private Storage, owner download and cross-account/anonymous denial');

  unauthorized(await anonymous.functions.invoke('delete-athlune-account',{body:{password:a.credential}}));
  unauthorized(await a.client.functions.invoke('delete-athlune-account',{body:{password:'incorrect synthetic password'}}));
  const {deleting} = choose(await a.client.from('athlune_accounts').select('deleting').single());
  assert.equal(deleting,false);
  choose(await admin.rpc('athlune_begin_delete',{target:a.id}));
  unauthorized(await a2.rpc('athlune_push',{target:first.id,changes:[change('saved','legpress',{})]}));
  unauthorized(await owner.upload(object,photo,{contentType:'image/jpeg',upsert:true}));
  const removal = choose(await a.client.functions.invoke('delete-athlune-account',{body:{password:a.credential}}));
  assert.equal(removal.result,'deleted');
  unauthorized(await a2.auth.getUser());
  assert.deepEqual(choose(await admin.from('athlune_profiles').select('id').eq('owner_id',a.id)),[]);
  const residual = await admin.storage.from(bucketName).download(object);
  assert.ok(residual.error);
  assert.equal((await b.client.auth.getUser()).error,null);
  console.log('PASS Supabase Edge reauthentication, deletion hold, photo cleanup, account cascade and session invalidation');

  if (process.env.ATHLUNE_TEST_LEGAL === '1') {
    const c = await account();
    const profile = await create(c.client,'Synthetic support deletion');
    const name = createHash('sha256').update('operator-deletion').digest('hex');
    const object = `${c.id}/${profile.id}/${name}.jpg`;
    uploaded.push(object);
    choose(await c.client.storage.from(bucketName).upload(object,photo,{contentType:'image/jpeg'}));
    choose(await admin.rpc('athlune_begin_delete',{target:c.id}));
    const files = choose(await admin.rpc('athlune_deletion_objects',{target:c.id}));
    assert.deepEqual(files.map(file=>file.name),[object]);
    choose(await admin.storage.from(bucketName).remove(files.map(file=>file.name)));
    assert.deepEqual(choose(await admin.rpc('athlune_deletion_objects',{target:c.id})),[]);
    choose(await admin.auth.admin.deleteUser(c.id));
    assert.deepEqual(choose(await admin.from('athlune_profiles').select('id').eq('owner_id',c.id)),[]);
    unauthorized(await c.client.auth.getUser());
    console.log('PASS verified-email request backend workflow: operator hold, Storage cleanup and Auth deletion');
  }
}

run().finally(async () => {
  if (uploaded.length) await admin.storage.from(bucketName).remove(uploaded);
  for (const id of accountIds) await admin.auth.admin.deleteUser(id);
}).catch(error => {
  console.error('Local Supabase fixture failed:',error.message);
  process.exitCode = 1;
});
