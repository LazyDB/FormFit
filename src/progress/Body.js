import React,{useMemo,useState} from 'react';
import { Alert, View } from 'react-native';
import { Text } from '../design/Text';
import { useWorkoutTheme, Button,Field,Sheet,feedback,s } from '../workouts/ui';
import { MeasurementIllustration,TrendChart } from './Visuals';
import { RangeControl,Stat } from './controls';

const E=require('../engine');
const M=require('./measurements');
const R=require('./reports');
const changeText=(id,value,units)=>value==null?'Need two comparable periods':`${value>0?'+':''}${M.format(id,value,units)}`;

export function MeasurementEditor({user,date,record,close,update,onSave}){
  const { s } = useWorkoutTheme();

  const preferences=R.preferences(user);
  const system=preferences.units || 'metric';
  const [showAll,setShowAll]=useState(false);
  const [values,setValues]=useState(()=>Object.fromEntries(M.fields.filter(field=>M.has(record?.[field.id])).map(field=>
    [field.id,String(M.round(M.displayValue(field.id,Number(record[field.id]),system),3))])));
  const [when,setWhen]=useState(record?.date || date);
  const [time,setTime]=useState(record?.time || (record? '':new Date().toTimeString().slice(0,5)));
  const [notes,setNotes]=useState(record?.notes || '');
  const [guide,setGuide]=useState('');
  const [error,setError]=useState('');
  const tracked=preferences.tracked || M.defaults;
  const candidates=M.fields.filter(field=>showAll || tracked.includes(field.id) || M.has(record?.[field.id]) || M.has(values[field.id]));
  return <Sheet title={record?'Edit measurements':'Log measurements'} close={close}>
    <View style={s.wrap}><Field label="Date (YYYY-MM-DD)" value={when} onChange={setWhen} /><Field label="Time (HH:MM, optional)" value={time} onChange={setTime} /></View>
    <Button compact label={showAll?'Show tracked measurements':'Show all measurements'} onPress={()=>setShowAll(value=>!value)} />
    {candidates.map(field=><View key={field.id} style={s.stack}>
      <View style={s.row}><Field label={`${field.label} (${M.units(field.id,system)})`} value={values[field.id]} number onChange={value=>setValues(current=>({...current,[field.id]:value}))} />
        <Button compact icon="information-circle-outline" accessibilityLabel={`Measurement guide for ${field.label}`} selected={guide===field.id} onPress={()=>setGuide(guide===field.id?'':field.id)} /></View>
      {guide===field.id&&<View style={s.panel}><View style={s.wrap}><MeasurementIllustration id={field.id} />
        <Text style={[s.body,s.flex,{minWidth:130}]}>{field.guidance}</Text></View></View>}
    </View>)}
    <Field label="Measurement notes" multiline maxLength={1500} value={notes} onChange={setNotes} />
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    <Button primary label="Save measurement" onPress={()=>{
      const result=M.normalizeDraft({date:when,time,notes,values},system,E.dateKey());
      if(result.error)return setError(result.error);
      update(current=>M.saveMeasurement(current,record?.id,result.value));
      feedback(true);onSave?.();close();
    }} />
  </Sheet>;
}

