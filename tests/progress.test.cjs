const assert=require('node:assert/strict');
const test=require('node:test');
const E=require('../src/engine');
const D=require('../src/nutrition/diary');
const M=require('../src/progress/measurements');
const W=require('../src/progress/training');
const R=require('../src/progress/recovery');
const P=require('../src/progress/reports');
const F=require('../src/progress/photos');
const S=require('../src/progress/storage');
const V=require('../src/workouts/model');

const monday='2026-12-07',tuesday='2026-12-08',wednesday='2026-12-09';
const user=()=>E.makeUser({ ...E.defaultProfile, name:'Test' });
const set=(id,weight,reps,extra={})=>({id,weight:String(weight),reps:String(reps),done:true,type:'Working',...extra});
const session=(id,date,entries,extra={})=>({id,date,name:'Test routine',routineId:'day0',durationMs:120000,
  entries:entries.map(([id,sets])=>({id,sets})),...extra});

test('measurement validation and metric/imperial conversions preserve canonical values',()=>{
  const parsed=M.normalizeDraft({date:monday,time:'07:05',values:{weight:'160',neck:'14',bodyFat:'23,5',leftArm:'12'}},'imperial',monday);
  assert.equal(parsed.value.weight,72.575);
  assert.equal(parsed.value.neck,35.56);
  assert.equal(parsed.value.bodyFat,23.5);
  assert.equal(parsed.value.leftArm,30.48);
  assert.equal(M.format('weight',parsed.value.weight,'imperial'),'160 lb');
  assert.ok(M.normalizeDraft({date:'2026-02-30',values:{weight:'70'}},'metric',monday).error);
  assert.ok(M.normalizeDraft({date:monday,time:'25:00',values:{weight:'70'}},'metric',monday).error);
  assert.ok(M.normalizeDraft({date:monday,values:{weight:'1e3'}},'metric',monday).error);
  assert.ok(M.normalizeDraft({date:monday,values:{neck:'4'}},'metric',monday).error);
  assert.ok(M.normalizeDraft({date:tuesday,values:{weight:'70'}},'metric',monday).error);
});

test('legacy sides stay separate and measurements edit or delete only the selected profile record',()=>{
  const a={...user(),measurements:[{id:'old',date:monday,weight:71,arms:32,notes:'Original'}]};
  const b={...user(),measurements:[{id:'old',date:monday,weight:85}]};
  const next=M.saveMeasurement(a,'old',{date:tuesday,time:'08:00',weight:70,leftArm:31});
  assert.equal(next.measurements[0].arms,32);
  assert.equal(next.measurements[0].leftArm,31);
  assert.equal(a.measurements[0].weight,71);
  assert.equal(b.measurements[0].weight,85);
  assert.deepEqual(M.deleteMeasurement(next,'old').measurements,[]);
  assert.equal(M.saveMeasurement(next,'absent',{date:monday,weight:55}),next);
});

test('weight smoothing uses available readings and range statistics require observations',()=>{
  const notes=[{id:'a',date:monday,time:'07:00',weight:79},{id:'b',date:monday,time:'10:00',weight:80},
    {id:'nc',date:tuesday,weight:null},{id:'c',date:wednesday,weight:82},{id:'d',date:'2026-12-25',weight:90}];
  const points=M.series(notes,'weight');
  assert.deepEqual(points.map(point=>point.value),[80,82,90]);
  assert.deepEqual(M.movingAverage(points).map(({date,value,count})=>({date,value,count})),[{date:wednesday,value:81,count:2}]);
  assert.deepEqual(M.between(points,{start:tuesday,end:wednesday}).map(point=>point.date),[wednesday]);
  assert.equal(M.selectedChange(points,monday,wednesday),2);
  assert.equal(M.periodChange(points,wednesday,7),null);
  assert.deepEqual(M.previousWindow({start:monday,end:wednesday}),{start:'2026-12-04',end:'2026-12-06'});
});

test('chart sampling keeps endpoints, extremes and chronological order on large series',()=>{
  const rows=Array.from({length:365},(_,i)=>({date:D.dateShift(monday,i),value:i===116?-25:i===201?15:3}));
  const sampled=M.sample(rows,60);
  assert.ok(sampled.length<=60);
  assert.equal(sampled[0],rows[0]);
  assert.equal(sampled.at(-1),rows.at(-1));
  assert.ok(sampled.includes(rows[116])&&sampled.includes(rows[201]));
  assert.equal(M.sample([rows[0]])[0],rows[0]);
  assert.deepEqual(M.sample([]),[]);
});

