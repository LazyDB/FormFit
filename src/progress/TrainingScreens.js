import React,{useMemo,useState} from 'react';
import { Alert, FlatList, Modal, View } from 'react-native';
import { Text } from '../design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWorkoutTheme, Button,Field,Sheet,feedback,palette,s } from '../workouts/ui';
import { Distribution,MuscleFigures,TrendChart } from './Visuals';
import { RangeControl,Stat } from './controls';

const E=require('../engine');
const L=require('../exercises/library');
const V=require('../workouts/model');
const D=require('../nutrition/diary');
const M=require('./measurements');
const W=require('./training');
const R=require('./recovery');
const P=require('./reports');

const formatStat=W.formatStat;
function setText(row,units) {
  const {movement,set}=row;
  const unit=movement?.kind||'units';
  const load=movement&&E.usesExternalLoad(movement)&&M.has(set.weight)?
    `${formatStat(Number(set.weight),'load',units)}${movement.id==='pullup'?' assistance':''} × `:'';
  return `${load}${set.reps} ${unit} · ${set.type||'Working'}${M.has(set.distance)?` · ${formatStat(Number(set.distance),'distance',units)}`:''}${M.has(set.rpe)?` · RPE ${set.rpe}`:''}${M.has(set.rir)?` · RIR ${set.rir}`:''}`;
}

function ExercisePicker({user,index,close,open,onFavourite}){
  const { s } = useWorkoutTheme();

  const [query,setQuery]=useState('');
  const [view,setView]=useState('Logged');
  const list=useMemo(()=>{
    const source=L.searchExercises({query,view:view==='Favourites'?'saved':'all',saved:user.saved||[]});
    return view==='Logged'?source.filter(item=>index.byExercise.has(item.id)):source;
  },[query,view,user.saved,index]);
  return <Modal visible onRequestClose={close} presentationStyle="fullScreen">
    <SafeAreaView style={s.full}>
      <View style={s.sheetHeader}><Text style={[s.heading,s.flex]} accessibilityRole="header">Find exercise analytics</Text>
        <Button compact icon="close" accessibilityLabel="Close exercise search" onPress={close} /></View>
      <FlatList data={list} keyExtractor={item=>item.id} keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}
        ListHeaderComponent={<View style={s.stack}><Field label="Search exercise or muscle" value={query} onChange={setQuery} />
          <View style={s.wrap}>{['Logged','Favourites','All'].map(option=><Button compact key={option} label={option} selected={view===option} onPress={()=>setView(option)} />)}</View>
        </View>}
        ListEmptyComponent={<Text style={s.muted}>No exercises in this view.</Text>}
        renderItem={({item})=><View style={s.row}>
          <View style={s.flex}><Button label={item.name} onPress={()=>open(item.id)} /></View>
          <Button compact icon={user.saved?.includes(item.id)?'bookmark':'bookmark-outline'} accessibilityLabel={`Favourite ${item.name}`}
            selected={!!user.saved?.includes(item.id)} onPress={()=>onFavourite(item.id)} />
        </View>} />
    </SafeAreaView>
  </Modal>;
}