export function BodyTracker({user,date,update}){
  const { s } = useWorkoutTheme();

  const prefs=R.preferences(user);
  const system=prefs.units||'metric';
  const [metric,setMetric]=useState('weight');
  const [editor,setEditor]=useState(null);
  const [settings,setSettings]=useState(false);
  const [compare,setCompare]=useState(false);
  const [range,setRange]=useState(()=>({...M.windowFor(date,30),days:30}));
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [limit,setLimit]=useState(8);
  const [goal,setGoal]=useState(prefs.weightGoal==null?'':String(M.round(M.displayValue('weight',prefs.weightGoal,system),2)));
  const [reminder,setReminder]=useState(String(prefs.reminderDays||''));
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  const records=user.measurements||[];
  const all=useMemo(()=>M.series(records,metric),[records,metric]);
  const points=useMemo(()=>M.between(all,range),[all,range]);
  const smooth=useMemo(()=>metric==='weight'?M.between(M.movingAverage(all),range):[],[all,metric,range]);
  const week=metric==='weight'?M.periodChange(all,date,7):null;
  const month=metric==='weight'?M.periodChange(all,date,30):null;
  const last=all.filter(item=>item.date<=range.end).at(-1);
  const baseline=all[0];
  const available=M.fields.filter(field=>(prefs.tracked||M.defaults).includes(field.id)||records.some(record=>M.has(record[field.id])));
  const diff=M.selectedChange(all,from,to);
  const tracked=prefs.tracked||M.defaults;
  const reminderDue=prefs.reminderDays && (!records.length || M.daySpan(M.order(records).at(-1).date,date)>=prefs.reminderDays);
  const patch=values=>update(current=>R.updatePrefs(current,values));
  return <View style={s.stack}>
    <Text style={s.title}>Body measurements</Text>
    <View style={s.wrap}><Button primary label="Log measurements" icon="add" onPress={()=>setEditor({})} />
      <Button compact label="Tracking settings" icon="options-outline" onPress={()=>{setError('');setSettings(true);}} /></View>
    {!!success&&<Text accessibilityLiveRegion="polite" style={s.muted}>{success}</Text>}
    {!!reminderDue&&<Text style={s.muted}>A measurement check-in is due based on your in-app reminder.</Text>}
    <View style={s.wrap}>{available.map(field=><Button compact key={field.id} label={field.label} selected={metric===field.id} onPress={()=>setMetric(field.id)} />)}</View>
    <RangeControl date={date} range={range} setRange={setRange} />
    <View style={s.panel}><Text style={s.heading}>{M.byId.get(metric)?.label}</Text>
      <TrendChart key={metric} points={points} overlay={smooth} format={value=>M.format(metric,value,system)} title={M.byId.get(metric)?.label} maxGap={14} />
      {metric==='weight'&&<Text style={s.muted}>Solid marks show recorded readings. The dashed 7-day average uses recorded days only and needs at least two readings.</Text>}
    </View>
    <View style={s.panel}>
      <View style={s.wrap}>
        <Stat label="Latest" value={M.format(metric,last?.value,system)} detail={last?.date} />
        <Stat label="From baseline" value={last&&baseline&&last.date!==baseline.date?changeText(metric,last.value-baseline.value,system):'—'} detail={baseline?.date} />
      </View>
      {metric==='weight'&&<>
        <Text style={s.body}>7-day change · {changeText(metric,week?.difference,system)}</Text>
        <Text style={s.body}>30-day change · {changeText(metric,month?.difference,system)}</Text>
        <Text style={s.muted}>{month?Math.abs(month.difference)<0.2?'Monthly direction · broadly stable':month.difference>0?
          'Monthly direction · increasing':'Monthly direction · decreasing':'Monthly direction needs more readings.'}</Text>
        {prefs.weightGoal!=null&&<Text style={s.body}>Your weight goal · {M.format('weight',prefs.weightGoal,system)}</Text>}
      </>}
      <Button compact label="Compare dates" disabled={all.length<2} onPress={()=>{setFrom(points[0]?.date||all[0].date);setTo(points.at(-1)?.date||all.at(-1).date);setCompare(true);}} />
    </View>
    <Text style={s.heading}>Measurement history</Text>
    {!records.length&&<Text style={s.muted}>You haven’t added any measurements.</Text>}
    {M.order(records).reverse().slice(0,limit).map(item=><View style={s.panel} key={item.id}>
      <Text style={s.heading}>{item.date}{item.time?` · ${item.time}`:''}</Text>
      <Text style={s.body}>{M.fields.filter(field=>M.has(item[field.id])).map(field=>`${field.label} ${M.format(field.id,item[field.id],system)}`).join(' · ')}</Text>
      {!!item.notes&&<Text style={s.muted}>{item.notes}</Text>}
      <View style={s.wrap}><Button compact label="Edit" onPress={()=>setEditor(item)} />
        <Button compact label="Delete" danger onPress={()=>Alert.alert('Delete measurement?',item.date,[{text:'Cancel'},{text:'Delete',style:'destructive',onPress:()=>{
          update(current=>M.deleteMeasurement(current,item.id));setSuccess('Measurement deleted.');
        }}])} /></View>
    </View>)}
    {records.length>limit&&<Button compact label="Show older measurements" onPress={()=>setLimit(value=>value+8)} />}
    {!!editor&&<MeasurementEditor user={user} date={date} record={editor.id?editor:null} update={update} close={()=>setEditor(null)} onSave={()=>setSuccess('Measurement saved.')} />}
    {settings&&<Sheet title="Measurement settings" close={()=>setSettings(false)}>
      <Text style={s.heading}>Units</Text><View style={s.wrap}>{['metric','imperial'].map(value=><Button key={value} compact label={value} selected={system===value} onPress={()=>{
        const parsed=M.number(goal);
        if(parsed!=null && value!==system){
          const base=M.normalizeDraft({date,values:{weight:goal}},system,E.dateKey()).value?.weight;
          if(base!=null)setGoal(String(M.round(M.displayValue('weight',base,value),2)));
        }
        patch({units:value});
      }} />)}</View>
      <Text style={s.heading}>Tracked measurements</Text>
      <View style={s.wrap}>{M.fields.filter(field=>!['arms','thighs'].includes(field.id)).map(field=><Button compact key={field.id} label={field.label} selected={tracked.includes(field.id)}
        onPress={()=>update(current=>{
          const ids=R.preferences(current).tracked||M.defaults;
          return R.updatePrefs(current,{tracked:ids.includes(field.id)?ids.filter(id=>id!==field.id):[...ids,field.id]});
        })} />)}</View>
      <Field label={`Optional weight goal (${M.units('weight',system)})`} value={goal} number onChange={setGoal} />
      <Field label="Remind in Progress every N days (optional)" value={reminder} number onChange={setReminder} />
      <Text style={s.muted}>Reminders appear in Progress. They do not send system notifications.</Text>
      {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
      <Button primary label="Save goal and reminder" onPress={()=>{
        let weightGoal=null;
        if(goal!==''){
          const result=M.normalizeDraft({date,values:{weight:goal}},system,E.dateKey());
          if(result.error)return setError(result.error);
          weightGoal=result.value.weight;
        }
        const days=M.number(reminder);
        if(reminder!==''&&(!Number.isInteger(days)||days<1||days>365))return setError('Choose between 1 and 365 days.');
        patch({weightGoal,reminderDays:reminder===''?null:days});setSettings(false);
      }} />
    </Sheet>}
    {compare&&<Sheet title="Compare measurements" close={()=>setCompare(false)}>
      <Text style={s.muted}>Enter two dates with a recorded {M.byId.get(metric)?.label.toLowerCase()} value.</Text>
      <Field label="From (YYYY-MM-DD)" value={from} onChange={setFrom} />
      <Field label="To (YYYY-MM-DD)" value={to} onChange={setTo} />
      <Text style={s.heading}>{diff==null?'Both dates need a recorded value.':changeText(metric,diff,system)}</Text>
    </Sheet>}
  </View>;
}
