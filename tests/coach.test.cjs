const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../src/engine');
const C=require('../src/coach/context');
const R=require('../src/coach/rules');
const A=require('../src/coach/actions');
const S=require('../src/coach/storage');
const {offlineProvider:P,classify,visible}=require('../src/coach/provider');

const date='2026-12-08', now=new Date(date+'T12:00:00').getTime();
const user=(profile={})=>E.makeUser({...E.defaultProfile,...profile});
const session=(id,day,weight=40,reps=10,rir='2')=>({id,date:day,name:'Gym',entries:[
  {id:'bench',sets:[{id:id+'-set',weight:String(weight),reps:String(reps),rir,type:'Working',done:true}]},
]});
const program={kind:'program',days:2,minutes:20,equipment:'Home (bodyweight)',goal:'General fitness'};

test('context distinguishes missing and incomplete records from observed values',()=>{
  const u=user();
  u.history=[{id:'bad',date:'broken',entries:[]}];
  u.days[date]={foods:[{name:'Unknown',qty:1,kcal:100}],sleep:0,energy:0,soreness:0};
  const ctx=C.build(u,date);
  assert.equal(ctx.index.sessions.length,0);
  assert.equal(ctx.gap,null);
  assert.equal(ctx.recovery.sleep,null);
  assert.equal(ctx.report.nutrition.logged,1);
  assert.equal(ctx.report.nutrition.protein,null);
  assert.ok(!R.recommend(u,ctx).some(rec=>rec.key==='protein'));
  assert.ok(R.recommend(u,ctx).some(rec=>rec.key==='beginner'));
});

test('safety takes priority over preferences, redirects rest, and guards executable changes',()=>{
  const u=user();
  u.days[date]={foods:[],recovery:{pain:true},activity:{rest:true}};
  const ctx=C.build(u,date);
  assert.equal(R.recommend(u,ctx)[0].category,'safety');
  assert.ok(!R.recommend(u,ctx).some(rec=>rec.category==='training'));
  assert.match(A.preview(u,{kind:'session',mode:'recovery',routineId:u.plan[0].id},date,now).error,/safety/);
  const urgent=P.respond(u,ctx,'I have chest tightness');
  assert.equal(urgent.cards.length,1);
  assert.equal(urgent.cards[0].key,'urgent');
  assert.equal(urgent.cards[0].action,null);
  assert.equal(C.symptoms('I fainted after my workout'),'urgent');
  assert.equal(C.symptoms('severe difficulty breathing'),'urgent');
  const saved=S.saveExchange(u,'I have chest tightness',urgent,date);
  assert.deepEqual(R.recommend(saved,C.build(saved,date)).map(item=>item.key),['urgent']);
});

test('plateau requires four distinct dates over three weeks with comparable reps and effort',()=>{
  const u=user({level:'Intermediate'});
  u.history=['2026-11-10','2026-11-17','2026-11-24','2026-12-01'].map((day,index)=>session('s'+index,day));
  assert.equal(C.plateau(C.build(u,date).index,'bench',date).count,4);
  u.history.push(session('changed','2026-12-07',40,11));
  assert.equal(C.plateau(C.build(u,date).index,'bench',date),null);
  u.history=u.history.slice(0,2);
  assert.equal(C.plateau(C.build(u,date).index,'bench',date),null);
});

test('programme changes are previewed, validated, applied and undone without rewriting history',()=>{
  const u=user();u.history=[session('old','2026-12-02')];
  const proposed=A.preview(u,program,date,now);
  assert.ok(proposed.after,proposed.error);
  assert.equal(u.profile.equipment,'Gym');
  assert.ok(proposed.after.plan.every(row=>row.exercises.every(entry=>E.exercise(entry.id).equipment==='Bodyweight')));
  const applied=A.accept(u,proposed,now).user;
  assert.equal(applied.profile.equipment,'Home (bodyweight)');
  assert.equal(applied.history,u.history);
  const restored=A.undo(applied).user;
  assert.equal(restored.profile,u.profile);
  assert.equal(restored.plan,u.plan);
  assert.match(A.accept({...u,plan:[]},proposed,now).error,/source changed/i);
  assert.match(A.undo({...applied,plan:[]}).error,/overwrite/);
  assert.match(A.accept(u,{...proposed,kind:'schedule'},now).error,/source changed/i);
  assert.match(A.preview(u,{...program,days:5},date,now).error,/one day/);
  assert.match(A.preview(u,{kind:'arbitrary'},date,now).error,/unsupported/);
});

test('rescheduling moves one saved slot and rejects rest days',()=>{
  const u={...user(),workoutSchedule:{date:'2026-12-07',routineId:'day0'}};
  const missed=R.recommend(u,C.build(u,date)).find(rec=>rec.key==='missed');
  assert.equal(missed.action.kind,'schedule');
  const action={kind:'schedule',date:'2026-12-09'};
  const preview=A.preview(u,action,date,now);
  const moved=A.accept(u,preview,now).user;
  assert.equal(moved.workoutSchedule.date,action.date);
  assert.equal(moved.workoutSchedule.routineId,'day0');
  assert.equal(A.undo(moved).user.workoutSchedule.date,u.workoutSchedule.date);
  u.days[action.date]={activity:{rest:true}};
  assert.match(A.preview(u,action,date,now).error,/available/);
});