export function Performance({user,date,index,records,update,openExercise,initialId}){
  const { s } = useWorkoutTheme();

  const units=P.preferences(user).units||'metric';
  const [select,setSelect]=useState(false);
  const [id,setId]=useState(initialId||index.byExercise.keys().next().value||'');
  const [metric,setMetric]=useState('');
  const [limit,setLimit]=useState(5);
  const [detail,setDetail]=useState(null);
  const [range,setRange]=useState(()=>({...M.windowFor(date,90),days:90}));
  const movement=E.exercise(id);
  const history=useMemo(()=>M.between(W.performances(index,id),range),[index,id,range]);
  const options=Object.keys(history[0]?.stats||{});
  const key=options.includes(metric)?metric:options[0];
  const data=useMemo(()=>history.flatMap(item=>item.stats[key]==null?[]:[{id:item.id,date:item.date,value:item.stats[key]}]),[history,key]);
  const relevant=records.filter(item=>item.exercise===id&&(!range.start||item.date>=range.start)&&item.date<=range.end);
  const recent=history.filter(item=>item.stats[key]!=null);
  const prior=recent.at(-2),last=recent.at(-1);
  const best=data.reduce((best,item)=>best==null?item.value:key==='assistance'?Math.min(best,item.value):Math.max(best,item.value),null);
  return <View style={s.stack}>
    <Text style={s.title}>Strength and performance</Text>
    <View style={s.wrap}><Button primary label="Find exercise" icon="search-outline" onPress={()=>setSelect(true)} />
      {!!movement&&<Button compact label="Open guide" icon="book-outline" onPress={()=>openExercise(id)} />}</View>
    <RangeControl date={date} range={range} setRange={setRange} />
    {movement?<View style={s.panel}><View style={s.row}><View style={s.flex}>
      <Text style={s.heading}>{movement.name}</Text><Text style={s.muted}>{movement.equipment} · {movement.kind}</Text>
    </View><Button compact icon={user.saved?.includes(id)?'bookmark':'bookmark-outline'} accessibilityLabel="Toggle favourite analytics"
      selected={!!user.saved?.includes(id)} onPress={()=>update(current=>L.toggleFavourite(current,id))} /></View>
      <View style={s.wrap}>{options.map(option=><Button compact key={option} label={W.statsLabels[option]} selected={key===option} onPress={()=>setMetric(option)} />)}</View>
      <TrendChart key={`${id}-${key}`} points={data} format={value=>formatStat(value,key,units)} kind={key==='volume'?'bar':'area'} title={W.statsLabels[key]} />
      {!!last&&<View style={s.wrap}><Stat label="Best in range" value={formatStat(best,key,units)} />
        <Stat label="Previous session" value={formatStat(prior?.stats[key],key,units)} detail={prior?.date} /></View>}
      {key==='estimate'&&<Text style={s.muted}>Epley estimates use logged loads for 2–10 reps with RIR 0–2 or RPE 8+. Use comparable sets. A maximum-effort test is unnecessary.</Text>}
      {key==='assistance'&&<Text style={s.muted}>A lower assistance setting represents less help on the same machine.</Text>}
    </View>:<View style={s.panel}><Text style={s.body}>Save a workout or select an exercise to begin.</Text></View>}
    {!!relevant.length&&<View style={s.panel}><Text style={s.heading}>Record history</Text>
      {relevant.slice(0,8).map(record=><Text key={record.id} style={s.body}>{record.date} · {record.label} · {formatStat(record.value,record.key,units)}</Text>)}
    </View>}
    {history.length>0&&<Text style={s.heading}>Historical sets</Text>}
    {[...history].reverse().slice(0,limit).map(item=><View key={item.id} style={s.row}>
      <View style={s.flex}><Text style={s.body}>{item.name}</Text><Text style={s.muted}>{item.date} · {item.rows.length} completed sets</Text></View>
      <Button compact label="View sets" onPress={()=>setDetail(item)} /></View>)}
    {history.length>limit&&<Button compact label="Show more sessions" onPress={()=>setLimit(value=>value+5)} />}
    {select&&<ExercisePicker user={user} index={index} close={()=>setSelect(false)} onFavourite={value=>update(current=>L.toggleFavourite(current,value))}
      open={value=>{setId(value);setMetric('');setLimit(5);setSelect(false);}} />}
    {!!detail&&<Sheet title={detail.name} close={()=>setDetail(null)}>
      <Text style={s.muted}>{detail.date}</Text>{detail.rows.map((row,i)=><Text style={s.body} key={row.set.id||i}>{i+1}. {setText(row,units)}</Text>)}
    </Sheet>}
  </View>;
}

