import React,{useEffect,useRef,useState} from 'react';
import { AccessibilityInfo,Animated,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions } from 'react-native';
import Svg,{Circle,Line,Polygon} from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useWorkoutTheme, palette,s } from '../workouts/ui';

const S=require('./skills');

export function pulse(settings,success=false){
  if(settings?.haptics===false)return;
  (success?Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success):Haptics.selectionAsync()).catch(()=>{});
}
export function GameButton({label,onPress,icon,settings,selected,primary,disabled,accessibilityLabel}){
  const { s } = useWorkoutTheme();

  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel||label}
    accessibilityState={{selected:!!selected,disabled:!!disabled}} disabled={disabled}
    onPress={()=>{pulse(settings);onPress();}}
    style={({pressed})=>[s.button,s.compact,selected&&s.selected,primary&&s.primary,(pressed||disabled)&&s.dim]}>
    {!!icon&&<Text style={[styles.symbol,primary&&s.dark]}>{icon}</Text>}
    {!!label&&<Text style={[s.buttonText,primary&&s.dark]}>{label}</Text>}
  </Pressable>;
}
const polygon=(sides,radius,center=50)=>Array.from({length:sides},(_,i)=>{
  const angle=2*Math.PI*i/sides-Math.PI/2;
  return `${center+Math.cos(angle)*radius},${center+Math.sin(angle)*radius}`;
}).join(' ');

export function Emblem({shape=6,color=palette.aqua,border,size=72}){
  return <Svg width={size} height={size} viewBox="0 0 100 100">
    <Circle cx={50} cy={50} r={47} fill={color} fillOpacity={.1} />
    {border==='double'&&<Circle cx={50} cy={50} r={43} fill="none" stroke={color} strokeOpacity={.45} strokeWidth={2} />}
    <Polygon points={polygon(shape,36)} stroke={color} strokeWidth={2} fill={color} fillOpacity={.13} />
    <Polygon points={polygon(shape,22)} stroke={color} strokeWidth={2} fill="none" />
    <Circle cx={50} cy={50} r={5} fill={color} />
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

export function XPBar({value,color=palette.volt,settings,label}){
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
    accessibilityValue={{min:0,max:100,now:Math.round(fraction*100)}} style={styles.track}>
    <Animated.View style={{height:7,borderRadius:4,backgroundColor:color,width:progress.interpolate({inputRange:[0,1],outputRange:['0%','100%']})}} />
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
            stroke={states[node.id]?.available?palette.aqua:'#435A72'} strokeDasharray={states[node.id]?.available?undefined:'4 4'} strokeWidth={1.6} />))}
        </Svg>
        {nodes.map(node=>{
          const state=states[node.id]||{};
          const location=positions[node.id];
          const nodeWidth=Math.min(122,Math.max(44,width/location.slots-10));
          const color=state.done?palette.volt:state.available?palette.aqua:palette.muted;
          return <Pressable key={node.id} accessibilityRole="button" accessibilityLabel={`${node.name}, ${state.done?'verified':state.available?'available':'locked'}, ${state.progress||0} of ${node.target}`}
            onPress={()=>{pulse(settings);onSelect(node);}}
            style={[styles.node,{left:location.x*xScale-nodeWidth/2,width:nodeWidth,top:location.y-27,borderColor:color,backgroundColor:state.done?'#263C31':palette.panel}]}>
            <Text style={[styles.nodeName,{color}]} numberOfLines={2}>{state.done?'✓ ':state.available?'◇ ':'○ '}{node.name}</Text>
          </Pressable>;
        })}
      </View>
    </ScrollView>}
  </View>;
}
const styles=StyleSheet.create({
  symbol:{color:palette.aqua,fontSize:17,fontWeight:'800'},
  track:{height:7,borderRadius:5,backgroundColor:'#304658',overflow:'hidden'},
  node:{position:'absolute',height:54,width:122,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:13,padding:4},
  nodeName:{fontSize:12,textAlign:'center',fontWeight:'800'},
});
