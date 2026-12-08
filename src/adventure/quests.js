const {dateShift}=require('../nutrition/diary');
const E=require('../engine');
const C=require('./periods');
const V=require('./evidence');
const {questRewards}=require('./definitions');

const rules={
  scheduled:{name:'Follow your scheduled workout',detail:'Complete the routine already scheduled for this date. Rest if you need it.',metric:'scheduledDays',route:'Train'},
  recovery:{name:'Make time for recovery',detail:'Record at least two recovery check-in fields.',metric:'recoveryDays',route:'Recovery'},
  nutrition:{name:'Log a meal',detail:'Record at least one food or recipe in the diary. Missing nutrients are allowed.',metric:'nutritionDays',route:'Fuel'},
  hydration:{name:'Reach your water goal',detail:'Use your chosen hydration target. Extra water earns no additional reward.',metric:'hydrationDays',route:'Today'},
  education:{name:'Explore a technique',detail:'Open an exercise guide to review setup and form.',metric:'guides',route:'Library'},
  skill:{name:'Practise a familiar skill',detail:'Log a comfortable working set in a supported skill exercise. A scheduled rest day can stay a rest day.',metric:'skillDays',route:'Skills'},
  cardio:{name:'Log easy cardio',detail:'Record at least five minutes in a completed cardio session at a pace you can sustain.',metric:'cardioDays',route:'Train'},
  mobility:{name:'Practise gentle mobility',detail:'Log a completed mobility movement. Keep the range comfortable.',metric:'mobilityDays',route:'Skills'},
  habits:{name:'Build a repeatable week',detail:'Record a training, recovery, nutrition or preparation habit on three days. Opted-in movement goals also qualify.',metric:'habitDays',route:'Today'},
  review:{name:'Review this week',detail:'Review a weekly Progress report, then confirm that you reviewed it.',metric:'reviewWeeks',route:'Reports',manual:'review'},
  prep:{name:'Prepare a meal',detail:'Plan or prepare a meal that fits your routine, then record it here.',metric:'prepDays',route:'Fuel',manual:'prep'},
  gentle:{name:'Take a gentle recovery break',detail:'Log a recovery session or report an easy recovery activity you completed off-app.',metric:'gentleDays',route:'Recovery',manual:'gentle'},
  monthHabits:{name:'Keep two steady weeks',detail:'Log two weeks with at least two habit days each.',metric:'habitWeeks',route:'Today'},
  monthRecovery:{name:'Build a recovery habit',detail:'Record three recovery check-ins this month.',metric:'recoveryDays',route:'Recovery'},
};
const personalRules={
  push:{name:'First controlled push-up',detail:'Log a regular full push-up when ready. Start with a supported variation if useful.',metric:'firstPush',route:'Skills',target:1},
  week:{name:'Complete a planned session',detail:'Complete a workout already scheduled on the calendar.',metric:'scheduledDays',route:'Train',target:1},
  performance:{name:'Improve a comparable set',detail:'Log a comparable strength improvement in ordinary training.',metric:'recordDays',route:'Train',target:1},
  distance:{name:'Walk or walk–run a chosen distance',detail:'Accumulate logged distance at a sustainable pace. Multiple sessions count.',metric:'walkDistance',route:'Train'},
  learn:{name:'Learn five techniques',detail:'Open five distinct exercise guides and explore their setup cues.',metric:'guides',route:'Library',target:5},
  prep:{name:'Prepare meals for the week',detail:'Record preparation on two separate days. Report it yourself after completion.',metric:'prepDays',route:'Fuel',manual:'prep',target:2},
};
const movementQuest=rule=>['scheduled','cardio','skill','performance','distance','mobility','push'].includes(rule);
function keepEasy(day){
  return !!(day.activity?.rest||day.recovery?.pain||day.energy===1||day.soreness>=4||(day.sleep>0&&day.sleep<6));
}
function make(kind,span,id,target,generated){
  return {id:`${kind}/${span.start}/${id}`,kind,start:span.start,end:span.end,generated,rule:id,target,
    progress:0,earned:false,expired:false};
}
function generate(kind,today,user,adventure,evidence){
  const span=C.period(kind,today);
  const prefs=adventure.settings.questPrefs;
  const schedule=user.workoutSchedule;
  const current=E.getDay(user,today);
  const caution=keepEasy(current);
  const plannedNow=(schedule?.date===today||evidence.scheduled.some(plan=>plan.date===today))&&!caution;
  const pendingWeekly=evidence.scheduled.some(plan=>C.inWindow(plan.date,span)&&!user.days[plan.date]?.activity?.rest);
  const comeback=(adventure.pauses||[]).some(item=>item.end&&item.end>=dateShift(today,-2)&&item.end<=today);
  let list;
  if(kind==='daily'){
    const movement=plannedNow?'scheduled':caution||comeback?'gentle':
      prefs.includes('cardio')&&user.profile.goal==='General fitness'?'cardio':
      prefs.includes('skill')&&adventure.settings.trees.length&&!['Absolute beginner'].includes(user.profile.level)?'skill':'education';
    list=[[movement,1],['recovery',1],[prefs.includes('hydration')?'hydration':prefs.includes('nutrition')?'nutrition':'education',1]];
  }else if(kind==='weekly'){
    list=[['habits',3],['review',1],[pendingWeekly?'scheduled':prefs.includes('nutrition')?'prep':prefs.includes('skill')?'skill':'mobility',1]];
  }else list=[['monthHabits',2],['monthRecovery',3]];
  return [...new Map(list.map(([name,target])=>[name,make(kind,span,name,target,today)])).values()];
}
function ruleFor(quest){return (quest.kind==='personal'?personalRules:rules)[quest.rule];}
function reconcileQuests(adventure,evidence,today,user){
  const states={...adventure.quests};
  for(const kind of ['daily','weekly','monthly']){
    const span=C.period(kind,today);
    const batch=`${kind}/${span.start}`;
    if(!states[batch])states[batch]=generate(kind,today,user,adventure,evidence);
  }
  const rewards=[];
  let changed=false;
  for(const [batch,list] of Object.entries(states)){
    states[batch]=list.map(quest=>{
      const rule=ruleFor(quest);
      if(!rule||quest.abandoned)return quest;
      const paused=quest.until&&today<quest.until;
      const expired=quest.expired||today>quest.end;
      const matches=V.checkpoints(evidence,rule.metric,{start:quest.start,end:quest.end});
      const total=matches.reduce((sum,item)=>sum+item.value,0);
      // An expired quest cannot be newly awarded when somebody later backdates an entry.
      const earned=total>=quest.target&&(quest.earned||!expired&&!paused);
      let completedDate;
      if(earned){
        let reached=0;
        completedDate=matches.find(item=>(reached+=item.value)>=quest.target)?.date||today;
        rewards.push({type:'quest',key:`quest/${quest.id}`,date:completedDate,xp:questRewards[quest.kind],label:rule.name});
      }
      const next={...quest,progress:Math.min(total,quest.target),earned,expired,completedDate};
      if(next.progress===quest.progress&&next.earned===quest.earned&&next.expired===quest.expired&&next.completedDate===quest.completedDate)return quest;
      changed=true;return next;
    });
    if(states[batch].every((item,index)=>item===list[index]))states[batch]=list;
  }
  return {quests:changed||Object.keys(states).some(key=>states[key]!==adventure.quests[key])?states:adventure.quests,rewards};
}
function addPersonal(adventure,id,value,today){
  const rule=personalRules[id];
  if(!rule)return adventure;
  const target=rule.target||Number(value);
  if(!Number.isFinite(target)||target<0.1||target>10)return adventure;
  const list=adventure.quests.personal||[];
  if(list.some(item=>item.rule===id&&(item.generated===today||item.completedDate===today||(!item.earned&&!item.expired&&!item.abandoned))))return adventure;
  const quest={...make('personal',{start:today,end:dateShift(today,29)},id,target,today),
    id:`personal/${today}/${id}/${list.length}`};
  return {...adventure,quests:{...adventure.quests,personal:[...list,quest]}};
}
function personalAction(adventure,id,action,today){
  const list=adventure.quests.personal||[];
  return {...adventure,quests:{...adventure.quests,personal:list.map(item=>{
    if(item.id!==id||item.earned||item.expired||item.abandoned)return item;
    if(action==='postpone')return {...item,until:dateShift(today,7),end:dateShift(item.end,7)};
    return action==='abandon'?{...item,abandoned:true}:item;
  })}};
}
module.exports={rules,personalRules,movementQuest,keepEasy,ruleFor,generate,reconcileQuests,addPersonal,personalAction};