export function MuscleLab({user,index,date,openExercise,openPerformance}){
  const { s, palette } = useWorkoutTheme();

  const units=P.preferences(user).units||'metric';
  const [mode,setMode]=useState('Working sets');
  const [selected,setSelected]=useState('');
  const [windowDays,setWindowDays]=useState(7);
  const range=useMemo(()=>M.windowFor(date,windowDays),[date,windowDays]);
  const data=useMemo(()=>W.muscleMap(index.sessions,range),[index,range]);
  const soreness=R.recoveryDay(E.getDay(user,date)).soreness||{};
  const options=['Working sets','Training days','Recent history','Volume','Soreness','Days since'];
  function val(item){
    if(mode==='Training days')return item.days.size||null;
    if(mode==='Recent history')return item.sessions.size||null;
    if(mode==='Volume')return item.volumeRows?item.volume:null;
    if(mode==='Soreness')return soreness[item.id]??null;
    if(mode==='Days since')return item.last?M.daySpan(item.last,date):null;
    return item.sets||null;
  }
  const annotated=Object.values(data).map(item=>({...item,value:val(item)}));
  const max=Math.max(1,...annotated.map(item=>item.value||0));
  const colors=Object.fromEntries(annotated.map(item=>[item.id,{
    color:item.value==null?'#30475B':mode==='Soreness'?'#F6BD71':mode==='Days since'?palette.aqua:palette.volt,
    opacity:item.value==null?0.6:0.22+Math.min(1,mode==='Days since'?1/(1+item.value/7):item.value/max)*0.78,
  }]));
  const display=item=>item.value==null?'—':mode==='Volume'?formatStat(item.value,'volume',units):mode==='Soreness'?`${item.value}/3`:
    mode==='Days since'?`${item.value} d`:M.round(item.value);
  const detail=selected?data[selected]:null;
  const recent=detail?[...detail.exercises.values()].sort((a,b)=>b.last.localeCompare(a.last)):[];
  const suggested=detail?L.searchExercises().filter(exercise=>(W.contributionIndex.get(exercise.id)||[]).some(item=>item.id===selected&&item.role==='primary')).slice(0,5):[];
  const open=id=>{feedback();setSelected(id);};
  return <View style={s.stack}>
    <Text style={s.title}>Muscle map</Text>
    <View style={s.wrap}>{options.map(option=><Button key={option} compact label={option} selected={mode===option} onPress={()=>setMode(option)} />)}</View>
    <View style={s.wrap}>{[7,30].map(days=><Button compact key={days} label={`${days} days`} selected={days===windowDays} onPress={()=>setWindowDays(days)} />)}</View>
    <View style={s.panel}><MuscleFigures data={colors} onSelect={open} />
      <Text style={s.muted}>{mode==='Soreness'?`User check-in on ${date}. Values range from 0 to 3.`:
        'Completed strength sets only. Primary regions share 1 set credit; secondary regions share 0.5. These are exercise classifications.'}</Text></View>
    <View style={s.wrap}>{annotated.map(item=><Button key={item.id} compact label={`${W.regionNames[item.id]} · ${display(item)}`} onPress={()=>open(item.id)} />)}</View>
    {detail&&<Sheet bottom title={W.regionNames[selected]} close={()=>setSelected('')}>
      <View style={s.wrap}><Stat label="Set credit" value={M.round(detail.sets)} /><Stat label="Training days" value={detail.days.size} />
        <Stat label="Last trained" value={detail.last||'—'} /></View>
      <Text style={s.muted}>{detail.volumeRows?formatStat(detail.volume,'volume',units):'No applicable volume'} · {detail.sessions.size} sessions in range</Text>
      <Text style={s.heading}>Recent exercises</Text>
      {recent.length?recent.slice(0,8).map(item=><View key={item.id} style={s.panel}><Text style={s.body}>{E.exercise(item.id)?.name||item.id}</Text>
        <Text style={s.muted}>{item.role} · {item.sets} working sets · {item.last}</Text>
        <Button compact label="See performance history" onPress={()=>{setSelected('');openPerformance(item.id);}} /></View>):<Text style={s.muted}>No completed sets for this region in this range.</Text>}
      <Text style={s.heading}>Related exercises</Text>
      {suggested.map(item=><Button compact label={item.name} key={item.id} onPress={()=>{setSelected('');openExercise(item.id);}} />)}
    </Sheet>}
  </View>;
}

