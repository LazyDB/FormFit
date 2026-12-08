const E=require('../engine');
const {dateShift}=require('../nutrition/diary');

function dayOf(now){return E.dateKey(new Date(now));}
function weekOf(day){
  const weekday=new Date(day+'T12:00:00').getDay();
  return dateShift(day,-((weekday+6)%7));
}
function monthOf(day){return day.slice(0,7)+'-01';}
function period(kind,day){
  if(kind==='daily')return {kind,start:day,end:day};
  if(kind==='weekly'){
    const start=weekOf(day);
    return {kind,start,end:dateShift(start,6)};
  }
  const start=monthOf(day);
  const raw=new Date(start+'T12:00:00');
  return {kind,start,end:E.dateKey(new Date(raw.getFullYear(),raw.getMonth()+1,0,12))};
}
const inWindow=(date,window)=>date>=window.start&&date<=window.end;
const pausedOn=(day,pauses)=>pauses.some(item=>day>=item.start&&(!item.end||day<item.end));
function weekGroups(days){
  const groups=new Map();
  for(const day of new Set(days)){
    const week=weekOf(day);
    groups.set(week,(groups.get(week)||0)+1);
  }
  return groups;
}
function streak(days,join,today,pauses,required=1,eligible=null){
  const groups=weekGroups(days);
  const current=weekOf(today);
  const first=weekOf(join);
  const openDone=(groups.get(current)||0)>=required;
  let count=openDone?1:0;
  for(let start=dateShift(current,-7);start>=first;start=dateShift(start,-7)){
    if(eligible&&!eligible.has(start))continue;
    if(Array.from({length:7},(_,i)=>dateShift(start,i)).some(day=>pausedOn(day,pauses)))continue;
    if((groups.get(start)||0)<required)break;
    count++;
  }
  return {count,openDone};
}
module.exports={dayOf,weekOf,monthOf,period,inWindow,pausedOn,weekGroups,streak};
