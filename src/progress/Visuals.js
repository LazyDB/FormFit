import React, { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { useWorkoutTheme, Button, feedback, palette, s } from '../workouts/ui';

const M=require('./measurements');
const W=require('./training');

const outline='M50 25 C41 24 38 18 38 12 C38 4 43 1 50 1 C57 1 62 4 62 12 C62 18 59 24 50 25 L55 26 L55 33 L69 37 Q79 39 80 52 L86 82 L96 107 L91 115 L83 113 L74 90 L67 66 L64 88 L69 111 L65 141 L61 158 L64 185 L66 198 L54 198 L51 167 L50 144 L49 167 L46 198 L34 198 L36 185 L39 158 L35 141 L31 111 L36 88 L33 66 L26 90 L17 113 L9 115 L4 107 L14 82 L20 52 Q21 39 31 37 L45 33 L45 26 Z';
const pair=(path)=>[path];
const front={
  chest:pair('M33 42 Q42 40 48 45 L48 59 Q37 63 30 55 Z'),
  frontDelts:pair('M31 38 Q24 39 22 50 L28 54 L34 42 Z'),
  sideDelts:pair('M22 48 L18 60 L24 63 L29 54 Z'),
  biceps:pair('M26 54 L20 62 L17 75 L23 78 L30 64 Z'),
  forearms:pair('M17 78 L23 80 L18 94 L13 104 L8 102 Z'),
  abs:pair('M44 62 L49 60 L49 88 L43 94 L41 80 Z'),
  obliques:pair('M33 59 L41 64 L39 78 L42 88 L36 91 Z'),
  hipFlexors:pair('M36 92 L43 89 L49 96 L46 106 L35 100 Z'),
  quads:pair('M34 104 L45 108 L44 138 L39 149 L36 139 Z'),
  adductors:pair('M46 110 L49 107 L48 142 L44 150 L45 133 Z'),
  shins:pair('M39 155 L45 155 L44 181 L39 187 L37 181 Z'),
};
const back={
  traps:pair('M45 30 L49 30 L49 62 L44 56 L36 42 Z'),
  upperBack:pair('M35 43 L43 54 L49 65 L46 70 L35 62 L29 53 Z'),
  lats:pair('M28 57 L37 66 L46 73 L44 84 L37 88 L33 84 Z'),
  rearDelts:pair('M30 38 L36 42 L28 54 L21 49 L25 41 Z'),
  sideDelts:pair('M22 48 L18 60 L24 63 L28 54 Z'),
  triceps:pair('M27 55 L30 60 L24 77 L16 76 L19 63 Z'),
  forearms:front.forearms,
  lowerBack:pair('M46 72 L49 74 L49 91 L43 94 L40 87 Z'),
  glutes:pair('M37 90 L48 95 L49 106 L43 113 L34 108 L32 102 Z'),
  hamstrings:pair('M34 111 L43 114 L47 110 L45 137 L41 150 L37 143 Z'),
  calves:pair('M39 152 L45 154 L45 175 L41 182 L37 170 Z'),
};
const sites={neck:[28,30,72,30],shoulders:[17,43,83,43],chest:[24,54,76,54],waist:[30,77,70,77],
  abdomen:[29,87,71,87],hips:[27,104,73,104],leftArm:[68,67,86,67],rightArm:[14,67,32,67],
  leftForearm:[77,90,91,90],rightForearm:[9,90,23,90],leftThigh:[52,129,70,129],rightThigh:[30,129,48,129],
  leftCalf:[53,170,65,170],rightCalf:[35,170,47,170],arms:[14,67,86,67],thighs:[30,129,70,129]};

export const MeasurementIllustration=memo(function MeasurementIllustration({id}){
  const { palette } = useWorkoutTheme();

  const point=sites[id];
  if(!point)return null;
  return <View accessible accessibilityRole="image" accessibilityLabel={`Illustration showing where to measure ${M.byId.get(id)?.label}`}>
    <Svg width={112} height={150} viewBox="0 0 100 200">
      <Path d={outline} fill="#273D52" stroke="#47647C" strokeWidth={1} />
      <Line x1={point[0]} y1={point[1]} x2={point[2]} y2={point[3]} stroke={palette.volt} strokeWidth={3} strokeDasharray="4 2" />
    </Svg>
  </View>;
});

function Figure({ side,data,onSelect }) {
  const { s } = useWorkoutTheme();

  const paths=side==='Front'?front:back;
  return <View style={styles.figure}>
    <Svg width="100%" height={245} viewBox="0 0 100 200">
      <Path d={outline} fill="#162635" stroke="#51657A" strokeWidth={1} />
      {Object.entries(paths).flatMap(([id,segments])=>segments.flatMap((path,index)=>[false,true].map(mirror=>
        <Path key={`${id}-${index}-${mirror}`} d={path} transform={mirror?'translate(100 0) scale(-1 1)':undefined}
          fill={data[id]?.color||'#30475B'} fillOpacity={data[id]?.opacity??0.6} stroke="#111B28" strokeWidth={0.65} onPress={()=>onSelect(id)} />
      )))}
    </Svg>
    <Text style={s.muted}>{side}</Text>
  </View>;
}
export const MuscleFigures=memo(function MuscleFigures({data,onSelect}){
  return <View style={styles.figures}><Figure side="Front" data={data} onSelect={onSelect} /><Figure side="Back" data={data} onSelect={onSelect} /></View>;
});

export const TrendChart=memo(function TrendChart({points, overlay, format=String, kind='line', maxGap=Infinity, accent, title}){
  const { s, palette } = useWorkoutTheme();

  const [width,setWidth]=useState(1);
  const [selected,setSelected]=useState(null);
  const actual=useMemo(()=>points.filter(point=>Number.isFinite(point.value)).sort((a,b)=>a.date.localeCompare(b.date)),[points]);
  const data=useMemo(()=>M.sample(actual),[actual]);
  const smooth=useMemo(()=>M.sample((overlay||[]).filter(point=>Number.isFinite(point.value))),[overlay]);
  if(!data.length)return <View style={styles.empty}><Text style={s.body}>No recorded values in this range.</Text></View>;
  const start=actual[0].date, end=actual.at(-1).date;
  const span=M.daySpan(start,end);
  let min=Math.min(...data.map(point=>point.value),...smooth.map(point=>point.value));
  let max=Math.max(...data.map(point=>point.value),...smooth.map(point=>point.value));
  if(kind==='bar'){min=Math.min(0,min);max=Math.max(0,max);}
  const pad=Math.max((max-min)*0.12, min===max ? Math.max(Math.abs(max)*0.03,0.5) : 0.01);
  min-=pad; max+=pad;
  const x=point=>span===0?160:12+296*M.daySpan(start,point.date)/span;
  const y=point=>120-108*(point.value-min)/(max-min);
  function line(source) {
    return source.map((point,index)=>`${!index||M.daySpan(source[index-1].date,point.date)>maxGap?'M':'L'} ${x(point)} ${y(point)}`).join(' ');
  }
  const selectedPoint=actual.find(point=>(point.id||point.date)===selected)||actual.at(-1);
  const overlayPoint=(overlay||[]).find(point=>point.date===selectedPoint.date);
  const current=actual.indexOf(selectedPoint);
  function choose(index){
    const point=actual[Math.max(0,Math.min(actual.length-1,index))];
    setSelected(point.id||point.date);
  }
  function selectAt(location) {
    const fraction=Math.min(1,Math.max(0,(location/width*320-12)/296));
    let lo=0,hi=actual.length-1;
    while(lo<hi){const mid=Math.floor((lo+hi)/2);if(M.daySpan(start,actual[mid].date)<span*fraction)lo=mid+1;else hi=mid;}
    if(lo>0 && Math.abs(M.daySpan(start,actual[lo-1].date)-span*fraction)<Math.abs(M.daySpan(start,actual[lo].date)-span*fraction))lo--;
    choose(lo);feedback();
  }
  const baseline=y({value:min<0&&max>0?0:min});
  const area=kind==='area'&&data.length>1&&maxGap===Infinity?`${line(data)} L ${x(data.at(-1))} 120 L ${x(data[0])} 120 Z`:null;
  const color=accent ?? palette.accent;
  const ticks=[0,1/3,2/3,1];
  return <View style={s.stack}>
    <View style={styles.axes}>
      <View style={styles.axisLabels} accessible={false} importantForAccessibility="no-hide-descendants">
        {ticks.map(tick=><Text key={tick} style={[s.muted, styles.axisText]}>{format(Math.round((max-(max-min)*tick)*100)/100)}</Text>)}
      </View>
    <Pressable accessibilityRole="adjustable" accessibilityLabel={title||'Progress chart'} accessibilityValue={{text:`${selectedPoint.date}: ${format(selectedPoint.value)}`}}
      accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={event=>choose(current+(event.nativeEvent.actionName==='increment'?1:-1))}
      style={s.flex} onLayout={event=>setWidth(event.nativeEvent.layout.width)} onPress={event=>selectAt(event.nativeEvent.locationX)}>
      <View pointerEvents="none"><Svg width="100%" height={145} viewBox="0 0 320 130" preserveAspectRatio="none">
        {ticks.map(tick=><Line key={tick} x1={10} y1={12+108*tick} x2={310} y2={12+108*tick} stroke={palette.outline} strokeOpacity={.65} strokeWidth={0.6} />)}
        {!!area&&<Path d={area} fill={color} fillOpacity={0.10} />}
        {kind==='bar'?data.map((point,i)=>{
          const size=Math.max(2,Math.min(28,260/data.length));
          return <Rect key={`${point.id||point.date}-${i}`} x={x(point)-size/2} y={Math.min(y(point),baseline)} width={size}
            height={Math.max(1,Math.abs(baseline-y(point)))} fill={color} opacity={0.8} rx={2} />;
        }):<Path d={line(data)} stroke={color} strokeWidth={2.3} fill="none" />}
        {!!smooth.length&&<Path d={line(smooth)} stroke={palette.health} strokeDasharray="5 4" strokeWidth={2} fill="none" />}
        <Line x1={x(selectedPoint)} x2={x(selectedPoint)} y1={8} y2={122} stroke={palette.secondary} strokeWidth={0.8} opacity={0.5} />
        <Circle cx={x(selectedPoint)} cy={y(selectedPoint)} r={4.5} fill={palette.accent} stroke={palette.surface} strokeWidth={1.5} />
      </Svg></View>
    </Pressable>
    </View>
    <View style={s.row}><Text style={[s.muted,s.flex]}>{start}</Text>{end!==start&&<Text style={s.muted}>{end}</Text>}</View>
    <View style={s.row}><Button compact icon="chevron-back" accessibilityLabel="Previous recorded point" disabled={current===0} onPress={()=>choose(current-1)} />
      <View style={s.flex}><Text style={[s.heading, styles.numeric]}>{format(selectedPoint.value)}</Text><Text style={s.muted}>{selectedPoint.date}
        {overlayPoint?` · 7-day average ${format(overlayPoint.value)} (${overlayPoint.count} readings)`:''}</Text></View>
      <Button compact icon="chevron-forward" accessibilityLabel="Next recorded point" disabled={current>=actual.length-1} onPress={()=>choose(current+1)} /></View>
  </View>;
});

export function Distribution({items,format=String}){
  const { s, palette } = useWorkoutTheme();

  const max=Math.max(1,...items.map(item=>item.value));
  if(!items.length)return <Text style={s.muted}>No applicable activity recorded.</Text>;
  return <View style={s.stack}>{items.map(item=><View key={item.id} style={{gap:4}}>
    <View style={s.row}><Text style={[s.body,s.flex]}>{item.label}</Text><Text style={s.muted}>{format(item.value)}</Text></View>
    <View style={styles.track}><View style={{height:6,width:`${item.value/max*100}%`,borderRadius:3,backgroundColor:item.color||palette.aqua}} /></View>
  </View>)}</View>;
}

export function ProgressRing({value,target,label}){
  const { s, palette } = useWorkoutTheme();

  const circumference=2*Math.PI*32;
  const fraction=target?Math.max(0,Math.min(1,value/target)):0;
  return <View style={styles.ring} accessible accessibilityLabel={`${label}: ${value} of ${target}`}>
    <Svg width={78} height={78} viewBox="0 0 78 78">
      <Circle cx={39} cy={39} r={32} stroke="#324C60" strokeWidth={6} fill="none" />
      <Circle cx={39} cy={39} r={32} stroke={palette.volt} strokeWidth={6} fill="none" strokeLinecap="round"
        strokeDasharray={[circumference,circumference]} strokeDashoffset={circumference*(1-fraction)} rotation={-90} originX={39} originY={39} />
    </Svg><View style={StyleSheet.absoluteFill} pointerEvents="none"><View style={styles.ringCenter}><Text style={s.body}>{value}/{target}</Text></View></View>
  </View>;
}

const styles=StyleSheet.create({
  axes:{flexDirection:'row',alignItems:'stretch',gap:4},
  axisLabels:{paddingVertical:3,justifyContent:'space-between',maxWidth:'34%'},
  axisText:{fontSize:11,textAlign:'right',fontVariant:['tabular-nums']},
  numeric:{fontVariant:['tabular-nums']},
  figures:{flexDirection:'row',gap:8,justifyContent:'space-evenly'},
  figure:{flex:1,maxWidth:155,alignItems:'center',gap:4},
  empty:{paddingVertical:20,alignItems:'center'},
  track:{height:6,borderRadius:3,backgroundColor:'#314659'},
  ring:{width:78,height:78,position:'relative'},
  ringCenter:{flex:1,alignItems:'center',justifyContent:'center'},
});
