import React,{useEffect,useRef,useState} from 'react';
import { AccessibilityInfo, Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../design/Text';
import Svg,{Circle,Line,Polygon} from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useWorkoutTheme, palette,s } from '../workouts/ui';

const S=require('./skills');

export function pulse(settings,success=false){
  if(settings?.haptics===false)return;
  (success?Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success):Haptics.selectionAsync()).catch(()=>{});
}
export function GameButton({label,onPress,icon,settings,selected,primary,disabled,accessibilityLabel}){
  const { s, palette } = useWorkoutTheme();

  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel||label}
    accessibilityState={{selected:!!selected,disabled:!!disabled}} disabled={disabled}
    onPress={()=>{pulse(settings);onPress();}}
    style={({pressed})=>[s.button,s.compact,selected&&s.selected,primary&&s.primary,disabled&&s.dim,pressed&&s.pressed]}>
    {!!icon&&<Text style={[styles.symbol,{color:palette.secondary},primary&&s.dark]}>{icon}</Text>}
    {!!label&&<Text style={[s.buttonText,primary&&s.dark]}>{label}</Text>}
  </Pressable>;
}
const polygon=(sides,radius,center=50)=>Array.from({length:sides},(_,i)=>{
  const angle=2*Math.PI*i/sides-Math.PI/2;
  return `${center+Math.cos(angle)*radius},${center+Math.sin(angle)*radius}`;
}).join(' ');

export function Emblem({shape=6,color,border,size=72}){
  const { palette } = useWorkoutTheme();
  const tone = color || palette.health;
  return <Svg width={size} height={size} viewBox="0 0 100 100">
    {border==='double'&&<Polygon points={polygon(shape,46)} fill="none" stroke={tone} strokeOpacity={.55} strokeWidth={2} />}
    <Polygon points={polygon(shape,40)} stroke={tone} strokeWidth={2} fill={tone} fillOpacity={.12} />
    <Polygon points={polygon(shape,24)} stroke={tone} strokeOpacity={.78} strokeWidth={1.5} fill="none" />
    {[38,50,62].map(x=><Line key={x} x1={x} y1={45} x2={x} y2={55} stroke={tone} strokeWidth={2}/>)}
  </Svg>;
}

export function Reveal({settings,children}){
  const progress=useRef(new Animated.Value(1)).current;
  useEffect(()=>{
    let mounted=true;
    if(settings?.motion!==false)AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{
      if(!mounted||reduced)return;
      progress.setValue(.78);
      Animated.timing(progress,{toValue:1,duration:240,useNativeDriver:true}).start();
    }).catch(()=>{});
    return()=>{mounted=false;progress.stopAnimation();};
  },[progress,settings?.motion]);
  return <Animated.View style={{opacity:progress,transform:[{scale:progress.interpolate({inputRange:[0,1],outputRange:[.94,1]})}]}}>{children}</Animated.View>;
}

export function XPBar({value,color,settings,label}){
  const { palette } = useWorkoutTheme();
  const fraction=Math.min(1,Math.max(0,value||0));
  const progress=useRef(new Animated.Value(fraction)).current;
  useEffect(()=>{
    let active=true;
    if(settings?.motion===false){progress.setValue(fraction);return;}
    AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{
      if(!active)return;
      if(reduced)progress.setValue(fraction);
      else Animated.timing(progress,{toValue:fraction,duration:350,useNativeDriver:false}).start();
    }).catch(()=>{if(active)progress.setValue(fraction);});
    return()=>{active=false;progress.stopAnimation();};
  },[fraction,settings?.motion,progress]);
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityValue={{min:0,max:100,now:Math.round(fraction*100)}} style={[styles.track,{backgroundColor:palette.raised}]}>
    <Animated.View style={{height:6,backgroundColor:color || palette.accent,width:progress.interpolate({inputRange:[0,1],outputRange:['0%','100%']})}} />
    <View pointerEvents="none" style={styles.ticks}>
      {Array.from({length:10},(_,index)=><View key={index} style={{flex:1,borderRightWidth:index===9?0:2,borderColor:palette.surface}}/>)}
    </View>
  </View>;
}

