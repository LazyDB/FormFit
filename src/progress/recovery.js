const E = require('../engine');
const D = require('../nutrition/diary');
const M = require('./measurements');

const sorenessRegions = ['chest','upperBack','lats','traps','frontDelts','sideDelts','rearDelts','biceps','triceps','forearms',
  'abs','obliques','lowerBack','glutes','quads','hamstrings','calves','adductors','hipFlexors','shins'];
const fields = {
  sleep:[0,24], quality:[1,5], energy:[1,5], fatigue:[1,5], stress:[1,5], water:[0,20000], heartRate:[20,260],
};
function recoveryDay(day) {
  const stored=day.recovery || {};
  return {
    ...stored,
    sleep: M.has(stored.sleep) && Number(stored.sleep)===Number(day.sleep) ? stored.sleep : Number(day.sleep)>0 ? Number(day.sleep) : null,
    water: Number(day.water)>0 || M.has(stored.water) ? Number(day.water || 0) : null,
    energy: M.has(stored.energy)&&stored.legacyEnergy===day.energy ? stored.energy : day.energy ? Math.min(5,2*day.energy-1) : stored.energy ?? null,
    generalSoreness: day.soreness ? day.soreness - 1 : null,
  };
}
function validated(draft) {
  const values={};
  for(const [key,[min,max]] of Object.entries(fields)){
    const value=draft[key];
    if(value==='' || value==null){values[key]=null;continue;}
    const n=M.number(value);
    if(n==null||n<min||n>max||(['quality','energy','fatigue','stress'].includes(key)&&!Number.isInteger(n)))return {error:`Check ${key==='heartRate'?'resting heart rate':key}.`};
    values[key]=n;
  }
  const soreness={};
  for(const id of sorenessRegions){
    const n=M.number(draft.soreness?.[id]);
    if(n!=null&&Number.isInteger(n)&&n>=0&&n<=3)soreness[id]=n;
  }
  return {value:{...values,soreness,pain:!!draft.pain,notes:(draft.notes||'').trim().slice(0,1500)}};
}
function saveRecovery(user,date,values) {
  return D.patchDay(user,date,day=>{
    const legacyEnergy=values.energy==null ? day.energy : values.energy<=2?1:values.energy===3?2:3;
    const soreness=Object.values(values.soreness);
    const prior=day.recovery;
    const recordedGeneral=prior?.legacySoreness===day.soreness ? (prior?.recordedGeneral ?? day.soreness) : day.soreness;
    const legacySoreness=soreness.length?Math.max(...soreness)+1:recordedGeneral;
    return {...day,
      sleep:values.sleep ?? 0,water:values.water ?? 0,energy:values.energy==null?0:legacyEnergy,
      soreness:legacySoreness,
      recovery:{...values,legacyEnergy,legacySoreness,recordedGeneral}};
  });
}
function readiness(user,date,history) {
  const day=recoveryDay(E.getDay(user,date));
  if(day.pain || history.some(session=>session.date===date&&session.entries?.some(entry=>entry.pain))) {
    return {state:'Stop the painful activity',reasons:['Pain or concerning symptoms were reported. Avoid increasing intensity and seek appropriate advice if symptoms persist or are concerning.']};
  }
  const reasons=[];
  if(day.sleep!=null&&day.sleep<6) reasons.push('The check-in reports fewer than 6 hours of sleep.');
  if(day.quality!=null&&day.quality<=2) reasons.push('Sleep quality was rated low.');
  if(day.energy!=null&&day.energy<=2) reasons.push('Energy was rated low.');
  if(day.fatigue>=4||day.stress>=4) reasons.push('Fatigue or stress was rated high.');
  if(day.generalSoreness>=3||Object.values(day.soreness||{}).some(value=>value>=3)) reasons.push('High soreness was recorded.');
  const recent=history.filter(session=>session.date>=D.dateShift(date,-2)&&session.date<=date);
  if(new Set(recent.map(session=>session.date)).size>=3)reasons.push('Three separate training days were logged in the last three days.');
  if(reasons.length)return {state:'Consider a lighter day',reasons};
  const count=['sleep','quality','energy','fatigue','stress'].filter(key=>day[key]!=null).length;
  return count>=2 ? {state:'Review your planned effort',reasons:['The recorded check-in did not trigger a lighter-day suggestion. Use how you feel and adjust when needed.']} :
    {state:'More check-in data needed',reasons:['Log sleep and how you feel for a more useful suggestion.']};
}
function recoverySeries(user,range,key,region) {
  return Object.entries(user.days).sort(([a],[b])=>a.localeCompare(b)).flatMap(([date,day])=>{
    if((range.start&&date<range.start)||(range.end&&date>range.end))return [];
    const data=recoveryDay(day);
    const value=key==='soreness'?(data.soreness?.[region] ?? (region?null:data.generalSoreness)):data[key];
    return M.has(value)?[{date,value:Number(value)}]:[];
  });
}

module.exports={sorenessRegions,fields,recoveryDay,validated,saveRecovery,readiness,recoverySeries};
