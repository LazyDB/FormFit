import React,{useMemo,useState} from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { SectionTabs } from '../design/apex';
import { useWorkoutTheme, Button,Enter,Field,Sheet,feedback,palette,s } from '../workouts/ui';
import { BodyTracker,MeasurementEditor } from './Body';
import { MuscleLab,Performance,TrainingHistory } from './TrainingScreens';
import { ActivityCalendar,RecoveryLab,ReportLab } from './Journal';
import { PhotoImage,PhotoStudio } from './PhotoStudio';
import { ProgressRing,TrendChart } from './Visuals';
import { Stat } from './controls';

const E=require('../engine');
const M=require('./measurements');
const W=require('./training');
const R=require('./recovery');
const P=require('./reports');
const Photos=require('./photos');

const widgets=['Body trends','Training','Nutrition','Recovery','Records','Photos','Insights'];
const routes=['Overview','Body','Strength','Muscles','Workouts','Photos','Calendar','Recovery','Reports','Skills'];

function Overview({user,date,index,records,update,go,openPerformance}){
  const { s, palette } = useWorkoutTheme();

  const prefs=P.preferences(user);
  const [days,setDays]=useState(7);
  const [metric,setMetric]=useState(user.profile.goal==='Recomposition'?'waist':'weight');
  const [quick,setQuick]=useState(false);
  const [customize,setCustomize]=useState(false);
  const range=M.windowFor(date,days);
  const report=useMemo(()=>P.rangeReport(user,index,records,range),[user,index,records,date,days]);
  const shown=prefs.widgets||widgets;
  const units=prefs.units||'metric';
  const latest=useMemo(()=>M.series(user.measurements||[],metric).filter(item=>item.date<=date),[user.measurements,metric,date]);
  const points=useMemo(()=>M.between(latest,range),[latest,date,days]);
  const overlay=useMemo(()=>metric==='weight'?M.between(M.movingAverage(latest),range):[],[metric,latest,date,days]);
  const photos=useMemo(()=>Photos.visiblePhotos(user.photos).slice(0,3),[user.photos]);
  const suggestion=R.readiness(user,date,index.sessions);
  const recomposition=user.profile.goal==='Recomposition';
  const goal=recomposition?'Follow strength, waist trends and training consistency.':
    user.profile.goal==='Muscle gain'?'Review strength alongside your weight trend.':
      user.profile.goal==='Fat loss'?'Compare your recorded trends across several weeks.':'Review training consistency and your recorded body trends.';
  return <View style={s.stack}>
    <View style={s.hero}>
      <Text style={s.kicker}>PERIOD SUMMARY</Text>
      <Text accessibilityRole="header" style={s.heading}>{user.profile.name ? `${user.profile.name}’s progress`:'Your progress'}</Text>
      <Text style={s.body}>{user.profile.goal} · {goal}</Text>
      <View style={s.wrap}><Button compact label="Week" selected={days===7} onPress={()=>setDays(7)} />
        <Button compact label="Month" selected={days===30} onPress={()=>setDays(30)} /></View>
      <View style={s.wrap}><Stat label="Completed workouts" value={report.training.workouts} detail={`${report.training.dayCount} training days`} />
        <Stat label="Working sets" value={report.training.working} detail={`${report.training.warmup} warm-up sets`} /></View>
      <Button primary label="Log measurements" icon="add" onPress={()=>setQuick(true)} />
    </View>
    <View style={s.wrap}><Button compact label="Dashboard widgets" icon="options-outline" onPress={()=>setCustomize(true)} />
      <Button compact label="Open reports" icon="document-text-outline" onPress={()=>go('Reports')} /></View>
    {shown.includes('Body trends')&&<View style={s.rule}>
      <View style={s.row}><Text style={[s.heading,s.flex]}>Body trend</Text><Button compact label="Measurements" onPress={()=>go('Body')} /></View>
      <View style={s.wrap}>{['waist','weight','chest','hips'].map(id=><Button key={id} compact label={M.byId.get(id).label} selected={metric===id} onPress={()=>setMetric(id)} />)}</View>
      <TrendChart key={metric} points={points} overlay={overlay} title={M.byId.get(metric).label} format={value=>M.format(metric,value,units)} maxGap={14} />
    </View>}
    {shown.includes('Training')&&<View style={s.rule}>
      <Text style={s.heading}>Training consistency</Text>
      <View style={s.wrap}><Stat label="Strength records" value={report.records.filter(item=>item.key==='load'||item.key==='reps').length} />
        <Stat label="Working volume" value={report.training.volumeRows?`${M.round(M.displayValue('weight',report.training.volume,units))} ${M.units('weight',units)}·reps`:'—'} /></View>
      {!!report.previous&&<Text style={s.muted}>Previous equal-length period · {report.previous.dayCount} training days</Text>}
      <View style={s.wrap}><Button compact label="Training calendar" onPress={()=>go('Calendar')} /><Button compact label="Muscle map" onPress={()=>go('Muscles')} /></View>
    </View>}
    {shown.includes('Nutrition')&&<View style={[s.panel,s.row]}>
      <ProgressRing value={report.nutrition.logged} target={report.length} label="Days with food logs" />
      <View style={s.flex}><Text style={s.heading}>Nutrition coverage</Text><Text style={s.muted}>Days with a food log</Text>
        <Text style={s.body}>{report.nutrition.protein?`${M.round(report.nutrition.protein.value)} g protein average across ${report.nutrition.protein.count} complete-nutrient days`:'No complete daily protein totals'}</Text></View>
    </View>}
    {shown.includes('Recovery')&&<View style={s.panel}><Text style={s.heading}>Recovery check-in</Text>
      <Text style={s.body}>{suggestion.state}</Text><Text style={s.muted}>{suggestion.reasons[0]}</Text>
      <Button compact label="Open recovery" onPress={()=>go('Recovery')} /></View>}
    {shown.includes('Records')&&<View style={s.panel}><Text style={s.heading}>Recent personal records</Text>
      {report.records.length?report.records.slice(0,4).map(item=><Button compact key={item.id}
        label={`${E.exercise(item.exercise)?.name||item.exercise} · ${item.label}`} onPress={()=>openPerformance(item.exercise)} />):
        <Text style={s.muted}>No record improvements compared with earlier sessions in this range.</Text>}
      <Button compact label="Open strength analytics" onPress={()=>go('Strength')} /></View>}
    {shown.includes('Photos')&&<View style={s.panel}><Text style={s.heading}>Private photo journal</Text>
      {photos.length?<View style={s.wrap}>{photos.map(photo=><PhotoImage key={photo.id} photo={photo} style={layout.preview} resizeMode="cover" />)}</View>:
        <Text style={s.muted}>No private progress photos yet.</Text>}
      <Button compact label="Open photo studio" onPress={()=>go('Photos')} /></View>}
    {shown.includes('Insights')&&<View style={s.panel}><Text style={s.heading}>{days===7?'Weekly insight':'Monthly insight'}</Text>
      {P.insights(user,report).slice(0,3).map(item=><Text key={item} style={s.body}>{item}</Text>)}</View>}
    {quick&&<MeasurementEditor user={user} date={date} update={update} close={()=>setQuick(false)} />}
    {customize&&<Sheet title="Dashboard widgets" close={()=>setCustomize(false)}>
      <Text style={s.muted}>Choose the sections to show on your overview.</Text>
      {widgets.map(label=><Button key={label} label={label} selected={shown.includes(label)} onPress={()=>update(current=>{
        const values=P.preferences(current).widgets||widgets;
        return P.updatePrefs(current,{widgets:values.includes(label)?values.filter(value=>value!==label):[...values,label]});
      })} />)}
      <Button primary label="Done" onPress={()=>setCustomize(false)} />
    </Sheet>}
  </View>;
}

