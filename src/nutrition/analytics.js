const E=require('../engine');
const F=require('./foods');
const D=require('./diary');
const P=require('./planner');

function trends(user,date,count) {
  const training=new Set(user.history.map(session=>session.date));
  const days=Array.from({length:count},(_,index)=>{
    const key=D.dateShift(date,index-count+1);
    const data=E.getDay(user,key);
    return { date:key, totals:F.totals(data.foods), logged:data.foods.length, water:Number(data.water)||0, training:training.has(key) };
  });
  const mean=(items,key)=>{
    const valid=items.filter(item=>item.logged&&!item.totals.missing[key]);
    return valid.length?{value:valid.reduce((sum,item)=>sum+item.totals[key],0)/valid.length,count:valid.length}:null;
  };
  const completeMacros=days.filter(item=>item.logged&&['protein','carbs','fat'].every(key=>!item.totals.missing[key]));
  const energy=Object.fromEntries(['protein','carbs','fat'].map(key=>[key,completeMacros.reduce((sum,item)=>sum+item.totals[key],0)*(key==='fat'?9:4)]));
  const macroTotal=Object.values(energy).reduce((sum,value)=>sum+value,0);
  const distribution=macroTotal?Object.fromEntries(Object.entries(energy).map(([key,value])=>[key,Math.round(value/macroTotal*100)])):null;
  return {days,distribution,logged:days.filter(item=>item.logged).length,
    protein:mean(days,'protein'),fibre:mean(days,'fibre'),calories:mean(days,'kcal'),
    training:mean(days.filter(item=>item.training),'kcal'),rest:mean(days.filter(item=>!item.training),'kcal'),
    macros:['protein','carbs','fat'].map(key=>({key,mean:mean(days,key)}))};
}

function coach(user,date,target) {
  const week=trends(user,date,7);
  const n=D.nutrition(user);
  const plan=n.plans?.[P.weekKey(date)];
  const advice=[];
  if(!week.logged) return ['Log a few meals to start a weekly review. Athlune uses your actual diary entries.'];
  advice.push(`You logged food on ${week.logged} of the last 7 days. Review how consistently you recorded food before interpreting the averages.`);
  if(!target.blocked&&week.protein?.count>=3&&week.protein.value<target.protein*.85) {
    advice.push('Recorded protein averaged below your estimate. If it suits your diet and budget, try adding a protein source across several meals.');
  }
  if(week.fibre==null) advice.push('Some entries lack fibre data. Use product labels or documented reference foods to improve coverage.');
  if(plan) {
    const estimated=P.budget(P.grocery(plan,n.pantry,n.prices?.[plan.currency]));
    if(estimated.purchase>plan.budget) advice.push('Known grocery package estimates already exceed the plan budget. Compare legume or tofu swaps that fit your diet.');
    if(plan.options.batch) advice.push('Your plan prefers batch cooking. Check pantry inventory before buying another package.');
  }
  if(user.history.some(session=>session.date===date)) advice.push('A workout is logged on this date. If useful, plan a meal around training using foods you tolerate well.');
  const windowStart=D.dateShift(date,-27);
  const checkins=user.measurements.filter(item=>item.date>=windowStart&&item.date<=date&&F.numeric(item.weight,1,500)).sort((a,b)=>a.date.localeCompare(b.date));
  const first=checkins.filter(item=>item.date<=D.dateShift(date,-14));
  const recent=checkins.filter(item=>item.date>D.dateShift(date,-14));
  const month=trends(user,date,28);
  if(!target.blocked && !target.manual && month.calories?.count>=20 && first.length>=2 && recent.length>=2) {
    const mean=items=>items.reduce((sum,item)=>sum+Number(item.weight),0)/items.length;
    const change=(mean(recent)-mean(first))/mean(first);
    if(change<-.015) advice.push('Your recent two-week average is below the earlier two weeks. Review intake and recovery before considering any reduction.');
    if(user.profile.goal==='Muscle gain'&&Math.abs(change)<.003) advice.push('The two fortnightly averages are similar. If that continues and your logs are representative, consider a small increase after reviewing recovery and appetite.');
  }
  return advice;
}

module.exports={trends,coach};