function graph(nodes){
  const depth={},rows=[];
  for(const node of nodes){
    const prior=node.requires.flat();
    const level=prior.length?1+Math.max(...prior.map(id=>depth[id]||0)):0;
    depth[node.id]=level;
    (rows[level]||=[]).push(node);
  }
  const positions={};
  rows.forEach((row,i)=>row.forEach((node,j)=>{positions[node.id]={x:320*(j+1)/(row.length+1),y:45+i*87,slots:row.length+1};}));
  return {positions,height:rows.length*87};
}
export function SkillGraph({tree,states,onSelect,settings}){
  const { s, palette } = useWorkoutTheme();

  const nodes=S.skillNodes.filter(node=>node.tree===tree);
  const [zoom,setZoom]=useState(false);
  const [view,setView]=useState(null);
  const {width:screenWidth,fontScale}=useWindowDimensions();
  const list=view==='list'||view==null&&(screenWidth<375||fontScale>=1.3);
  const [container,setContainer]=useState(320);
  const {positions,height}=graph(nodes);
  const width=Math.max(320,container*(zoom?1.26:1));
  const xScale=width/320;
  return <View style={s.stack} onLayout={event=>setContainer(event.nativeEvent.layout.width)}>
    <Text style={s.muted}>✓ Verified · ◇ Available · ○ Locked</Text>
    <View style={s.wrap}>
      <GameButton label={list?'Show tree':'Show skill list'} settings={settings} onPress={()=>setView(list?'tree':'list')} />
      {!list&&<GameButton label={zoom?'Reset zoom':'Zoom tree'} settings={settings} onPress={()=>setZoom(value=>!value)} />}
    </View>
    {list?nodes.map(node=>{
      const state=states[node.id]||{};
      const status=state.done?'Verified':state.available?'Available':'Locked';
      return <GameButton key={node.id} label={node.name+' · '+status+' · '+(state.progress||0)+'/'+node.target}
        settings={settings} onPress={()=>onSelect(node)} />;
    }):<ScrollView horizontal scrollEnabled={zoom||width>container} contentContainerStyle={{minWidth:width}}>
      <View style={{width,height}}>
        <Svg width={width} height={height} viewBox={`0 0 320 ${height}`} preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
          {nodes.flatMap(node=>node.requires.flat().map(id=><Line key={`${id}-${node.id}`}
            x1={positions[id].x} y1={positions[id].y} x2={positions[node.id].x} y2={positions[node.id].y}
            stroke={states[node.id]?.available?palette.accent:palette.outline} strokeDasharray={states[node.id]?.available?undefined:'4 4'} strokeWidth={1.6} />))}
        </Svg>
        {nodes.map(node=>{
          const state=states[node.id]||{};
          const location=positions[node.id];
          const nodeWidth=Math.min(122,Math.max(44,width/location.slots-10));
          const color=state.done?palette.success:state.available?palette.accent:palette.secondary;
          return <Pressable key={node.id} accessibilityRole="button" accessibilityLabel={`${node.name}, ${state.done?'verified':state.available?'available':'locked'}, ${state.progress||0} of ${node.target}`}
            onPress={()=>{pulse(settings);onSelect(node);}}
            style={[styles.node,{left:location.x*xScale-nodeWidth/2,width:nodeWidth,top:location.y-27,borderColor:color,backgroundColor:state.done?palette.selected:palette.panel}]}>
            <Text style={[styles.nodeName,{color}]} numberOfLines={2}>{state.done?'✓ ':state.available?'◇ ':'○ '}{node.name}</Text>
          </Pressable>;
        })}
      </View>
    </ScrollView>}
  </View>;
}
const styles=StyleSheet.create({
  symbol:{fontSize:17,fontWeight:'600'},
  track:{height:6,borderRadius:2,overflow:'hidden'},
  ticks:{...StyleSheet.absoluteFillObject,flexDirection:'row'},
  node:{position:'absolute',height:54,width:122,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:6,padding:4},
  nodeName:{fontSize:12,textAlign:'center',fontWeight:'800'},
});
