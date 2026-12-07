const assert=require('node:assert/strict');
const test=require('node:test');
const E=require('../src/engine');
const F=require('../src/nutrition/foods');
const T=require('../src/nutrition/targets');
const D=require('../src/nutrition/diary');
const P=require('../src/nutrition/planner');
const R=require('../src/nutrition/recipes');
const A=require('../src/nutrition/analytics');
const O=require('../src/nutrition/online');

const monday='2026-12-07';
const tuesday='2026-12-08';
const make=patch=>E.makeUser({...E.defaultProfile,...patch});

test('energy estimates use training and guard against unsuitable standard adult targets',()=>{
  const p=make({days:'3',goal:'Weight maintenance'}).profile;
  const standard=T.targets(p);
  assert.ok(standard.kcal>0);
  assert.ok(Math.abs(standard.kcal-(standard.protein*4+standard.carbs*4+standard.fat*9))<=2);
  assert.ok(standard.training>T.targets({...p,days:'0'}).training);
  assert.equal(T.targets({...p,goal:'Fat loss',weight:'60'}).adjustment,0);
  for(const unsuitable of [{age:'17'},{weight:'44'},{medical:true},{pregnant:true}]) {
    const result=T.targets({...p,...unsuitable},{kcal:2000,protein:125,carbs:240,fat:60});
    assert.equal(result.kcal,null);
    assert.ok(result.warning);
  }
  assert.equal(T.targets(p,null,{pregnant:true}).blocked,true);
  const manual={kcal:'2000',protein:'125',carbs:'240',fat:'60'};
  assert.equal(T.targets(p,manual).manual,true);
  assert.equal(T.targets(p,manual).kcal,2000);
  assert.ok(T.validateManual({...manual,kcal:'1100'}));
  assert.ok(T.validateManual({...manual,carbs:'1'}));
});

test('portions use declared mass, volume and household units without conflating raw and cooked',()=>{
  assert.equal(F.portion(F.index.get('f0'),'30','g'),.5);
  assert.equal(F.portion(F.index.get('f1'),'0.5','l'),2);
  assert.equal(F.portion(F.index.get('f1'),'2','cup'),2);
  assert.equal(F.portion(F.index.get('f4'),'1','item'),.5);
  assert.equal(F.portion(F.index.get('f0'),'30','ml'),null);
  assert.equal(F.portion(F.index.get('f0'),'0x10','g'),null);
  assert.equal(F.portion(F.index.get('quinoa-cooked'),'100','g'),1);
  assert.notEqual(F.index.get('quinoa-cooked').kcal,F.index.get('quinoa-dry').kcal);
  assert.notEqual(F.canonical('quinoa-cooked').id,F.canonical('quinoa-dry').id);
  assert.equal(F.canonical('f22').id,'f5');
});

test('totals retain real zeroes while counting unknown nutrients separately',()=>{
  const nutrients=F.totals([{qty:2,kcal:100,protein:0,fibre:null},{qty:1,kcal:null,protein:6,fibre:3}]);
  assert.equal(nutrients.kcal,200);
  assert.equal(nutrients.missing.kcal,1);
  assert.equal(nutrients.protein,6);
  assert.equal(nutrients.missing.protein,0);
  assert.equal(nutrients.fibre,3);
  assert.equal(nutrients.missing.fibre,1);
});

test('recipe library has valid instructions and quantities and scales by servings',()=>{
  assert.ok(R.recipes.length>=40);
  assert.equal(R.recipes.length,new Set(R.recipes.map(recipe=>recipe.id)).size);
  for(const recipe of R.recipes){
    assert.ok(recipe.steps.length>=2 && recipe.storage && recipe.equipment);
    assert.equal(R.recipeItems(recipe).length,recipe.items.length);
    assert.ok(R.recipeInfo(recipe).totals.kcal>0);
  }
  const recipe=R.recipeIndex.get('tofu-dal');
  assert.equal(F.totals(R.recipeItems(recipe,3)).protein,F.totals(R.recipeItems(recipe)).protein*3);
  const custom={...recipe,servings:2};
  assert.equal(F.totals(R.recipeItems(custom)).kcal,F.totals(R.recipeItems(recipe)).kcal/2);
  assert.ok(R.recipeInfo(recipe).allergens.includes('soy'));
});

