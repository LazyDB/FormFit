const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../src/cloud/access');
const P = require('../src/cloud/profiles');
const S = require('../src/cloud/sync');

const now = 2000000000000;
const account = (id, backend='fixture.invalid') => ({id,scope:`${backend}/${id}`});
const a = account('a');
const b = account('b');
const shape = (id, extra) => ({id,profile:{name:id},history:[{id:'legacy-workout'}],...extra});
const snapshot = (...users) => ({version:1,activeId:users[0]?.id,users});
const session = {access_token:'test-access',refresh_token:'test-refresh',expires_at:(now-10000)/1000,user:{
  id:a.id,email:'synthetic@athlune.example',email_confirmed_at:'2026-01-01T00:00:00Z',
}};

test('startup hides every protected surface until storage and authentication resolve', () => {
  const read = (changes) => A.launchState({loaded:true,startup:false,identity:a,profile:shape('mine'),...changes});
  assert.equal(read({loaded:false}),'loading');
  assert.equal(read({startup:true}),'loading');
  assert.equal(read({loadError:true}),'storage-error');
  assert.equal(read({identity:null}),'authentication');
  assert.equal(read({unavailable:'missing configuration'}),'configuration');
  assert.equal(read({recovering:true}),'recovery');
  assert.equal(read({profile:null}),'profile');
  assert.equal(read({healthStep:true}),'health');
  assert.equal(read({identity:{...a,offline:true}}),'application');
});

test('offline sessions require a matching secure grant and reject explicit logout and revoked sessions', () => {
  const grant = {id:a.id,checkedAt:now-60000};
  assert.equal(A.offlineGrant(session,grant,now).user.id,a.id);
  assert.equal(A.offlineGrant(session,{blocked:true},now),null);
  assert.equal(A.offlineGrant(session,null,now),null);
  assert.equal(A.offlineGrant(null,grant,now),null);
  assert.equal(A.offlineGrant(session,{id:b.id,checkedAt:now-5},now),null);
  assert.equal(A.offlineGrant(session,{id:a.id,checkedAt:now-A.OFFLINE_WINDOW},now),null);
  assert.equal(A.offlineGrant(session,{id:a.id,checkedAt:now+1},now),null);
  assert.equal(A.offlineGrant({...session,user:{...session.user,email_confirmed_at:null}},grant,now),null);
  assert.equal(A.authTransient({name:'AuthRetryableFetchError'}),true);
  assert.equal(A.authTransient({status:503}),true);
  assert.equal(A.authTransient({status:401}),false);
  assert.equal(A.authTransient({status:403}),false);
});

test('V3 secure sessions with an existing owned profile can use their remaining token lifetime offline', () => {
  const oldSession = {...session,expires_at:(now+3600000)/1000};
  assert.equal(A.offlineGrant(oldSession,null,now,true).until,now+3600000);
  assert.equal(A.offlineGrant(oldSession,null,now,false),null);
  assert.equal(A.offlineGrant(session,null,now,true),null);
});

test('claiming an unassigned profile preserves original history and hides it from another account', () => {
  const local = shape('legacy',{photos:[{id:'fixture-photo'}],adventure:{xp:111}});
  const other = shape('unassigned');
  const first = snapshot(local,other);
  assert.deepEqual(P.accountProfiles(first,a),[]);
  assert.equal(P.legacyProfiles(first).length,2);
  const owned = P.assignProfile(first,a,local.id);
  assert.equal(P.selectProfile(owned,a),local);
  assert.deepEqual(P.accountProfiles(owned,b),[]);
  assert.deepEqual(P.legacyProfiles(owned),[other]);
  assert.equal(P.assignProfile(owned,b,local.id),owned);
  assert.equal(P.selectProfile(owned,account('a','second-backend.invalid')),undefined);
  assert.equal(P.selectProfile(owned,{...a,offline:true}),local);
  assert.equal(P.selectProfile(owned,null),undefined);
});

test('V3 bindings reserve existing ownership and keep per-account active profiles and setup progress independent', () => {
  const original = shape('bound-v3');
  const alpha = S.put(snapshot(original),S.initial(a.id,'cloud-original',original.id));
  assert.equal(P.selectProfile(alpha,a),original);
  assert.deepEqual(P.legacyProfiles(alpha),[]);
  const newest = P.addProfile(alpha,b,shape('my-new-profile'),{draft:{step:1},healthStep:'my-new-profile'});
  const state = P.editAccount(newest,a,{draft:{step:2}});
  assert.equal(P.selectProfile(state,a),original);
  assert.equal(P.selectProfile(state,b).id,'my-new-profile');
  assert.equal(P.details(state,a).draft.step,2);
  assert.equal(P.details(state,b).draft.step,1);
  assert.equal(P.details(state,a).healthStep,undefined);
  assert.equal(P.details(state,b).healthStep,'my-new-profile');
});

