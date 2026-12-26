import React,{useMemo,useState} from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { useWorkoutTheme, Button,Field,Sheet,feedback,palette,s } from '../workouts/ui';
import { Distribution,TrendChart } from './Visuals';
import { RangeControl,Stat } from './controls';

const E=require('../engine');
const D=require('../nutrition/diary');
const M=require('./measurements');
const W=require('./training');
const R=require('./recovery');
const P=require('./reports');

const monthLabel = key=>new Date(key.slice(0,7)+'-01T12:00:00').toLocaleDateString(undefined,{month:'long',year:'numeric'});
function monthShift(date,delta){
  const base=new Date(date.slice(0,7)+'-01T12:00:00');
  return E.dateKey(new Date(base.getFullYear(),base.getMonth()+delta,1,12));
}
function monthDays(key){
  const base=new Date(key.slice(0,7)+'-01T12:00:00');
  const days=new Date(base.getFullYear(),base.getMonth()+1,0).getDate();
  return Array.from({length:days},(_,index)=>D.dateShift(E.dateKey(base),index));
}
const activityColors={strength:palette.volt,cardio:palette.aqua,recovery:'#B5ABFF',planned:'#F6BD71',rest:'#CBDCE9',nutrition:'#7DB5FC',measurement:'#FAAAB4',photo:'#F8D778',notes:'#DDD0A9'};

