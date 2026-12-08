const E=require('../engine');
const D=require('../nutrition/diary');
const C=require('./context');
const R=require('./rules');
const S=require('../adventure/skills');

const prompts=[
  ['training','What should I train today?'],['progress','Review my progress'],['plateau','Why am I not getting stronger?'],
  ['push','Help me do my first push-up'],['short','I only have 20 minutes'],['busy','The gym is too busy'],
  ['missed','I missed yesterday’s workout'],['protein','Help me reach my protein target'],
  ['cheap','Suggest cheaper meals'],['sleep','Review my sleep and recovery'],
  ['next','What should I improve next week?'],['explain','Explain this exercise'],['records','Show my recent personal records'],
];
function classify(text){
  const rules=[['busy',/busy|occupied|crowded/],['short',/\bminutes?\b|shorter|adjust today/],['missed',/missed|come ?back|return to train|holiday|illness|travel/],
    ['push',/push[ -]?up/],['plateau',/plateau|not getting stronger|stuck/],['cheap',/cheap|budget|pantry|grocer|meal prep/],
    ['protein',/protein/],['sleep',/sleep|recovery|sore|fatigue|readiness/],['records',/personal record|\bprs?\b/],
    ['next',/next week|next month|weekly review/],['progress',/progress/],['explain',/explain|technique|how (do|to)/],
    ['training',/train|workout|exercise today/]];
  return rules.find(([,regex])=>regex.test(text.toLowerCase()))?.[0]||'unsupported';
}
function overview(user,ctx){
  const list=R.recommend(user,ctx);
  const blocked=ctx.caution==='urgent';
  return {
    label:'Offline rule-based coach',
    focus:blocked?null:ctx.focus,
    plan:blocked?null:ctx.day.activity?.rest?'Marked rest day':ctx.plan.active?.name||
      (ctx.plan.schedule?.date===ctx.date?ctx.plan.routine?.name:ctx.plan.missed?'A saved slot was missed':'No workout scheduled for this date'),
    readiness:blocked?null:ctx.readiness.state,
    pending:!blocked&&ctx.quests.length?ctx.quests.length+' active Adventure quests':null,
    cards:visible(user,list,ctx.date).slice(0,2),
  };
}
function visible(user,list,date) {
  const dismissed=user.coach?.decisions||{};
  const frequency=C.prefs(user).frequency;
  const bias=key=>Object.values(dismissed).filter(item=>item.key===key&&item.feedback==='Not helpful').length;
  return list.filter(rec=>{
    if(rec.category==='safety')return true;
    const state=dismissed[rec.id];
    const snoozed=Object.values(dismissed).some(choice=>choice.key===rec.key&&choice.until>date);
    return rec.expires>=date&&!snoozed&&!(frequency==='On demand')&&
      !(frequency==='Weekly'&&new Date(date+'T12:00:00').getDay()!==1)&&
      !['Dismissed','Accepted','Already completed','Not relevant','Rejected'].includes(state?.status);
  }).sort((a,b)=>Number(b.category==='safety')-Number(a.category==='safety')||
    (b.priority-Math.min(20,bias(b.key)*5))-(a.priority-Math.min(20,bias(a.key)*5)));
}
function review(user,ctx){
  const report=ctx.report, body=report.measurements.find(item=>item.id==='waist');
  const observation=report.training.workouts?
    report.training.workouts+' saved workouts across '+report.training.dayCount+' days. '+report.records.length+' comparable record improvements.':
    'No completed workouts were logged in this period.';
  const notes=[observation,
    report.nutrition.logged+'/'+report.length+' days have food entries.',
    report.nutrition.protein?.count>=4?'Recorded protein averaged '+Math.round(report.nutrition.protein.value)+' g across '+report.nutrition.protein.count+' fully reported days.':'Too few fully reported protein days for a reliable comparison.',
    report.sleepCount>=3?'Average recorded sleep was '+report.sleep.toFixed(1)+' hours across '+report.sleepCount+' days.':'Too few recorded sleep check-ins for an average.',
    body&&ctx.profile.goal==='Recomposition'?'Waist changed by '+Math.round(body.change*10)/10+' cm across '+body.count+' readings.':null,
    ctx.skill?'Optional next skill: '+ctx.skill.name:null].filter(Boolean);
  if(report.previous?.dayCount&&report.training.dayCount>report.previous.dayCount)notes.push('More distinct training days were logged than in the previous equal-length period.');
  const cards=R.recommend(user,ctx).slice(0,2);
  if(ctx.preferences.training&&ctx.caution==='light'&&ctx.profile.days>2&&report.sleepCount>=3&&report.sleep<6){
    cards.push(R.item(ctx,'weekly-load','review',60,'Review next week’s training frequency',
      'Short sleep was recorded repeatedly. If your schedule feels hard to sustain, review one fewer planned session.',
      [report.sleepCount+' sleep check-ins'],{kind:'program',days:Number(ctx.profile.days)-1},'Recorded'));
  }
  return {title:'Coaching review',notes,cards};
}
function respond(user,ctx,text,intent=classify(text)){
  const flag=C.symptoms(text);
  const current=flag&&ctx.caution!=='urgent'?{...ctx,caution:flag}:ctx;
  if(['urgent','pain'].includes(current.caution))return {intent:'safety',cards:[R.safety(current)],text:'Safety comes first.'};
  const action=(title,detail,next,category='training')=>R.item(ctx,'chat-'+intent,category,65,title,detail,[],next,'On request');
  const output=(text,cards=[])=>({intent,text,cards});
  const list=R.recommend(user,ctx);
  const routineId=ctx.plan.routine?.id;
  if(intent==='training')return output(ctx.day.activity?.rest?'Today is marked as rest.':overview(user,ctx).plan,list.filter(item=>['training','recovery'].includes(item.category)).slice(0,2));
  if(intent==='progress'||intent==='next')return output(review(user,ctx).notes.join('\n'),[action('Open progress reports','Compare recorded periods.',R.route('Progress','Reports'),'review')]);
  if(intent==='plateau'){
    const match=[...ctx.index.byExercise.keys()].map(id=>C.plateau(ctx.index,id,ctx.date)).find(Boolean);
    return output(match?E.exercise(match.id).name+' has four comparable sessions over at least three weeks at '+match.load+' kg × '+match.reps+
      '. Review effort and technique before adding work.':'There are too few comparable sessions to identify a stable pattern.',[
      action('Review strength history','Compare sessions for the same exercise and equipment.',R.route('Progress','Strength'),'trend')]);
  }
  if(intent==='push')return output('Choose a wall, stable incline or another variation you can control. Practise at a comfortable effort.',[
    action('Wall push-up guide','Use the variation that suits your current ability.',{kind:'guide',id:'wallpush'},'skills')]);
  if(intent==='short'||intent==='busy'){
    const minutes=Math.max(5,Math.min(120,Number(text.match(/\b(\d+)\s*min/i)?.[1])||20));
    return output('Review the proposed session before applying it.',[action('Preview workout adjustment','Completed sets stay with the original exercise.',
      {kind:'session',mode:intent==='busy'?'busy':'short',minutes,routineId})]);
  }
  if(intent==='missed')return output('Continue at a manageable pace without doubling up.',[ctx.plan.missed?
    action('Reschedule the saved slot','Choose a suitable date.',{kind:'schedule'}):
    action('Preview an easier return','Reduce remaining work or choose a familiar routine.',{kind:'session',mode:'recovery',routineId})]);
  if(intent==='protein'||intent==='cheap'){
    if(ctx.target.blocked)return output('Your profile requires individual nutrition guidance. Automatic intake advice is paused.',[]);
    const primary=list.find(item=>item.key===(intent==='cheap'?'budget':'protein'));
    const meal=R.foodChoice(user,ctx);
    const text=meal?meal.recipe.name+' fits the saved planner filters, with '+Math.round(meal.protein)+' g estimated protein per serving. '+
      (meal.cost.missing?'Some ingredient prices are unavailable.':ctx.settings.currency+' '+meal.cost.value.toFixed(2)+' estimated per serving.'):'No suitable recipe matches these filters.';
    return output((intent==='protein'&&(ctx.report.nutrition.protein?.count||0)<4?'More complete logs would help compare intake with your target. ':'')+text,
      [primary,meal&&action('Open this recipe',meal.recipe.name,{kind:'route',target:'Fuel',section:'Recipes',recipeId:meal.recipe.id},'nutrition')].filter(Boolean));
  }
  if(intent==='sleep')return output(ctx.readiness.reasons.join(' '),[action('Open recovery check-in','Review or record how you feel.',R.route('Progress','Recovery'),'recovery')]);
  if(intent==='records')return output(ctx.records.length?ctx.records.slice(0,4).map(item=>
    (E.exercise(item.exercise)?.name||item.exercise)+' · '+item.label+' · '+item.value+' '+item.unit).join('\n'):'No comparable personal record improvements are saved yet.',
    [action('Open strength analytics','Review your recorded exercises.',R.route('Progress','Strength'),'review')]);
  if(intent==='explain'){
    const match=require('../exercises/catalog').exercises.filter(item=>text.toLowerCase().includes(item.name.toLowerCase())).sort((a,b)=>b.name.length-a.name.length)[0];
    return output(match?match.setup.join(' '):'Name an exercise, or choose it from the movement library.',[
      action(match?.name||'Exercise library','Open the existing movement guide.',match?{kind:'guide',id:match.id}:{kind:'route',target:'Library'},'skills')]);
  }
  return output('I can answer supported questions about local training, recovery, progress and nutrition. Try a suggested question.');
}
const offlineProvider={id:'offline-rules-v1',brief:overview,review,respond};
module.exports={offlineProvider,classify,prompts,visible};