test('legal configuration stays explicit and password rules follow environment policy', () => {
  assert.equal(A.httpsDocument(),undefined);
  assert.equal(A.httpsDocument('http://policy.athlune.invalid'),undefined);
  assert.equal(A.httpsDocument('https://example.com/privacy'),undefined);
  assert.equal(A.httpsDocument('https://user:secret@docs.athlune.invalid/privacy'),undefined);
  assert.equal(A.httpsDocument('https://docs.athlune.invalid/privacy'),undefined);
  const policy = A.passwordPolicy('12','lower,upper,digit,symbol,unsupported');
  assert.equal(policy.minimum,12);
  assert.ok(A.passwordChecks('Athlune!2026',policy).every(rule=>rule.met));
  assert.ok(A.passwordChecks('athluneoffline',policy).some(rule=>!rule.met));
  assert.ok(A.passwordChecks('🏋'.repeat(30),policy).some(rule=>!rule.met));
  assert.equal(A.passwordPolicy('4').minimum,8);
});

test('registration requires both distinct versioned legal documents from the active backend configuration', () => {
  const fixture = {backend:'https://auth.fixture.invalid',bundleBackend:'https://auth.fixture.invalid/',
    privacy:'https://fixture.github.io/athlune-legal/privacy.html',privacyVersion:'1.0.0',
    terms:'https://fixture.github.io/athlune-legal/terms.html',termsVersion:'2.0.0',
    deletion:'https://fixture.github.io/athlune-legal/delete-account.html'};
  const documents = {status:'approved',privacy:{url:fixture.privacy,version:'1.0.0'},
    terms:{url:fixture.terms,version:'2.0.0'},deletion:fixture.deletion};
  const legal = A.legalConfig(fixture,documents);
  assert.equal(A.registrationReady(legal),true);
  assert.equal(legal.deletion,fixture.deletion);
  assert.deepEqual(A.registrationReceipt(legal,true,now),{terms_acknowledged_at:new Date(now).toISOString(),
    privacy_document:fixture.privacy,terms_document:fixture.terms,privacy_version:'1.0.0',terms_version:'2.0.0'});
  assert.throws(()=>A.registrationReceipt(legal,false,now),/documents are required/);
  for (const changes of [
    {bundleBackend:'https://other.fixture.invalid'}, {terms:fixture.privacy}, {privacyVersion:''}, {termsVersion:'draft-3.0.2'}, {deletion:''},
    {terms:'https://127.0.0.1:9000/terms.html'}, {terms:'https://policy.example.com/terms.html'}, {privacy:'https://192.168.1.6/privacy.html'},
  ]) assert.equal(A.registrationReady(A.legalConfig({...fixture,...changes},documents)),false);
  assert.equal(A.registrationReady(A.legalConfig(fixture)),false);
  const dev = {backend:fixture.backend,bundleBackend:fixture.bundleBackend,development:true,packageName:'com.formfit.fitness.dev'};
  assert.equal(A.registrationReady(A.legalConfig(dev,documents)),true);
  assert.equal(A.registrationReady(A.legalConfig({...dev,privacy:'http://localhost/old.html',termsVersion:'obsolete'},documents)),true);
  assert.equal(A.registrationReady(A.legalConfig({...dev,development:false},documents)),false);
});

test('bundled drafts work on hosted and loopback Metro development projects with no legal environment variables', () => {
  for (const backend of ['https://127.0.0.1:9115','https://dev-fixture.supabase.co']) {
    const fixture = {backend,bundleBackend:backend,development:true,packageName:'com.formfit.fitness.dev'};
    const legal = A.legalConfig(fixture);
    assert.equal(A.registrationReady(legal),true);
    assert.equal(legal.draft,true);
    assert.equal(legal.documents.privacy.blocks.length>0,true);
    const receipt = A.registrationReceipt(legal,true,now);
    assert.equal(receipt.terms_version,'draft-3.0.2');
    assert.equal(receipt.terms_document,'http://127.0.0.1:8020/terms.html');
    assert.throws(()=>A.registrationReceipt(legal,false,now),/documents are required/);
    for (const changes of [{development:false},{packageName:'com.formfit.fitness'},
      {bundleBackend:'https://other-fixture.supabase.co'}]) {
      assert.equal(A.registrationReady(A.legalConfig({...fixture,...changes})),false);
    }
  }
});

test('immediate email sessions are isolated to the Metro development project and offline grant', () => {
  const backend = 'https://dev.project.invalid';
  const fixture = {backend,bundleBackend:backend,development:true,packageName:'com.formfit.fitness.dev'};
  assert.equal(A.isDevelopmentProject(fixture),true);
  for (const changes of [{development:false},{packageName:'com.formfit.fitness'},{bundleBackend:null},
    {bundleBackend:'https://other.project.invalid'}]) {
    assert.equal(A.isDevelopmentProject({...fixture,...changes}),false);
  }
  assert.equal(A.emailAuthMode({mailer_autoconfirm:false},false),'confirmation');
  assert.equal(A.emailAuthMode({mailer_autoconfirm:false},true),'confirmation');
  assert.equal(A.emailAuthMode({mailer_autoconfirm:true},true),'development');
  assert.equal(A.emailAuthMode({mailer_autoconfirm:true},false),null);
  assert.equal(A.emailAuthMode({},true),null);
  const grant = {id:a.id,checkedAt:now-5000,development:true};
  assert.equal(A.offlineGrant(session,grant,now,true),null);
  assert.equal(A.offlineGrant(session,grant,now,false,true).user.id,a.id);
});