test('live adjustment preserves completed sets and rejects a stale preview',()=>{
  const u=user();
  u.active=E.startSession(u.plan[0]);
  u.active.entries[0].sets[0].done=true;
  const original=u.active.entries[0].sets[0];
  const proposed=A.preview(u,{kind:'session',mode:'recovery'},date,now);
  assert.ok(proposed.after,proposed.error);
  const next=A.accept(u,proposed,now).user;
  assert.ok(next.active.entries.some(item=>item.sets.includes(original)));
  assert.equal(next.history,u.history);
  assert.equal(A.undo(next).user.active,u.active);
  assert.match(A.accept({...u,active:{...u.active,pausedAt:now}},proposed,now).error,/source changed/i);
});

test('offline intents route to actual features and reject unsupported prompts',()=>{
  const u=user(), ctx=C.build(u,date);
  const a=P.respond(u,ctx,'I only have 20 minutes');
  assert.equal(a.cards[0].action.minutes,20);
  assert.equal(a.cards[0].action.mode,'short');
  assert.equal(P.respond(u,ctx,'The gym is too busy').cards[0].action.mode,'busy');
  assert.equal(P.respond(u,ctx,'Help me perform my first push-up').cards[0].action.id,'wallpush');
  assert.equal(classify('Show my recent personal records'),'records');
  assert.equal(P.respond(u,ctx,'Tell me a joke').intent,'unsupported');
  assert.equal(P.id,'offline-rules-v1');
});

test('diet-aware affordable recipes respect allergy filters and protected targets',()=>{
  const u=user({diet:'Vegan'});
  u.nutrition={planner:{diet:'Vegan',exclusions:['tofu'],allergens:['soy']}};
  const choice=R.foodChoice(u,C.build(u,date));
  assert.ok(choice);
  const rows=require('../src/nutrition/recipes').recipeItems(choice.recipe);
  assert.ok(rows.every(item=>item.diet==='vegan'&&!item.allergens.includes('soy')));
  const blocked=user({weight:'45',goal:'Fat loss'});
  assert.deepEqual(P.respond(blocked,C.build(blocked,date),'Help with protein').cards,[]);
});

test('stable recommendations support snooze, expiry, rejection, review and feedback without mutating logs',()=>{
  const a=user(), b=user();
  const rec=R.recommend(a,C.build(a,date))[0];
  assert.ok(rec.id.endsWith(date));
  const snoozed=S.decide(a,rec,'Remind me later',date);
  assert.ok(!visible(snoozed,[rec],date).length);
  assert.ok(!visible(a,[rec],'2026-12-09').length);
  const rejected=S.decide(a,rec,'Rejected',date);
  assert.equal(rejected.coach.decisions[rec.id].status,'Rejected');
  const saved=S.saveExchange(rejected,'Review my progress',P.respond(a,C.build(a,date),'Review my progress'),date);
  assert.equal(saved.coach.version,1);
  assert.equal(saved.coach.conversation.length,1);
  assert.equal(S.clear(saved,'all').history,a.history);
  assert.equal(b.coach,undefined);
  assert.ok(P.review(a,C.build(a,date)).notes.some(text=>text.includes('No completed workouts')));
  assert.equal(new Set(R.recommend(a,C.build(a,date)).map(item=>item.id)).size,R.recommend(a,C.build(a,date)).length);
});

test('readiness prevents conflicting effort advice and protein feedback never changes targets',()=>{
  const u=user({level:'Intermediate'});
  u.history=[session('old','2026-12-02'),session('new','2026-12-07')];
  for(const day of ['2026-12-05','2026-12-06','2026-12-07',date]){
    u.days[day]={foods:[{name:'Entry',qty:1,kcal:350,protein:11,carbs:50,fat:10}],sleep:5,energy:1};
  }
  const ctx=C.build(u,date);
  const cards=R.recommend(u,ctx);
  assert.equal(ctx.caution,'light');
  assert.deepEqual(cards.filter(item=>item.category==='training').map(item=>item.key),['lighter']);
  assert.ok(cards.some(item=>item.key==='protein'));
  assert.equal(u.nutrition,undefined);
});

test('nutrition advice opens an eligible recipe through the existing Fuel route',()=>{
  const u=user({diet:'Vegetarian'});
  const reply=P.respond(u,C.build(u,date),'Suggest cheaper meals');
  const recipe=reply.cards.find(item=>item.action.recipeId);
  assert.equal(recipe.action.target,'Fuel');
  assert.equal(recipe.action.section,'Recipes');
  assert.ok(require('../src/nutrition/recipes').recipeIndex.has(recipe.action.recipeId));
});