test('estimated 1RM is limited to relevant loads, repetitions and recorded effort',()=>{
  assert.equal(W.estimatedMax(E.exercise('bench'),set('a',60,5,{rir:'1'})),70);
  for(const attempt of [
    {id:'bench',weight:60,reps:11,rir:'1'}, {id:'bench',weight:60,reps:5,rir:'3'},
    {id:'bench',weight:60,reps:5}, {id:'pullup',weight:20,reps:5,rir:'0'},
    {id:'pushup',weight:60,reps:5,rir:'0'}, {id:'db-farmer-carry',weight:20,reps:5,rir:'0'},
  ])assert.equal(W.estimatedMax(E.exercise(attempt.id),attempt),null);
});

test('strength, assistance, holds and cardio use compatible units and distinct records',()=>{
  const index=W.indexHistory([
    session('a',monday,[['bench',[set('b1',40,6),set('warm',20,10,{type:'Warm-up'})]],['pullup',[set('p1',20,6)]],
      ['walk',[set('w1','','15',{distance:'1.2'})]],['fullplank',[set('f1','','25'),set('f2','','20')]]]),
    session('b',tuesday,[['bench',[set('b2',45,6)]],['pullup',[set('p2',15,6)]],['walk',[set('w2','','20',{distance:'1.6'})]]]),
  ]);
  assert.equal(W.performances(index,'bench')[0].stats.volume,240);
  assert.equal(W.performances(index,'pullup')[1].stats.assistance,15);
  assert.equal(W.performances(index,'pullup')[1].stats.volume,undefined);
  assert.equal(W.performances(index,'walk')[0].stats.duration,900);
  assert.equal(W.performances(index,'walk')[0].stats.distance,1.2);
  assert.equal(W.performances(index,'fullplank')[0].stats.hold,25);
  const records=W.records(index);
  assert.ok(records.some(value=>value.exercise==='bench'&&value.label==='Load 6–10 reps'&&value.value===45));
  assert.ok(records.some(value=>value.key==='assistance'&&value.value===15));
  assert.ok(records.some(value=>value.key==='distance'&&value.value===1.6));
  assert.ok(!records.some(value=>value.date===monday));
});

test('training totals deduplicate sessions and ignore warm-ups in working volume',()=>{
  const a=session('s',monday,[['bench',[set('same',40,6),set('same',40,6),set('warm',20,10,{type:'Warm-up'})]]],{started:123});
  const copy={...a,id:'repaired-legacy-id'};
  const b=session('t',tuesday,[['walk',[set('walk','','10')]]]);
  const index=W.indexHistory([a,a,copy,b]);
  const values=W.summary(index.sessions);
  assert.equal(values.workouts,2);
  assert.equal(values.working,2);
  assert.equal(values.warmup,1);
  assert.equal(values.volume,240);
  assert.equal(values.dayCount,2);
  assert.equal(values.duration,240000);
  assert.equal(values.effort,null);
});

test('muscle contributions split primary and secondary credit and respect ranges',()=>{
  const exercise=E.exercise('bench');
  const paths=W.contributions(exercise);
  assert.equal(paths.filter(item=>item.role==='primary').reduce((sum,item)=>sum+item.weight,0),1);
  assert.equal(paths.filter(item=>item.role==='secondary').reduce((sum,item)=>sum+item.weight,0),0.5);
  const index=W.indexHistory([
    session('earlier',monday,[['bench',[set('past',40,5)]]]),
    session('later',tuesday,[['bench',[set('good',50,6),set('w',30,12,{type:'Warm-up'})]],['walk',[set('walk','','15')]]]),
  ]);
  const regions=W.muscleMap(index.sessions,{start:tuesday,end:tuesday});
  assert.equal(regions.chest.sets,1);
  assert.equal(regions.chest.volume,300);
  assert.equal(regions.triceps.sets,0.25);
  assert.equal(regions.triceps.exercises.get('bench').role,'secondary');
  assert.equal(regions.quads.sets,0);
  assert.equal(regions.chest.days.size,1);
  assert.equal(W.muscleMap(index.sessions,{start:wednesday,end:wednesday}).chest.last,tuesday);
});

test('historical corrections recalculate records and never rewrite invalid set inputs',()=>{
  const a=user();
  a.history=[session('a',monday,[['bench',[set('a1',40,6)]]]),session('b',tuesday,[['bench',[set('b1',45,6)]]])];
  const before=W.records(W.indexHistory(a.history));
  assert.ok(before.some(item=>item.key==='load'));
  const next=W.editHistoricalSet(a,'b',0,'b1',{weight:'35'});
  assert.equal(W.records(W.indexHistory(next.history)).length,0);
  assert.equal(a.history[1].entries[0].sets[0].weight,'45');
  const invalid=W.editHistoricalSet(a,'b',0,'b1',{weight:'bad'});
  assert.equal(invalid.history[1],a.history[1]);
  assert.equal(W.indexHistory(W.editHistoricalSet(a,'b',0,'b1',{done:false}).history).sessions.length,1);
});

