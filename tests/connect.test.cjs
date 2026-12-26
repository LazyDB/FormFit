const test = require('node:test');
const assert = require('node:assert/strict');
const {call,message,diagnostic,accountRecovery,username,validUsername,validInvite} = require('../src/connect/api');

test('Connect validates username and invitation syntax and normalizes handle lookup',()=>{
  assert.equal(username('  Trainer_1 '),'trainer_1');
  assert.equal(validUsername('Trainer_1'),true);
  for (const candidate of ['ab','1trainer','two names','runner@email.example','tráiner']) {
    assert.equal(validUsername(candidate),false);
  }
  assert.equal(validInvite('A'.repeat(32)),true);
  assert.equal(validInvite('X'.repeat(32)),false);
});

test('Connect rejects incompatible response shapes and preserves valid signup and readiness states',async()=>{
  await assert.rejects(call(async()=>({error:'rate_limited'}),'search'),{code:'rate_limited'});
  for (const result of [null,[],{}, {profile:{username:'missing-id'}}]) {
    await assert.rejects(call(async()=>result,'me'),{code:'schema_unsupported'});
  }
  assert.deepEqual(await call(async()=>({profile:null}),'me'),{profile:null});
  await assert.rejects(call(async()=>({upcoming:[]}),'summary'),{code:'schema_unsupported'});
  await assert.rejects(call(async()=>({id:'unexpected'}),'share'),{code:'schema_unsupported'});
  const result = await call(async (action,params)=>({action,params}),'search',{query:'trainer'});
  assert.deepEqual(result,{action:'search',params:{query:'trainer'}});
});

test('Connect separates setup, network, schema, session and permission failures without leaking diagnostics',()=>{
  const errors = [
    [{code:'PGRST202'},/missing the required Connect database functions/,false],
    [{code:'connect_unavailable'},/Connect is turned off/,false],
    [{code:'profile_required'},/Create an Athlune social profile/,false],
    [{code:'PGRST204'},/schema is incompatible/,false],
    [{code:'PGRST303',status:401},/session needs verification/,true],
    [{code:'42501',message:'Cloud account session is no longer active'},/session needs verification/,true],
    [{code:'42501',status:403},/denied this Connect action/,true],
    [{code:'connection_required'},/offline/,false],
    [{name:'TypeError',message:'Network request failed'},/could not reach the cloud/,false],
  ];
  for (const [error,pattern,recover] of errors) {
    assert.match(message(error),pattern);
    assert.equal(accountRecovery(error),recover);
  }
  assert.match(message({code:'training_unavailable'},'training-readiness'),/sharing is turned off/);
  const privateError = {code:'PGRST202',message:'private admin detail',details:'access-token-text'};
  assert.equal(diagnostic(privateError),'migrations_missing · PGRST202');
  assert.equal(diagnostic({code:'unexpected-user@example.test',message:'secret'}),'unknown_error');
});
