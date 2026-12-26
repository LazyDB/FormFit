import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from '../design/Text';
import { useWorkoutTheme, Button, Field, Sheet, s } from '../workouts/ui';
const M=require('./measurements');
const D=require('../nutrition/diary');

export function RangeControl({date,range,setRange,options=[7,30,90,0]}){
  const { s } = useWorkoutTheme();

  const [custom,setCustom]=useState(false);
  const [start,setStart]=useState('');
  const [end,setEnd]=useState('');
  const [error,setError]=useState('');
  return <>
    <View style={s.wrap}>
      {options.map(days=><Button key={days} compact label={days?`${days} days`:'All time'}
        selected={range.days===days&&range.end===date} onPress={()=>setRange({...M.windowFor(date,days),days})} />)}
      <Button compact label="Custom" selected={range.days==null} onPress={()=>{setStart(range.start||M.windowFor(date,30).start);setEnd(range.end);setError('');setCustom(true);}} />
    </View>
    <Text style={s.muted}>{range.start||'Earliest record'} to {range.end}</Text>
    {custom&&<Sheet title="Custom date range" close={()=>setCustom(false)}>
      <Field label="Start date (YYYY-MM-DD)" value={start} onChange={setStart} />
      <Field label="End date (YYYY-MM-DD)" value={end} onChange={setEnd} />
      {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
      <Button primary label="Apply date range" onPress={()=>{
        if(!D.validDate(start)||!D.validDate(end)||start>end||end>date) return setError('Enter a valid starting date and an ending date up to the selected day.');
        setRange({start,end});setCustom(false);
      }} />
    </Sheet>}
  </>;
}

export function Stat({label,value,detail}){
  const { s } = useWorkoutTheme();

  return <View style={[s.flex,{minWidth:92,gap:3}]}>
    <Text style={s.kicker}>{label.toUpperCase()}</Text><Text style={s.heading}>{value}</Text>
    {!!detail&&<Text style={s.muted}>{detail}</Text>}
  </View>;
}
