const test=require('node:test'),assert=require('node:assert/strict');const E=require('../src/engine.js');const D=require('../src/data.js');const p={...E.defaultProfile,name:'Test'};
test('catalog IDs and alternatives are valid',()=>{assert.equal(new Set(D.exercises.map(e=>e.id)).size,D.exercises.length);for(const x of D.exercises){assert.ok(E.exercise(x.alt));assert.ok(x.setup.length&&x.execution.length&&x.mistake);}});
test('profile targets and low BMI guard',()=>{assert.equal(E.validateProfile(p),null);assert.ok(E.targets(p).kcal>2000);assert.ok(E.targets({...p,weight:55,goal:'Fat loss'}).warning);assert.ok(E.validateProfile({...p,age:15}));});
test('plans for available equipment',()=>{for(const equipment of ['Gym','Home (bodyweight)','Home (bands)','Home (dumbbells)']){let r=E.plan({...p,equipment,days:'3'});assert.equal(r.length,3);for(const x of r.flatMap(r=>r.exercises))assert.ok(E.exercise(x.id));if(equipment==='Home (bodyweight)')assert.ok(r.flatMap(r=>r.exercises).every(x=>E.exercise(x.id).equipment==='Bodyweight'));}});
test('meal planner totals and vegan meals',()=>{let m=E.mealPlan({...p,diet:'Vegan'});assert.ok(E.sumFood(m.flatMap(x=>x.items)).kcal>1000);assert.ok(m.flatMap(x=>x.items).every(f=>! /chicken|egg|yoghurt|^milk|tuna/i.test(f.name)));assert.ok(E.grocery(p).length>5);});
test('workout only counts completed weighted sets',()=>{const s=E.startSession(E.plan(p)[0]);s.entries[0].sets[0].weight='10';s.entries[0].sets[0].done=true;assert.equal(E.volume(s),100);assert.equal(E.finishedSets(s).length,1);});
test('plate calculation',()=>{assert.deepEqual(E.plateCalc(60,20),{plates:['1 × 20 kg'],remainder:0});assert.equal(E.plateCalc(10,20),null);});
test('profile data isolation',()=>{let a=E.makeUser(p),b=E.makeUser(p);a.days.x={water:500};assert.equal(E.getDay(b,'x').water,0);assert.notEqual(a.id,b.id);});
test('routine sharing round-trip and invalid rejection',()=>{const r=E.plan(p)[0],imported=E.routineImport(E.routineExport(r));assert.equal(imported.name,r.name);assert.deepEqual(imported.exercises,r.exercises);assert.throws(()=>E.routineImport('{}'));assert.throws(()=>E.routineImport(JSON.stringify({format:'formfit-routine-v1',name:'bad',exercises:[{id:'bad',sets:1,reps:10,rest:90}]})));});
test('beginners do not get five full-body days',()=>assert.equal(E.plan({...p,days:'5'}).length,3));

test('finishing a workout twice cannot append an invalid history entry', () => {
  const user = E.makeUser(p);
  user.active = E.startSession(user.plan[0]);
  const id = user.active.id;
  assert.equal(E.finishSession(user, id, 100), user);
  user.active.entries[0].sets[0].done = true;
  const saved = E.finishSession(user, id, 100);
  assert.equal(saved.active, null);
  assert.equal(saved.history.length, 1);
  assert.equal(saved.history[0].ended, 100);
  assert.equal(E.finishSession(saved, id, 101), saved);
  const restarted = {...saved, active:E.startSession(user.plan[0])};
  assert.equal(E.finishSession(restarted, id, 102), restarted);
});

test('routine import reports validation errors for null payloads and entries', () => {
  assert.throws(() => E.routineImport('null'), /Invalid routine format/);
  const routine = {format:'formfit-routine-v1', name:'Example', exercises:[null]};
  assert.throws(() => E.routineImport(JSON.stringify(routine)), /invalid exercises/);
});