test('weekly generator honours restrictive ingredient and equipment options and keeps locks',()=>{
  const user=make({ diet:'Vegan' });
  const options={...P.settings(user,T.targets(user.profile)),allergens:['soy'],exclusions:['peanut'],cuisines:['Nepali-inspired']};
  const result=P.generate(monday,options);
  assert.ok(result.plan,result.error);
  assert.equal(result.plan.days.length,7);
  assert.ok(result.plan.days.every(day=>day.meals.length===3));
  for(const item of result.plan.days.flatMap(day=>day.meals).flatMap(meal=>meal.items)){
    assert.equal(item.diet,'vegan');
    assert.ok(!item.allergens.includes('soy'));
    assert.ok(!item.name.toLowerCase().includes('peanut'));
  }
  const first=result.plan.days[0].meals[0];
  const locked=P.patchMeal(result.plan,monday,first.slot,meal=>({...meal,locked:true}));
  const regenerated=P.generate(monday,options,[],locked);
  assert.equal(regenerated.plan.days[0].meals[0],locked.days[0].meals[0]);
  assert.match(P.regenerate(locked,monday,first.slot,[],[]).error,/Unlock/);
  assert.match(P.generate(monday,{...options,exclusions:['oats','chickpeas','toast','bread','egg','tofu','milk','yoghurt','potato','banana','apple','berries','peanut']}).error,/No suitable/);
  assert.ok(P.validate({...options,budget:-1}));
  assert.ok(P.validate({...options,budget:''}));
  assert.ok(P.validate({...options,kcal:1200}));
  assert.equal(Object.keys(user.days).length,0,'generating a plan must not write food diary entries');
});

test('grocery consolidation, pantry deductions and purchase prices use consistent quantities',()=>{
  const plan={start:monday,currency:'AUD',servings:2,days:[{meals:[{items:[
    {...F.index.get('f5'),qty:1},{...F.index.get('f22'),qty:1},{...F.index.get('quinoa-cooked'),qty:1},{...F.index.get('quinoa-dry'),qty:1},
  ]}]}]};
  const overrides={f5:{pack:200,price:4}};
  const pantry=[{foodId:'f5',unit:'g',quantity:250},{foodId:'f5',unit:'ml',quantity:200},{foodId:'f5',unit:'g',quantity:150,expiry:'2000-01-01'}];
  const rows=P.grocery(plan,pantry,overrides);
  const chicken=rows.find(item=>item.id==='f5');
  assert.equal(chicken.needed,500);
  assert.equal(chicken.toBuy,250);
  assert.equal(chicken.packages,2);
  assert.equal(chicken.purchaseCost,8);
  assert.equal(chicken.consumedCost,10);
  assert.equal(rows.length,3);
  assert.equal(P.budget(rows).unpriced,2);
  const foreign=P.grocery({...plan,currency:'NZD'},[],{});
  assert.equal(P.budget(foreign).purchase,0);
  assert.equal(P.budget(foreign).unpriced,3);
});

test('diary edits and copying preserve nutrition snapshots and profile isolation',()=>{
  const user=make();
  const other=make();
  const supplied={...F.index.get('f0'),kcal:120};
  let next=D.addEntries(user,monday,[D.snapshot(supplied,1,'Breakfast')]);
  const id=next.days[monday].foods[0].entryId;
  supplied.kcal=800;
  assert.equal(next.days[monday].foods[0].kcal,120);
  next=D.editEntry(next,monday,id,{qty:2});
  assert.equal(F.totals(next.days[monday].foods).kcal,240);
  next=D.copyEntries(next,monday,tuesday,'Breakfast');
  assert.notEqual(next.days[tuesday].foods[0].entryId,id);
  next=D.editEntry(next,monday,id,null);
  assert.equal(next.days[monday].foods.length,0);
  assert.equal(next.days[tuesday].foods[0].kcal,120);
  assert.deepEqual(other.days,{});
  assert.deepEqual(user.days,{});
});

test('diary migration repairs identities without changing legacy IDs or historical values',()=>{
  const user=make();
  user.days[monday]={foods:[{id:'f12',qty:2,kcal:120},{id:'f12',qty:1,kcal:120,entryId:'x'},{id:'f12',qty:3,kcal:120,entryId:'x'}],water:750};
  const other=make();
  const store={version:1,users:[user,other],activeId:user.id};
  const restored=D.restoreDiaryData(store);
  const foods=restored.users[0].days[monday].foods;
  assert.equal(new Set(foods.map(item=>item.entryId)).size,3);
  assert.equal(foods[1].entryId,'x');
  assert.deepEqual(foods.map(({id,kcal,qty})=>[id,kcal,qty]),[['f12',120,2],['f12',120,1],['f12',120,3]]);
  assert.equal(restored.users[0].days[monday].water,750);
  assert.equal(restored.users[1],other);
  assert.equal(D.restoreDiaryData(restored),restored);
});