test('recovery is based on check-ins and pain blocks increases even with favourable history',()=>{
  const a=user();
  const values=R.validated({sleep:'0',quality:'2',energy:'2',soreness:{chest:'3'},pain:true,water:'500'});
  assert.equal(values.value.sleep,0);
  assert.equal(R.validated({quality:'5.5'}).error,'Check quality.');
  const next=R.saveRecovery(a,monday,values.value);
  const data=R.recoveryDay(next.days[monday]);
  assert.equal(data.soreness.chest,3);
  assert.equal(data.sleep,0);
  assert.equal(next.days[monday].water,500);
  assert.equal(R.recoverySeries(next,{start:monday,end:tuesday},'sleep')[0].value,0);
  assert.equal(R.readiness(next,monday,[]).state,'Stop the painful activity');
  assert.equal(V.progression(next,{id:'bench'},new Date(monday+'T12:00:00').getTime()).action,'stop');
  assert.equal(R.readiness(a,monday,[]).state,'More check-in data needed');
});

test('calendar only displays actual categories and compares distinct training dates',()=>{
  const a=user();
  a.measurements=[{id:'m',date:tuesday,weight:70}];
  a.photos=[{id:'p',date:tuesday,uri:'file:///private/img.jpg'}];
  a.history=[session('s1',monday,[['bench',[set('one',45,6)]]]),session('s2',monday,[['walk',[set('walk','','15')]]])];
  a.days={ [monday]:{foods:[{qty:1,kcal:100}],activity:{note:'Private note'}}, [tuesday]:{foods:[],activity:{rest:true}} };
  a.workoutSchedule={date:wednesday,routineId:'day0'};
  const index=W.indexHistory(a.history);
  const days=P.calendar(a,index);
  assert.deepEqual([...days[monday].types].sort(),['cardio','notes','nutrition','strength']);
  assert.deepEqual([...days[tuesday].types].sort(),['measurement','photo','rest']);
  assert.deepEqual([...days[wednesday].types],['planned']);
  assert.equal(W.summary(index.sessions).dayCount,1);
});

test('reports distinguish complete nutrients, respect archived workout deletions and protect exports',()=>{
  const a=user();
  a.history=[session('a',monday,[['bench',[set('a1',45,5)]]],{note:'private session note'})];
  a.workoutPlans=[{date:monday,routineId:'day0',completedDate:monday,completedSessionId:'a'}];
  a.days={ [monday]:{foods:[{qty:1,kcal:100,protein:20}],water:0}, [tuesday]:{foods:[{qty:1,kcal:null,protein:null}],water:0} };
  a.measurements=[{id:'m',date:monday,weight:72,notes:'private measurement note'},{id:'m2',date:tuesday,weight:71}];
  a.photos=[{id:'p',date:monday,uri:'file:///private/photo.jpg'}];
  const range={start:monday,end:tuesday};
  const idx=W.indexHistory(a.history);
  const report=P.rangeReport(a,idx,[],range);
  assert.equal(report.training.workouts,1);
  assert.equal(report.planned,1);
  assert.equal(report.completedPlans,1);
  assert.equal(report.nutrition.logged,2);
  assert.equal(report.nutrition.protein.count,1);
  assert.equal(report.nutrition.protein.value,20);
  assert.equal(P.rangeReport(a,W.indexHistory([]),[],range).completedPlans,0);
  assert.doesNotMatch(P.reportText(report),/Body weight/);
  assert.match(P.reportText(report,{measurements:true}),/Body weight change/);
  const exported=P.exportsFor(a,report,true);
  assert.match(exported,/"measurements"/);
  assert.doesNotMatch(exported,/private|photo\.jpg/);
  assert.doesNotMatch(P.exportsFor(a,report,false),/"measurements"/);
});

test('photo metadata migration preserves legacy paths and edits remain profile-scoped',()=>{
  const a=user(), b=user();
  const uri='file:///data/app/formfit-photos/legacy.jpg';
  a.photos=[{id:'old',uri,date:monday},{id:'old',uri:'file:///other.jpg',date:tuesday}];
  b.photos=[{id:'old',uri:'file:///separate.jpg',date:monday}];
  const store={version:1,activeId:a.id,users:[a,b]};
  const restored=S.restoreProgress(store);
  assert.equal(restored.users[0].photos[0].uri,uri);
  assert.equal(new Set(restored.users[0].photos.map(photo=>photo.id)).size,2);
  assert.equal(restored.users[1],b);
  assert.equal(S.restoreProgress(restored),restored);
  assert.ok(F.photoMetadata({date:wednesday,pose:'Front'},monday).error);
  const edited=F.savePhoto(restored.users[0],'old',F.photoMetadata({date:tuesday,pose:'Side',notes:' note '},tuesday).value);
  assert.equal(F.visiblePhotos(edited.photos).find(photo=>photo.id==='old').uri,uri);
  assert.equal(F.removePhoto(edited,'old','file:///unrelated.jpg').photos.length,2);
  assert.equal(F.removePhoto(edited,'old',uri).photos.length,1);
  assert.equal(b.photos[0].pose,undefined);
});