function Skills({user,date,update,openExercise}){
  const { s } = useWorkoutTheme();

  const [full,setFull]=useState(String(user.skills?.full??0));
  const [knee,setKnee]=useState(String(user.skills?.knee??0));
  const [message,setMessage]=useState('');
  return <View style={s.stack}><Text style={s.title}>Push-up skills</Text>
    <Text style={s.muted}>Record comfortable, controlled repetitions.</Text>
    <View style={s.wrap}><Field label="Full push-ups" number value={full} onChange={setFull} /><Field label="Knee push-ups" number value={knee} onChange={setKnee} /></View>
    <Button primary label="Save skill check-in" onPress={()=>{
      const a=M.number(full),b=M.number(knee);
      if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||a>500||b<0||b>500)return setMessage('Enter whole repetitions from 0 to 500.');
      update(current=>({...current,skills:{full:a,knee:b},checkins:[...(current.checkins||[]),{date,full:a,knee:b}]}));
      setMessage(a>0&&!user.skills?.full?'First full push-up recorded.':'Skill check-in saved.');feedback(true);
    }} />
    {!!message&&<Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>}
    <View style={s.wrap}>{['wallpush','inclinepush','kneepush','pushup'].map(id=><Button compact label={E.exercise(id)?.name||id} key={id} onPress={()=>openExercise(id)} />)}</View>
    <View style={s.panel}><Text style={s.heading}>Skill history</Text>
      {(user.checkins||[]).slice(-10).reverse().map((item,index)=><Text style={s.body} key={`${item.date}-${index}`}>{item.date} · {item.full} full · {item.knee} knee</Text>)}
    </View>
  </View>;
}

export function Progress({user,date,update,openExercise,openTrain,initialSection,health,onShareWorkout}){
  const { s } = useWorkoutTheme();

  const [tab,setTab]=useState(initialSection||'Overview');
  const [exerciseId,setExerciseId]=useState('');
  const index=useMemo(()=>W.indexHistory(user.history),[user.history]);
  const records=useMemo(()=>W.records(index),[index]);
  function openPerformance(id){setExerciseId(id);setTab('Strength');}
  const shared={user,date,update,index,records,openExercise,openPerformance};
  return <Enter>
    <Text accessibilityRole="header" style={s.title}>Progress</Text>
    <SectionTabs label="Progress sections" items={routes} selected={tab} onChange={setTab}/>
    {tab==='Overview'&&<Overview {...shared} go={setTab} />}
    {tab==='Body'&&<BodyTracker {...shared} />}
    {tab==='Strength'&&<Performance key={exerciseId||'performance'} {...shared} initialId={exerciseId} />}
    {tab==='Muscles'&&<MuscleLab {...shared} />}
    {tab==='Workouts'&&<TrainingHistory {...shared} onShareWorkout={onShareWorkout} />}
    {tab==='Photos'&&<PhotoStudio {...shared} />}
    {tab==='Calendar'&&<ActivityCalendar {...shared} />}
    {tab==='Recovery'&&<RecoveryLab {...shared} openTrain={openTrain} health={health} />}
    {tab==='Reports'&&<ReportLab {...shared} />}
    {tab==='Skills'&&<Skills {...shared} />}
  </Enter>;
}

const layout=StyleSheet.create({
  preview:{width:86,height:104,borderRadius:9,backgroundColor:palette.bg},
});