test('analytics avoids treating incomplete or missing diary entries as complete days',()=>{
  let user=make();
  user=D.addEntries(user,monday,[D.snapshot(F.index.get('f1'),1,'Breakfast')]);
  user=D.addEntries(user,tuesday,[D.snapshot({id:'custom',name:'Unlabelled'},1,'Lunch')]);
  user.history=[{date:monday}];
  const summary=A.trends(user,tuesday,7);
  assert.equal(summary.logged,2);
  assert.equal(summary.calories.count,1);
  assert.equal(summary.calories.value,F.index.get('f1').kcal);
  assert.equal(summary.training.count,1);
  assert.equal(summary.rest,null);
  assert.equal(summary.fibre,null);
});

const sample={code:'1234567890123',product_name:'Plain milk',brands:'Example',serving_size:'250 ml',
  nutriments:{'energy-kcal_100g':50,proteins_100g:3,sugars_100g:0,sodium_100g:.045},
  image_front_small_url:'https://images.openfoodfacts.org/images/products/example.jpg'};

test('Open Food Facts normalisation keeps unavailable values, units and attribution',()=>{
  const food=O.normalizeProduct(sample);
  assert.equal(food.sugar,0);
  assert.equal(food.fibre,null);
  assert.equal(food.sodium,45);
  assert.equal(food.source,'Open Food Facts');
  assert.equal(food.unit,'ml');
  assert.equal(F.portion(food,1,'label'),2.5);
  assert.equal(O.normalizeProduct({...sample,image_front_small_url:'https://other.invalid/a.jpg'}).picture,undefined);
});

test('Open Food Facts sends product-only requests, throttles and falls back on stale local cache',async()=>{
  let clock=1000;
  let failed=false;
  const calls=[];
  const lookup=O.createLookup({now:()=>clock,fetcher:async(url,options)=>{
    calls.push([url,options]);
    if(failed)throw new Error('offline');
    return {ok:true,json:async()=>url.includes('/product/')?{product:sample}:{hits:[sample,sample]}};
  }});
  const first=await lookup.barcode(sample.code,{});
  const cache=O.cacheProduct({},first.cacheEntry);
  assert.equal(first.items.length,1);
  assert.match(calls[0][0],/api\/v2\/product/);
  assert.match(calls[0][1].headers['User-Agent'],/^FormFit\//);
  assert.equal((await lookup.barcode(sample.code,cache)).cached,true);
  assert.equal((await lookup.barcode('12345678',{})).items.length,0);
  assert.equal(calls.length,1);
  const search=await lookup.search('Plain milk',{},true);
  assert.equal(search.items.length,1);
  assert.match(decodeURIComponent(calls[1][0]),/countries_tags:"en:australia"/);
  clock+=8*86400000;
  failed=true;
  const stale=await lookup.barcode(sample.code,cache);
  assert.equal(stale.cached,true);
  assert.equal(stale.items.length,1);
  assert.match(stale.error,/cached/);
});

test('Open Food Facts timeout returns an actionable manual entry fallback',async()=>{
  let signal;
  const lookup=O.createLookup({timeout:5,fetcher:(_url,options)=>{signal=options.signal;return new Promise(()=>{});}});
  const result=await lookup.barcode(sample.code,{});
  assert.ok(signal.aborted);
  assert.match(result.error,/timed out/);
  assert.match(result.error,/manually/);
});

test('local ingredient prices affect portions without reusing another currency',()=>{
  const item={...F.index.get('f22'),qty:1.5};
  const overrides={f5:{pack:500,price:8}};
  assert.deepEqual(P.mealCost([item],'AUD',overrides),{value:2.4,missing:0});
  assert.deepEqual(P.mealCost([item],'USD',{}),{value:0,missing:1});
  const list=P.grocery({start:monday,currency:'USD',servings:1,days:[]},[],{},[
    {id:'manual',name:'Cereal',category:'Pantry',unit:'g',needed:250,pack:500,price:3,currency:'AUD'},
  ]);
  assert.equal(list[0].purchaseCost,null);
});
