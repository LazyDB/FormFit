const E = require('../engine');
const W = require('../workouts/model');
const S = require('../adventure/skills');
const F = require('../nutrition/foods');
const R = require('../nutrition/recipes');
const G = require('../nutrition/planner');
const route = (target,section) => ({kind:'route',target,section});

function item(ctx,key,category,priority,title,explanation,evidence,action,confidence='Recorded') {
  return {id:key+'/'+ctx.date,key,category,priority,title,explanation,evidence,action,confidence,
    start:ctx.date,end:ctx.date,created:ctx.date,expires:ctx.date,
    safety:category==='safety'?explanation:category==='training'?'Stop any movement that causes pain.':null};
}
function safety(ctx) {
  if(ctx.caution==='urgent')return item(ctx,'urgent','safety',100,'Get urgent help',
    'Stop exercising. If you are in Australia, call Triple Zero (000) for an ambulance. Elsewhere call your local emergency services.',
    ['Concerning symptoms were entered today.'],null,'Urgent symptom flag');
  if(ctx.caution==='pain')return item(ctx,'pain','safety',95,'Stop the painful activity',
    'Avoid increasing effort or repeating the painful movement. Seek qualified advice if pain persists or concerns you.',
    ['A pain flag was recorded.'],route('Progress','Recovery'),'Self-reported');
  return null;
}
function foodChoice(user,ctx) {
  const stock=G.usablePantry(user.nutrition?.pantry||[],ctx.date);
  const prices=user.nutrition?.prices?.[ctx.settings.currency];
  return R.recipes.filter(recipe=>G.fits(recipe,ctx.settings,'Lunch')).map(recipe=>{
    const items=R.recipeItems(recipe);
    const cost=G.mealCost(items,ctx.settings.currency,prices);
    const available=items.filter(item=>stock.filter(value=>value.foodId===item.groceryId&&value.unit===item.unit)
      .reduce((sum,value)=>sum+Number(value.quantity),0)>=item.amount*item.qty).length;
    return {recipe,cost,available,protein:F.totals(items).protein};
  }).sort((a,b)=>Number(a.cost.missing>0)-Number(b.cost.missing>0)||b.available-a.available||
    a.cost.value-b.cost.value||b.protein-a.protein)[0];
}
function training(user,ctx) {
  const {plan,date}=ctx;
  if(ctx.day.activity?.rest)return item(ctx,'rest','training',73,'Keep your planned rest day','Resume when ready.',
    ['You marked this date as rest.'],route('Progress','Recovery'));
  if(ctx.caution==='light')return item(ctx,'lighter','training',79,'Consider an easier session',
    'Use a comfortable pace, reduce remaining targets or rest. This is based on your check-in.',ctx.readiness.reasons,
    {kind:'session',mode:'recovery',routineId:plan.routine?.id});
  if(plan.missed)return item(ctx,'missed','training',72,'Reschedule the saved workout','Move the existing slot without doubling up.',
    [plan.schedule.date,plan.routine?.name||'Saved routine'],{kind:'schedule'});
  if(ctx.gap>=14||user.coach?.break?.reason)return item(ctx,'comeback','training',68,'Ease back into your routine',
    'Start with familiar movement and less work than usual. A gap may mean you trained elsewhere.',
    [ctx.last?'Last logged session: '+ctx.last.date:'No comparable recent sessions',user.coach?.break?.reason].filter(Boolean),
    {kind:'session',mode:'recovery',routineId:plan.routine?.id},'Limited');
  if(!ctx.last||ctx.profile.level==='Absolute beginner')return item(ctx,'beginner','training',63,'Start with a comfortable variation',
    'Practise a controlled movement and leave reps in reserve. Use a wall or stable incline if floor push-ups feel too hard.',
    [ctx.last?'Absolute beginner profile':'No saved workout history'],{kind:'guide',id:'wallpush'},'Starting point');
  const entries=plan.active?.entries||plan.routine?.exercises||[];
  const guidance=entries.filter(entry=>E.exercise(entry.id)?.category==='Strength')
    .map(entry=>({entry,result:W.progression({...user,history:ctx.index.sessions},{...entry,target:entry.target??entry.reps},Date.parse(date+'T12:00:00'))}));
  const row=guidance.find(value=>value.result.action==='reduce')||guidance.find(value=>value.result.action==='increase'&&
    ctx.readiness.state==='Review your planned effort')||guidance.find(value=>value.result.action==='hold');
  if(row){
    const prior=E.prior({...user,history:ctx.index.sessions},row.entry.id);
    return item(ctx,'progression','training',65,E.exercise(row.entry.id).name+' · '+({reduce:'ease back',increase:'review a small increase',hold:'keep effort steady'})[row.result.action],
      row.result.message,[...prior.slice(-3).map(set=>set.reps+' reps'+(set.weight?' at '+set.weight+' kg':'')),ctx.readiness.state],
      route('Train'),prior.length?'Comparable sets':'Starting point');
  }
  return item(ctx,'session','training',54,'Review training options','Use your saved routine if today is a training day.',
    [plan.schedule?.date===date?plan.routine?.name:'No workout is scheduled today.'].filter(Boolean),route('Train'));
}
function recommend(user,ctx) {
  const urgent=safety(ctx);
  if(ctx.caution==='urgent')return [urgent];
  const options=urgent?[urgent]:[];
  const p=ctx.preferences;
  if(p.recovery&&ctx.readiness.state==='More check-in data needed')options.push(item(ctx,'checkin','recovery',55,'Add a recovery check-in',
    'Sleep and energy records give your next briefing more context.',ctx.readiness.reasons,route('Progress','Recovery'),'Limited'));
  if(p.recovery&&ctx.caution==='light')options.push(item(ctx,'recovery','recovery',62,'Review recovery before training',
    'Use your check-in to decide whether to rest or keep effort comfortable.',ctx.readiness.reasons,route('Progress','Recovery')));
  if(p.training&&ctx.caution!=='pain')options.push(training(user,ctx));
  if(p.nutrition&&!ctx.target.blocked){
    const protein=ctx.report.nutrition.protein;
    if(protein?.count>=4&&protein.value<ctx.target.protein*.85){
      const meal=foodChoice(user,ctx);
      options.push(item(ctx,'protein','nutrition',59,'Review recorded protein',
        'The logged average is below your estimate. Check for unlogged meals before changing intake.',
        [Math.round(protein.value)+' g average over '+protein.count+' fully reported days',ctx.target.protein+' g current target',
          meal&&'Suitable recipe: '+meal.recipe.name].filter(Boolean),route('Fuel')));
    }else if(ctx.report.nutrition.logged<3)options.push(item(ctx,'food-coverage','nutrition',43,'Build a clearer food log',
      'Record representative meals before comparing your intake with a target.',[ctx.report.nutrition.logged+' days have food entries'],route('Fuel'),'Limited'));
    if(ctx.budget&&ctx.budget.purchase>ctx.mealPlan.budget)options.push(item(ctx,'budget','nutrition',57,'Review the grocery estimate',
      'Known package costs already exceed the budget. Check pantry stock and package amounts.',
      [ctx.mealPlan.currency+' '+ctx.budget.purchase.toFixed(2)+' known package costs',ctx.budget.unpriced+' unpriced rows'],route('Fuel','Groceries')));
    if(ctx.recovery.water>0&&ctx.recovery.water<1000)options.push(item(ctx,'water','nutrition',29,'Review your hydration log',
      'Review what you recorded and use a goal appropriate for you.',[ctx.recovery.water+' ml recorded'],route('Fuel')));
  }
  if(p.skills&&ctx.skill&&!ctx.caution&&!ctx.day.activity?.rest&&!user.coach?.break)
    options.push(item(ctx,'skill','skills',47,'Practise a manageable skill',ctx.skill.instructions,
      [ctx.skill.name,ctx.skillProgress[ctx.skill.id].progress+'/'+ctx.skill.target+' recorded progress'],
      user.adventure?.settings.enabled?{kind:'skill',id:ctx.skill.id}:{kind:'guide',id:S.allowedExercise(user.profile,ctx.skill)}));
  const seen=new Set();
  return options.filter(rec=>!seen.has(rec.id)&&seen.add(rec.id)).sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));
}
module.exports={recommend,item,route,foodChoice,safety,training};
