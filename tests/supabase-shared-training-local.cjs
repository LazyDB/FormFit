// Tests real Auth and RPC behavior on a disposable loopback project.
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {createClient} = require('@supabase/supabase-js');
const url = process.env.ATHLUNE_TEST_URL;
const key = process.env.ATHLUNE_TEST_PUBLISHABLE_KEY;
const secret = process.env.ATHLUNE_TEST_SERVER_KEY;
assert.match(url||'',/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/?$/);
assert.ok(key&&secret);
const client = token=>createClient(url,token,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const admin=client(secret), anon=client(key), owned=[];
const ok = response=>{if(response.error) throw Error(response.error.code+' '+response.error.message);return response.data;};
const rpc = (person,name,action,params={})=>person.rpc(name,{action,params}).then(ok);
const base = (person,action,params)=>rpc(person,'athlune_connect',action,params);
const training = (person,action,params)=>rpc(person,'athlune_training',action,params);
const error = (result,code)=>assert.equal(result.error,code);
const success = result=>assert.equal(result.ok,true);
async function create(name) {
  const suffix=randomUUID().slice(0,8);
  const email='shared-'+name+'-'+suffix+'@example.com', password='Fixture!Aa7'+randomUUID();
  const user=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user;
  owned.push(user.id);
  const person=client(key);
  ok(await person.auth.signInWithPassword({email,password}));
  const created=await base(person,'save_profile',{username:name+'_'+suffix,display_name:name});
  assert.ok(created.profile?.id,JSON.stringify(created));
  await base(person,'save_privacy',{discoverable:true,requests:true,activity_sharing:false});
  return {person,id:created.profile.id,user:user.id,password};
}
const snapshot={name:'Private-free programme',exercises:[{id:'legpress',sets:3,reps:8,rest:75,weight:120,note:'EXCLUDED',maxReps:10}]};
const like = (person,id,reaction)=>training(person,'react',{id,reaction});

async function saveWork(user,workout,profile) {
  const now=Date.now();
  const fit=profile||ok(await user.rpc('athlune_create_profile',{origin:randomUUID(),title:'Private fitness'})).id;
  const data=[
    ['workout',workout,null,{name:'Personal workout',date:new Date().toISOString().slice(0,10),started:now,ended:now+30000,
      durationMs:120000,note:'SECRET_WORKOUT_NOTE'}],
    ['exercise',workout+'-exercise',workout,{exercise:'legpress',position:0}],
    ['set',workout+'-set',workout+'-exercise',{done:true,position:0,reps:'10',weight:'87'}],
  ];
  const changes=data.map(([kind,record_id,parent_id,payload])=>({kind,record_id,parent_id,payload,base_revision:0,deleted:false,operation_id:randomUUID()}));
  assert.ok(ok(await user.rpc('athlune_push',{target:fit,changes})).every(r=>r.status==='accepted'));
  return fit;
}

async function main() {
  assert.ok((await anon.rpc('athlune_training',{action:'activity',params:{}})).error);
  const A=await create('alpha');
  if(process.argv.includes('--gate')){
    error(await training(A.person,'summary'),'training_unavailable');
    assert.ok((await training(A.person,'export')).training);
    console.log('PASS disabled training rollout preserves account export');
    return;
  }
  const [B,C]=await Promise.all([create('bravo'),create('charlie')]);
  success(await base(A.person,'send',{id:B.id}));
  success(await base(B.person,'accept',{id:A.id}));
  assert.ok((await B.person.schema('athlune_training_private').from('activities').select('*')).error);
  error(await training(A.person,'share',{friends:[B.id,C.id],snapshot,operation:randomUUID()}),'friend_required');
  const operation=randomUUID();
  const shared=await training(A.person,'share',{friends:[B.id],snapshot,message:'Join this block',operation});
  success(shared);
  assert.deepEqual(await training(A.person,'share',{friends:[B.id],snapshot:{...snapshot,name:'Later edit'},operation}),shared);
  const received=(await training(B.person,'received')).items;
  assert.equal(received.length,1);
  const invitation=received[0];
  assert.equal(invitation.snapshot.name,snapshot.name);
  assert.deepEqual(invitation.snapshot.exercises,[{id:'legpress',sets:3,reps:8,rest:75,maxReps:10}]);
  assert.deepEqual((await training(C.person,'received')).items,[]);
  error(await training(C.person,'accept_share',{id:invitation.id}),'training_unavailable');
  error(await training(A.person,'accept_share',{id:invitation.id}),'training_unavailable');
  success(await training(B.person,'accept_share',{id:invitation.id}));
  error(await training(A.person,'cancel_share',{id:invitation.id}),'training_changed');
  for(const action of ['decline_share','cancel_share']){
    const fresh=await training(A.person,'share',{friends:[B.id],snapshot,operation:randomUUID()});
    success(fresh);
    const row=(await training(B.person,'received')).items.find(r=>r.programme_id===fresh.id);
    success(await training(action==='decline_share'?B.person:A.person,action,{id:row.id}));
  }
  const ownerNotices=(await training(A.person,'inbox')).items;
  assert.ok(ownerNotices.some(row=>row.kind==='routine_accepted'));
  const row=ownerNotices[0];
  error(await training(C.person,'read',{id:row.id}),'training_unavailable');
  success(await training(A.person,'read',{id:row.id}));
  assert.equal((await training(A.person,'inbox')).items.find(n=>n.id===row.id).read,true);
  success(await training(A.person,'unread',{id:row.id}));
  console.log('PASS immutable programme, idempotent send, consent and recipient-only transitions with owner notifications');

  const starts_at=new Date(Date.now()+600000).toISOString();
  success(await training(A.person,'schedule',{friends:[B.id],snapshot,operation:randomUUID(),title:'Local training',
    starts_at,minutes:40,message:'Bring water'}));
  const nowSession=(await training(B.person,'sessions')).items[0];
  const id=nowSession.id;
  assert.equal(nowSession.starts_at.slice(0,19),starts_at.slice(0,19));
  error(await training(C.person,'session',{id}),'training_unavailable');
  error(await training(B.person,'reschedule',{id,version:1,starts_at}),'training_unavailable');
  success(await training(B.person,'accept_session',{id,version:1}));
  success(await training(A.person,'reschedule',{id,version:1,starts_at:new Date(Date.now()+1100000).toISOString()}));
  error(await training(B.person,'decline_session',{id,version:1}),'training_changed');
  assert.equal((await training(B.person,'session',{id})).session.state,'accepted');
  const notices=(await training(B.person,'summary'));
  assert.ok(notices.upcoming.some(item=>item.id===id));
  assert.ok((await training(B.person,'inbox')).items.some(row=>row.kind==='session_rescheduled'));
  assert.ok((await training(B.person,'inbox')).items.some(row=>row.kind==='session_upcoming'));
  const bFit=await saveWork(B.person,'training-'+id);
  error(await training(A.person,'complete',{id,fitness_profile:bFit}),'sync_workout');
  success(await training(B.person,'complete',{id,fitness_profile:bFit}));
  success(await training(B.person,'complete',{id,fitness_profile:bFit}));
  assert.equal((await training(A.person,'session',{id})).session.participants.find(p=>p.person?.id===B.id).completed,true);
  await base(B.person,'save_privacy',{discoverable:true,requests:true,activity_sharing:true});
  const sharedCompletion=await training(B.person,'preview',{fitness_profile:bFit,workout:'training-'+id,session:true});
  assert.equal(sharedCompletion.summary.training,'Training Together');
  await base(B.person,'save_privacy',{discoverable:true,requests:true,activity_sharing:false});
  success(await training(A.person,'cancel_session',{id,version:2}));
  assert.equal((await training(B.person,'session',{id})).session.cancelled,true);
  assert.ok(!(await training(B.person,'summary')).upcoming.some(item=>item.id===id));
  assert.ok((await training(B.person,'inbox')).items.some(row=>row.kind==='session_cancelled'));
  const toDecline=await training(A.person,'schedule',{friends:[B.id],snapshot,operation:randomUUID(),
    title:'Declined training',starts_at,minutes:45});
  success(toDecline);
  const declinedId=(await training(B.person,'sessions')).items.find(item=>item.title==='Declined training').id;
  success(await training(B.person,'decline_session',{id:declinedId,version:1}));
  assert.equal((await training(A.person,'session',{id:declinedId})).session.participants.find(p=>p.person?.id===B.id).state,'declined');
  console.log('PASS timezone instant, session consent, organiser controls, upcoming and cancellation notices, isolated completion');

  const fit=await saveWork(A.person,'activity-workout');
  const options={fitness_profile:fit,workout:'activity-workout',milestones:true,achievements:true};
  error(await training(A.person,'publish',options),'activity_opt_in');
  await base(A.person,'save_privacy',{discoverable:true,requests:true,activity_sharing:true});
  const {summary}=await training(A.person,'preview',options);
  assert.deepEqual(summary,{sets:1,exercises:1,programme:'Personal workout',duration_ms:120000,milestones:[]});
  for(const workout of ['second-workout','third-workout','fourth-workout']) await saveWork(A.person,workout,fit);
  const badgeOptions={discoverable:true,requests:true,activity_sharing:true,show_achievements:true,fitness_profile:fit};
  error(await base(A.person,'save_privacy',{...badgeOptions,achievements:['health-connect-steps']}),'invalid_privacy');
  assert.deepEqual((await base(A.person,'save_privacy',{...badgeOptions,
    achievements:['first-workout','ten-workouts']})).profile.achievements,['first-workout']);
  const withMilestones=await training(A.person,'preview',options);
  assert.deepEqual(withMilestones.summary.milestones,['four-workouts-28d','first-workout']);
  error(await training(B.person,'publish',options),'activity_opt_in');
  await base(B.person,'save_privacy',{discoverable:true,requests:true,activity_sharing:true});
  error(await training(B.person,'publish',options),'sync_workout');
  error(await training(A.person,'publish',{...options,approved:{...summary,sets:999}}),'training_changed');
  const approved={...options,approved:withMilestones.summary};
  success(await training(A.person,'publish',approved));
  success(await training(A.person,'publish',approved));
  const feed=(await training(B.person,'activity')).items;
  assert.equal(feed.length,1);
  assert.deepEqual((await training(C.person,'activity')).items,[]);
  const event=feed[0].id;
  error(await like(C.person,event,'like'),'training_unavailable');
  success(await like(B.person,event,'like'));
  success(await like(B.person,event,'celebrate'));
  assert.equal((await training(B.person,'activity')).items[0].mine_reaction,'celebrate');
  assert.equal((await training(A.person,'activity')).items[0].celebrates,1);
  assert.equal((await training(A.person,'inbox')).items.filter(n=>n.kind==='activity_reacted').length,1);
  success(await like(B.person,event,null));
  assert.equal((await training(A.person,'activity')).items[0].celebrates,0);
  await base(A.person,'save_privacy',{discoverable:true,requests:true,activity_sharing:false});
  assert.deepEqual((await training(B.person,'activity')).items,[]);
  await base(A.person,'save_privacy',{discoverable:true,requests:true,activity_sharing:true});
  success(await training(B.person,'retract',{id:event}));
  assert.equal((await training(A.person,'activity')).items.length,1);
  success(await training(A.person,'retract',{id:event}));
  assert.deepEqual((await training(B.person,'activity')).items,[]);
  const reapproved=await training(A.person,'preview',options);
  success(await training(A.person,'publish',{...options,approved:reapproved.summary}));
  success(await base(B.person,'block',{id:A.id}));
  assert.deepEqual((await training(B.person,'activity')).items,[]);
  assert.deepEqual((await training(B.person,'received')).items,[]);
  error(await training(B.person,'session',{id}),'training_unavailable');
  error(await training(B.person,'complete',{id,fitness_profile:bFit}),'training_closed');
  error(await training(C.person,'complete',{id,fitness_profile:bFit}),'training_closed');
  success(await base(B.person,'unblock',{id:A.id}));
  assert.deepEqual((await training(B.person,'activity')).items,[]);
  for(const friend of [B,C]){
    success(await base(A.person,'send',{id:friend.id}));
    success(await base(friend.person,'accept',{id:A.id}));
  }
  const batch=await training(A.person,'share',{friends:[B.id,C.id],snapshot,operation:randomUUID()});
  success(batch);
  for(const friend of [B,C]){
    const sharedToFriend=(await training(friend.person,'received')).items.find(invite=>invite.programme_id===batch.id);
    assert.equal(sharedToFriend?.snapshot.name,snapshot.name);
  }
  console.log('PASS one immutable snapshot and independent invitations for multiple accepted friends');
  assert.ok((await training(A.person,'export')).training.shared_activity.length);
  const deletion=ok(await A.person.functions.invoke('delete-athlune-account',{body:{password:A.password}}));
  assert.equal(deletion.result,'deleted');
  assert.ok((await A.person.auth.getUser()).error);
  assert.deepEqual((await training(B.person,'sessions')).items,[]);
  assert.ok((await training(B.person,'export')).training.participation.every(row=>row.session_id!==id));
  assert.equal(ok(await admin.from('athlune_profiles').select('id').eq('id',fit)).length,0);
  assert.equal(ok(await admin.from('athlune_profiles').select('id').eq('id',bFit)).length,1);
  console.log('PASS opt-in private projection, audience revocation, reaction uniqueness and removal, foreign-account isolation and deletion cascade');
}
main().finally(async()=>{for(const id of owned) await admin.auth.admin.deleteUser(id);})
  .catch(error=>{console.error(error.stack?.split('\n').slice(0,9).join('\n'));process.exitCode=1;});