function HistoricalSetEditor({item,sessionId,index,movement,update,close}){
  const { s } = useWorkoutTheme();

  const [values,setValues]=useState(item);
  const [error,setError]=useState('');
  const patch=(key,value)=>setValues(current=>({...current,[key]:value}));
  const fields=[['reps',movement.kind],...(E.usesExternalLoad(movement)?[['weight',movement.id==='pullup'?'Assistance kg':'Weight kg']]:[]),
    ...(movement.kind!=='reps'?[['distance','Distance km (optional)']]:[]),['rpe','RPE'],['rir','RIR']];
  return <Sheet title="Edit logged set" close={close}>
    <View style={s.wrap}>{fields.map(([key,label])=><Field key={key} label={label} number value={values[key]} onChange={value=>patch(key,value)} />)}</View>
    <View style={s.wrap}>{V.types.map(type=><Button compact key={type} label={type} selected={values.type===type} onPress={()=>patch('type',type)} />)}</View>
    <Button compact label="Count as completed" selected={!!values.done} onPress={()=>patch('done',!values.done)} />
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    <Button primary label="Save set and recalculate"  onPress={()=>{
      const problem=values.done?V.validateSet(movement,values):'';
      if(problem)return setError(problem);
      update(current=>W.editHistoricalSet(current,sessionId,index,item.id,values));feedback(true);close();
    }} />
    <Button danger label="Remove set from analytics" onPress={()=>Alert.alert('Remove this set?', 'Its entered values stay in the workout, and it no longer counts as completed.',[
      {text:'Cancel'},{text:'Remove',style:'destructive',onPress:()=>{update(current=>W.editHistoricalSet(current,sessionId,index,item.id,{done:false}));close();}},
    ])} />
  </Sheet>;
}

