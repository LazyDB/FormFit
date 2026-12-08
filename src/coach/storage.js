const D=require('../nutrition/diary');
const C=require('./context');
const E=require('../engine');

const feedback=['Helpful','Not helpful','Already completed','Not relevant','Remind me later','Dismissed','Accepted','Rejected'];
const breakReasons=['Holiday','Illness','Injury','Work or study','Travel','Planned break','Other'];
function patch(user,change){return {...user,coach:{version:1,...user.coach,...change}};}
function setPreferences(user,change){
  const preferences=C.prefs(user);
  for(const key of Object.keys(C.defaults)){
    const value=change[key];
    if(typeof C.defaults[key]==='boolean'&&typeof value==='boolean')preferences[key]=value;
  }
  if(['Daily','Weekly','On demand'].includes(change.frequency))preferences.frequency=change.frequency;
  if(['Supportive','Direct'].includes(change.tone))preferences.tone=change.tone;
  return patch(user,{preferences});
}
function decide(user,rec,status,date){
  if(!rec||rec.category==='safety'||!feedback.includes(status)||rec.expires<date)return user;
  const existing=user.coach?.decisions||{};
  const previous=existing[rec.id]||{};
  const entry={...previous,key:rec.key,title:rec.title,date};
  if(['Helpful','Not helpful'].includes(status))entry.feedback=status;
  else if(status==='Remind me later')entry.until=D.dateShift(date,1);
  else entry.status=status;
  return patch(user,{decisions:Object.fromEntries([...Object.entries(existing).filter(([key])=>key!==rec.id),[rec.id,entry]].slice(-160))});
}
function remember(user,cards) {
  const seen=user.coach?.recommendations||[];
  const ids=new Set(seen.map(item=>item.id));
  const fresh=cards.filter(card=>!ids.has(card.id)).map(({id,title,key,created,category})=>({id,title,key,created,category}));
  return fresh.length?patch(user,{recommendations:[...seen,...fresh].slice(-80)}):user;
}
function saveExchange(user,question,response,date){
  const text=question.trim().slice(0,500);
  if(!text)return user;
  const signal=C.symptoms(text);
  const flags={...user.coach?.safety};
  if(signal&&(flags[date]!=='urgent'||signal==='urgent'))flags[date]=signal;
  // Retain the current date only. Fitness source flags are still read from Recovery and Train.
  const safety=flags[date]?{[date]:flags[date]}:{};
  const exchange={id:E.uid(),date,question:text,text:response.text,cards:response.cards||[],intent:response.intent};
  return patch(user,{safety,conversation:[...(user.coach?.conversation||[]),exchange].slice(-40)});
}
function clearSafety(user,date){
  if(!user.coach?.safety?.[date])return user;
  const flags={...user.coach.safety};
  delete flags[date];
  return patch(user,{safety:flags});
}
function clear(user,scope){
  if(!user.coach)return user;
  if(scope==='all'){
    const {coach,...rest}=user;
    // Keep today's safety flag through a history/preferences reset until the user clears it or the date changes.
    return coach.safety&&Object.keys(coach.safety).length?patch(rest,{safety:coach.safety}):rest;
  }
  return patch(user,{conversation:[]});
}
function setBreak(user,reason,date){return breakReasons.includes(reason)?patch(user,{break:{reason,date}}):patch(user,{break:null});}
module.exports={feedback,breakReasons,setPreferences,decide,remember,saveExchange,clearSafety,clear,setBreak};