export function ActivityCalendar({user,date,index,update}){
  const { s, palette } = useWorkoutTheme();

  const [window,setWindow]=useState('Month');
  const [cursor,setCursor]=useState(date);
  const [selected,setSelected]=useState(date);
  const [filter,setFilter]=useState('');
  const [note,setNote]=useState(null);
  const calendar=useMemo(()=>P.calendar(user,index),[user,index]);
  const today=E.dateKey();
  const month=monthDays(cursor);
  const first=(new Date(month[0]+'T12:00:00').getDay()+6)%7;
  const years=Array.from({length:12},(_,index)=>`${cursor.slice(0,4)}-${String(index+1).padStart(2,'0')}-01`);
  const current=calendar[selected];
  const choose=key=>{setSelected(key);setNote(null);feedback();};
  function step(delta){
    if(window==='Day'){
      const day=D.dateShift(selected,delta);setCursor(day);choose(day);
    }else if(window==='Month')setCursor(monthShift(cursor,delta));
    else setCursor(monthShift(cursor,12*delta));
  }
  const visibleTypes=day=>[...(calendar[day]?.types||[])].filter(value=>!filter||value===filter);
  return <View style={s.stack}>
    <Text style={s.title}>Consistency calendar</Text>
    <View style={s.wrap}>{['Day','Month','Year'].map(value=><Button compact key={value} label={value} selected={window===value}
      onPress={()=>{setWindow(value);if(value==='Day')setCursor(selected);}} />)}</View>
    <View style={s.row}><Button compact icon="chevron-back" accessibilityLabel="Previous calendar period" onPress={()=>step(-1)} />
      <Text accessibilityRole="header" style={[s.heading,s.flex]}>{window==='Day'?selected:window==='Month'?monthLabel(cursor):cursor.slice(0,4)}</Text>
      <Button compact icon="chevron-forward" accessibilityLabel="Next calendar period" onPress={()=>step(1)} /></View>
    <View style={s.wrap}><Button compact label="All activity" selected={!filter} onPress={()=>setFilter('')} />
      {Object.entries(P.activityLabels).map(([key,label])=><Button compact key={key} label={label} selected={filter===key} onPress={()=>setFilter(key)} />)}</View>
    {window==='Month'&&<View style={layout.month}>
      {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(value=><View style={layout.cell} key={value}><Text style={s.muted}>{value}</Text></View>)}
      {Array.from({length:first},(_,i)=><View style={layout.cell} key={`empty-${i}`} />)}
      {month.map(key=>{
        const events=visibleTypes(key);
        return <Pressable key={key} accessibilityRole="button" accessibilityState={{selected:key===selected}}
          accessibilityLabel={`${key}${events.length?`, ${events.map(value=>P.activityLabels[value]).join(', ')}`:''}`}
          onPress={()=>choose(key)} style={[layout.cell,key===selected&&layout.daySelected]}>
          <Text style={s.body}>{Number(key.slice(-2))}</Text>
          {!!events.length&&<View style={layout.dots}>{events.slice(0,4).map(value=><View key={value} style={[layout.dot,{backgroundColor:activityColors[value]}]} />)}</View>}
        </Pressable>;
      })}
    </View>}
    {window==='Year'&&<View style={layout.year}>
      {years.map(key=>{
        const logged=monthDays(key);
        const count=logged.filter(day=>visibleTypes(day).length).length;
        return <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${monthLabel(key)}, ${count} matching activity days`}
          onPress={()=>{setCursor(key);setWindow('Month');choose(key);}} style={layout.miniMonth}>
          <Text style={s.body}>{monthLabel(key).split(' ')[0]} · {count}</Text><View style={layout.heatmap}>
            {logged.map(day=><View key={day} style={[layout.heatCell,visibleTypes(day).length?{backgroundColor:filter?activityColors[filter]:palette.aqua}:null]} />)}
          </View>
        </Pressable>;
      })}
    </View>}
    <View style={s.panel}><Text style={s.heading}>{selected}</Text>
      {visibleTypes(selected).length?<Text style={s.body}>{visibleTypes(selected).map(value=>P.activityLabels[value]).join(' · ')}</Text>:
        <Text style={s.muted}>No matching activity recorded on this date.</Text>}
      {current?.sessions.filter(session=>!filter||filter==='strength'&&session.types.includes('Strength')||filter==='cardio'&&session.types.includes('Cardio')||
        filter==='recovery'&&(session.mode==='recovery'||session.types.includes('Mobility'))).map(session=>
        <Text key={session.id} style={s.body}>{session.name} · {session.rows.length} completed sets</Text>)}
      {(filter===''||filter==='planned')&&!!current?.planned&&<Text style={s.muted}>Planned · {user.plan.find(routine=>routine.id===current.planned.routineId)?.name||'Saved routine'}</Text>}
      {(filter===''||filter==='measurement')&&!!current?.measurements&&<Text style={s.muted}>{current.measurements} measurement entries</Text>}
      {(filter===''||filter==='photo')&&!!current?.photos&&<Text style={s.muted}>{current.photos} private photos</Text>}
      {selected<=today&&<>
        <Button compact label={current?.rest?'Unmark rest day':'Mark as rest day'} selected={!!current?.rest} onPress={()=>
          update(profile=>D.patchDay(profile,selected,day=>({...day,activity:{...day.activity,rest:!day.activity?.rest}})))} />
        <Field label="Personal activity note" value={note??current?.note??''} multiline maxLength={1500} onChange={setNote} />
        <Button compact label="Save note" onPress={()=>{update(profile=>D.patchDay(profile,selected,day=>({...day,activity:{...day.activity,note:(note??day.activity?.note??'').trim()}})));setNote(null);feedback(true);}} />
      </>}
    </View>
    <Text style={s.muted}>Rest and recovery are part of a sustainable routine.</Text>
  </View>;
}

const prompts=[['sleep','Sleep hours'],['quality','Sleep quality (1–5)'],['energy','Energy (1–5)'],['fatigue','Fatigue (1–5)'],['stress','Stress (1–5)'],
  ['water','Hydration ml'],['heartRate','Resting heart rate (optional)']];
function RecoveryEditor({user,date,update,close}){
  const { s } = useWorkoutTheme();

  const initial=R.recoveryDay(E.getDay(user,date));
  const [form,setForm]=useState(initial);
  const [region,setRegion]=useState('');
  const [error,setError]=useState('');
  const patch=(key,value)=>setForm(current=>({...current,[key]:value}));
  return <Sheet title="Recovery check-in" close={close}>
    <Text style={s.muted}>{date} · Use 1 for low and 5 for high. Leave values you haven’t recorded blank.</Text>
    <View style={s.wrap}>{prompts.map(([key,label])=><Field key={key} label={label} value={form[key]} number onChange={value=>patch(key,value)} />)}</View>
    <Text style={s.heading}>Regional soreness</Text>
    <View style={s.wrap}>{R.sorenessRegions.map(id=><Button key={id} compact label={`${W.regionNames[id]}${form.soreness?.[id]!=null?` · ${form.soreness[id]}`:''}`}
      selected={region===id} onPress={()=>setRegion(id)} />)}</View>
    {!!region&&<View style={s.wrap}>{['',0,1,2,3].map(value=><Button compact key={value} label={value===''?'Clear':`${value} ${['None','Mild','Moderate','High'][value]}`}
      selected={(form.soreness?.[region]??'')===value} onPress={()=>patch('soreness',{...form.soreness,[region]:value})} />)}</View>}
    <Button label="Pain or concerning symptoms" selected={!!form.pain} onPress={()=>patch('pain',!form.pain)} />
    <Field label="Recovery notes" value={form.notes} multiline maxLength={1500} onChange={value=>patch('notes',value)} />
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    <Button primary label="Save recovery check-in" onPress={()=>{
      const result=R.validated(form);
      if(result.error)return setError(result.error);
      update(current=>R.saveRecovery(current,date,result.value));feedback(true);close();
    }} />
  </Sheet>;
}

const { recordsFor } = require('../health/model');

export function RecoveryLab({user,date,update,index,openTrain,health}){
  const { s } = useWorkoutTheme();

  const [edit,setEdit]=useState(false);
  const [metric,setMetric]=useState('sleep');
  const [region,setRegion]=useState('');
  const [range,setRange]=useState(()=>({...M.windowFor(date,30),days:30}));
  const readiness=R.readiness(user,date,index.sessions);
  const current=R.recoveryDay(E.getDay(user,date));
  const sleep=recordsFor(health,'SleepSession').find(record=>record.date===date);
  const series=useMemo(()=>R.recoverySeries(user,range,metric,region),[user.days,range,metric,region]);
  const recent=W.summary(M.between(index.sessions,M.windowFor(date,7)));
  return <View style={s.stack}>
    <Text style={s.title}>Recovery and readiness</Text>
    <View style={s.panel}>
      <Text style={s.kicker}>INFORMAL CHECK-IN · {date}</Text>
      <Text style={s.heading}>{readiness.state}</Text>
      {readiness.reasons.map(reason=><Text key={reason} style={s.body}>{reason}</Text>)}
      <Text style={s.muted}>This suggestion uses manual logs and recent training. It does not assess physiological readiness.</Text>
      <Button primary label="Log recovery" icon="add" onPress={()=>setEdit(true)} />
      {readiness.state==='Consider a lighter day'&&<Button compact label="Review training options" onPress={openTrain} />}
    </View>
    <View style={s.panel}>
      <View style={s.wrap}><Stat label="Sleep" value={current.sleep==null?'—':`${current.sleep} h`} />
        <Stat label="Energy" value={current.energy==null?'—':`${current.energy}/5`} />
        <Stat label="Training days" value={recent.dayCount} detail="Last 7 days" /></View>
      {sleep&&<Text style={s.muted}>Imported session · {sleep.value.toFixed(1)} h · {new Date(sleep.start).toLocaleString()} to {new Date(sleep.end).toLocaleString()} · {sleep.source}</Text>}
      {!!current.notes&&<Text style={s.muted}>{current.notes}</Text>}
    </View>
    <RangeControl date={date} range={range} setRange={setRange} />
    <View style={s.wrap}>{[...prompts,['soreness','Soreness']].map(([key,label])=><Button key={key} compact label={label.replace(' (optional)','')} selected={metric===key} onPress={()=>setMetric(key)} />)}</View>
    {metric==='soreness'&&<View style={s.wrap}><Button compact label="General" selected={!region} onPress={()=>setRegion('')} />
      {R.sorenessRegions.map(id=><Button compact key={id} label={W.regionNames[id]} selected={region===id} onPress={()=>setRegion(id)} />)}</View>}
    <View style={s.panel}><TrendChart key={`${metric}-${region}`} points={series} format={value=>`${M.round(value)}${{sleep:' h',water:' ml',heartRate:' bpm'}[metric]||''}`} /></View>
    {edit&&<RecoveryEditor key={date} user={user} date={date} update={update} close={()=>setEdit(false)} />}
  </View>;
}

export function ReportLab({user,date,index,records,update}){
  const { s } = useWorkoutTheme();

  const [period,setPeriod]=useState(7);
  const [offset,setOffset]=useState(0);
  const [include,setInclude]=useState(false);
  const [goals,setGoals]=useState(false);
  const [name,setName]=useState('');
  const [target,setTarget]=useState('');
  const [metric,setMetric]=useState('days');
  const [direction,setDirection]=useState('at-least');
  const [error,setError]=useState('');
  const prefs=P.preferences(user);
  const units=prefs.units||'metric';
  const calendarMonth=period===30?monthShift(date,-offset):date;
  const month=monthDays(calendarMonth);
  const range=period===7?M.windowFor(D.dateShift(date,-offset*7),7):{start:month[0],end:offset?month.at(-1):date};
  const report=useMemo(()=>P.rangeReport(user,index,records,range),[user,index,records,range.start,range.end]);
  const highlights=P.insights(user,report);
  const milestones=P.milestones(user,index);
  const top=Object.values(report.muscles).filter(item=>item.sets>0).sort((a,b)=>b.sets-a.sets).slice(0,6)
    .map(item=>({id:item.id,label:W.regionNames[item.id],value:item.sets}));
  const share=async(json)=>{
    try{await Share.share({message:json?P.exportsFor(user,report,include):`${P.reportText(report,{measurements:include,units})}\n\nNext steps\n${include?highlights.join('\n'):highlights.filter(text=>!/weight|waist|recorded kcal/i.test(text)).join('\n')}`});}
    catch{Alert.alert('Share unavailable','Try a different destination or a shorter reporting period.');}
  };
  function saveGoal(){
    const parsed=metric==='weight'?M.normalizeDraft({date,values:{weight:target}},units,E.dateKey()).value?.weight:M.number(target);
    if(!name.trim()||parsed==null||parsed<1||(metric==='days'&&(!Number.isInteger(parsed)||parsed>10000)))return setError('Enter a goal name and a valid target.');
    update(current=>P.updatePrefs(current,{goals:[...(P.preferences(current).goals||[]),{id:E.uid(),name:name.trim(),metric,target:parsed,direction:metric==='days'?'at-least':direction}]}));
    setName('');setTarget('');setGoals(false);feedback(true);
  }
  return <View style={s.stack}>
    <Text style={s.title}>Progress reports</Text>
    <View style={s.wrap}><Button compact label="Weekly" selected={period===7} onPress={()=>{setPeriod(7);setOffset(0);}} />
      <Button compact label="Monthly" selected={period===30} onPress={()=>{setPeriod(30);setOffset(0);}} /></View>
    <View style={s.row}>
      <Button compact icon="chevron-back" accessibilityLabel="Previous report" onPress={()=>setOffset(value=>value+1)} />
      <Text style={[s.body,s.flex]}>{range.start} to {range.end}</Text>
      <Button compact icon="chevron-forward" accessibilityLabel="Next report" disabled={!offset} onPress={()=>setOffset(value=>value-1)} />
    </View>
    <View style={s.panel}>
      <View style={s.wrap}>
        <Stat label="Workouts" value={report.training.workouts} detail={`${report.training.dayCount} days`} />
        <Stat label="Training duration" value={report.training.durationRows?`${Math.round(report.training.duration/60000)} min`:'—'} />
        <Stat label="Working sets" value={report.training.working} detail={`${report.training.warmup} warm-up`} />
        <Stat label="Food logging" value={`${report.nutrition.logged}/${report.length} days`} />
      </View>
      {!!report.mealPlanDays&&<Text style={s.body}>Days covered by a meal plan · {report.mealPlanDays}</Text>}
      {!!report.planned&&<Text style={s.body}>Planned workouts completed · {report.completedPlans}/{report.planned}</Text>}
      <Text style={s.body}>Protein · {report.nutrition.protein?`${M.round(report.nutrition.protein.value)} g average across ${report.nutrition.protein.count} days with complete data`:'No complete daily totals'}</Text>
      <Text style={s.body}>Calories · {report.nutrition.calories?`${M.round(report.nutrition.calories.value)} kcal average across ${report.nutrition.calories.count} days with complete data`:'No complete daily totals'}</Text>
      <Text style={s.body}>Sleep · {report.sleepCount?`${M.round(report.sleep)} h average · ${report.sleepCount} check-ins`:'No sleep check-ins'}</Text>
      {!!report.energyCount&&<Text style={s.body}>Energy · {M.round(report.energy)}/5 average · {report.energyCount} check-ins</Text>}
    </View>
    <View style={s.panel}><Text style={s.heading}>Insights and next steps</Text>{highlights.map(item=><Text key={item} style={s.body}>{item}</Text>)}</View>
    {!!report.measurements.length&&<View style={s.panel}><Text style={s.heading}>Recorded measurement changes</Text>
      {report.measurements.filter(item=>user.profile.goal!=='Recomposition'||item.id!=='weight').map(item=>
        <Text key={item.id} style={s.body}>{M.byId.get(item.id).label} · {M.format(item.id,item.change,units)} · {item.count} readings</Text>)}
    </View>}
    <View style={s.panel}><Text style={s.heading}>Muscle distribution</Text><Distribution items={top} format={value=>`${M.round(value)} set credit`} /></View>
    <View style={s.panel}><Text style={s.heading}>Records improved</Text>
      {report.records.length?report.records.slice(0,8).map(item=><Text key={item.id} style={s.body}>{E.exercise(item.exercise)?.name||item.exercise} · {item.label} · {W.formatStat(item.value,item.key,units)}</Text>):
        <Text style={s.muted}>No improvements over comparable prior records in this period.</Text>}</View>
    <View style={s.panel}><Text style={s.heading}>Milestones</Text>
      {milestones.length?milestones.map(item=><View key={item.id} style={s.rule}><Text style={s.body}>{item.label}</Text><Text style={s.muted}>{item.detail}</Text>
        {!!prefs.goals?.some(goal=>goal.id===item.id)&&<Button compact label="Remove goal" onPress={()=>update(current=>P.updatePrefs(current,{goals:P.preferences(current).goals.filter(goal=>goal.id!==item.id)}))} />}
      </View>):<Text style={s.muted}>Your milestones come from recorded activity and skill check-ins.</Text>}
      <Button compact label="Set a personal goal" onPress={()=>{setGoals(true);setError('');}} />
    </View>
    <View style={s.panel}><Text style={s.heading}>Share or export</Text>
      <Button compact label="Include body measurements" selected={include} onPress={()=>setInclude(value=>!value)} />
      <Text style={s.muted}>Review the destination before sharing. Shares always exclude private photos and notes.</Text>
      <View style={s.wrap}><Button label="Share summary" icon="share-outline" onPress={()=>share(false)} /><Button label="Share JSON records" onPress={()=>share(true)} /></View>
    </View>
    {goals&&<Sheet title="Personal goal" close={()=>setGoals(false)}>
      <Field label="Goal name" value={name} onChange={setName} maxLength={80} />
      <View style={s.wrap}>{[['days','Training days'],['weight','Body weight']].map(([value,label])=><Button key={value} compact label={label} selected={metric===value} onPress={()=>setMetric(value)} />)}</View>
      {metric==='weight'&&<View style={s.wrap}>{['at-least','at-most'].map(value=><Button key={value} compact label={value==='at-least'?'At least':'At most'} selected={direction===value} onPress={()=>setDirection(value)} />)}</View>}
      <Field label={metric==='weight'?`Target (${M.units('weight',units)})`:'Target number of training days'} value={target} number onChange={setTarget} />
      {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
      <Button primary label="Save goal" onPress={saveGoal} />
    </Sheet>}
  </View>;
}

const layout=StyleSheet.create({
  month:{flexDirection:'row',flexWrap:'wrap',alignItems:'stretch'},
  cell:{width:'14.28%',minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:8,gap:3},
  daySelected:{backgroundColor:'#24424A',borderWidth:1,borderColor:palette.aqua},
  dots:{flexDirection:'row',gap:2},
  dot:{width:5,height:5,borderRadius:3},
  year:{flexDirection:'row',flexWrap:'wrap',gap:8},
  miniMonth:{backgroundColor:palette.panel,padding:9,borderRadius:9,minWidth:105,flexBasis:'30%',flexGrow:1,gap:6},
  heatmap:{flexDirection:'row',flexWrap:'wrap',gap:2,maxWidth:115},
  heatCell:{width:8,height:8,borderRadius:2,backgroundColor:'#34465B'},
});