export function TrainingHistory({user,index,date,update,onShareWorkout}){
  const { s } = useWorkoutTheme();

  const units=P.preferences(user).units||'metric';
  const [range,setRange]=useState(()=>({...M.windowFor(date,30),days:30}));
  const [routine,setRoutine]=useState('');
  const [limit,setLimit]=useState(7);
  const [opened,setOpened]=useState(null);
  const [edit,setEdit]=useState(null);
  const [newDate,setNewDate]=useState('');
  const [note,setNote]=useState('');
  const [error,setError]=useState('');
  const names=[...new Map(index.sessions.map(item=>[item.routineId||item.name,item.name])).entries()];
  const matches=item=>!routine||(item.routineId||item.name)===routine;
  const rows=useMemo(()=>M.between(index.sessions,range).filter(matches),[index,range,routine]);
  const summary=W.summary(rows);
  const prior=M.previousWindow(range);
  const previous=prior?W.summary(M.between(index.sessions,prior).filter(matches)):null;
  const session=user.history.find(item=>item.id===opened);
  const distribution=Object.entries(summary.exercises).map(([id,value])=>({id,label:E.exercise(id)?.name||id,value})).sort((a,b)=>b.value-a.value).slice(0,6);
  const timeline=rows.map(item=>({id:item.id,date:item.date,value:item.rows.filter(row=>row.working).length}));
  return <View style={s.stack}>
    <Text style={s.title}>Workout history</Text>
    <RangeControl date={date} range={range} setRange={setRange} />
    <View style={s.wrap}><Button compact label="All routines" selected={!routine} onPress={()=>setRoutine('')} />
      {names.slice(-12).map(([id,name])=><Button compact key={id} label={name} selected={routine===id} onPress={()=>setRoutine(id)} />)}</View>
    <View style={s.panel}>
      <View style={s.wrap}><Stat label="Workouts" value={summary.workouts} detail={`${summary.dayCount} days`} />
        <Stat label="Working sets" value={summary.working} detail={`${summary.warmup} warm-up`} />
        <Stat label="Training time" value={summary.durationRows?`${Math.round(summary.duration/60000)} min`:'—'} detail={summary.durationRows?`${M.round(summary.duration/60000/summary.durationRows)} min avg`:undefined} />
        <Stat label="Working volume" value={summary.volumeRows?formatStat(summary.volume,'volume',units):'—'} />
      </View>
      {summary.effort!=null&&<Text style={s.muted}>Average recorded RPE {M.round(summary.effort)} · {summary.effortRows} working sets with RPE</Text>}
      {!!previous&&<Text style={s.muted}>Previous equal-length period · {previous.workouts} workouts · {previous.working} working sets</Text>}
      <TrendChart points={timeline} kind="bar" title="Working sets per session" format={value=>`${value} working sets`} />
    </View>
    <View style={s.panel}><Text style={s.heading}>Exercise distribution</Text><Distribution items={distribution} format={value=>`${value} sets`} /></View>
    {rows.slice().reverse().slice(0,limit).map(item=><View style={s.panel} key={item.id}>
      <Text style={s.heading}>{item.name}</Text><Text style={s.muted}>{item.date} · {item.rows.length} completed sets</Text>
      <View style={s.wrap}>
        <Button compact label={opened===item.id?'Hide details':'View and edit'} onPress={()=>{
          setOpened(opened===item.id?null:item.id);setNewDate(item.date);setNote(item.note||'');setError('');
        }} />
        {!!onShareWorkout&&<Button compact label="Share workout" icon="share-outline" onPress={()=>onShareWorkout(item.id)}/>}
        <Button compact label="Delete workout" danger onPress={()=>Alert.alert('Delete workout?', 'Personal records will be recalculated.',[
          {text:'Cancel'},{text:'Delete',style:'destructive',onPress:()=>{update(current=>({...current,history:current.history.filter(value=>value.id!==item.id)}));setOpened(null);}},
        ])} />
      </View>
      {session?.id===item.id&&<View style={s.stack}>
        <Field label="Workout date (YYYY-MM-DD)" value={newDate} onChange={setNewDate} />
        <Field label="Session notes" multiline maxLength={1500} value={note} onChange={setNote} />
        {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
        <Button compact label="Save workout details" onPress={()=>{
          if(!D.validDate(newDate)||newDate>E.dateKey())return setError('Choose a valid date up to today.');
          update(current=>W.editHistoricalWorkout(current,item.id,old=>({...old,date:newDate,note:note.trim()})));
          feedback(true);setError('');
        }} />
        {session.entries.map((entry,index)=>{
          const movement=E.exercise(entry.id);
          return <View style={s.rule} key={entry.entryId||`${entry.id}-${index}`}><Text style={s.heading}>{movement?.name||entry.id}</Text>
            {entry.sets.map((set,setIndex)=><View style={s.row} key={set.id||setIndex}>
              <Text style={[s.body,s.flex]}>{set.done?'Completed':'Incomplete'} · {setText({movement,set},units)}</Text>
              {!!movement&&<Button compact icon="create-outline" accessibilityLabel={`Edit set ${setIndex+1}`} onPress={()=>setEdit({set,index,movement,sessionId:session.id})} />}
            </View>)}</View>;
        })}
      </View>}
    </View>)}
    {rows.length>limit&&<Button compact label="Show older workouts" onPress={()=>setLimit(value=>value+7)} />}
    {edit&&<HistoricalSetEditor item={edit.set} index={edit.index} movement={edit.movement} sessionId={edit.sessionId} update={update} close={()=>setEdit(null)} />}
  </View>;
}
