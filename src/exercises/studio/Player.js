import React, { Component, memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../design/theme';
const { openClip, bodyFaces, equipmentFaces, checkpointFrame } = require('./blender-runtime');
const { frameModel, render } = require('./geometry');
const { definitions, phaseAt } = require('./movements');
const { checkpointIds } = require('./checkpoint');
const checkpointIndex = require('./blender/index.json');
const { adjust, blend, clamp, doubleTap, orbit, pivot } = require('./camera');

class CanvasBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error, info) {
    console.warn('[Athlune Studio] Stage failed', error, info.componentStack);
    this.props.onError();
  }
  render() { return this.state.failed ? null : this.props.children; }
}

const Stage = memo(function Stage({ id, model, position, camera, height, overlay }) {
  const clip = useMemo(()=>openClip(id),[id]);
  const frame = useMemo(() => {
    if (clip?.checkpoint) return checkpointFrame(clip);
    if (model.pose) return frameModel(model);
    throw Error(`Missing baked exercise clip: ${id}`);
  }, [clip,model,id]);
  const amount = model.timed ? Math.min(1, position*4) : model.cyclic ? position : phaseAt(position);
  const time = model.timed ? amount/4 : position;
  const skin = useMemo(()=>clip && (!overlay || clip.checkpoint) ? bodyFaces(clip,time,overlay) : null,[clip,time,overlay]);
  const { yaw, elevation, zoom } = camera;
  const view = useMemo(() => ({ yaw, elevation, zoom, ...frame }), [yaw,elevation,zoom,frame]);
  // Reproject fixed machine geometry only when the camera changes.
  const staticProjection = useMemo(() => clip?.checkpoint
    ? render(null, { ...view, skinned: [], equipment: equipmentFaces(clip,0,'static') })
    : null, [clip,view]);
  const equipment = useMemo(() => clip?.checkpoint ? equipmentFaces(clip,time,'animated') : null, [clip,time]);
  const faces = useMemo(() => render(clip?.checkpoint ? null : model.pose(amount), {
    ...view, overlay, skinned:skin, equipment, staticProjection,
  }), [clip,model,amount,view,overlay,skin,equipment,staticProjection]);
  if (!faces.length || faces.some(face=>!Number.isFinite(face.depth) || /NaN|Infinity/.test(face.points))) {
    throw Error('Invalid exercise geometry');
  }
  const paths=[];
  const batched = new Map();
  for(const face of faces) {
    const part=`M${face.points.replaceAll(' ','L')}Z`;
    if (!skin) {
      const previous=paths.at(-1);
      if(previous?.fill===face.fill) previous.d+=part;
      else paths.push({fill:face.fill,d:part});
      continue;
    }
    // Keep near/far ordering in coarse bands while avoiding one native view per triangle.
    const key=Math.floor(face.depth*8)+'/'+face.fill;
    const previous=batched.get(key);
    if(previous) previous.d+=part;
    else {
      const path={fill:face.fill,d:part};
      batched.set(key,path);
      paths.push(path);
    }
  }
  return <Svg pointerEvents="none" width="100%" height={height} viewBox={`${-camera.x} ${-camera.y} 320 256`}>
    {paths.map(({fill,d},index)=><Path key={index} d={d} fill={fill}/>)}
  </Svg>;
});

const cameraActions = [
  ['left','Orbit left'], ['right','Orbit right'], ['up','Raise camera'], ['down','Lower camera'],
  ['closer','Zoom in'], ['farther','Zoom out'], ['panLeft','Pan left'], ['panRight','Pan right'],
  ['panUp','Pan up'], ['panDown','Pan down'], ['reset','Reset viewing angle'], ['muscles','Toggle muscle highlighting'],
];

function IconAction({ name, label, onPress, playing }) {
  const { colors } = useTheme();
  const playback = playing !== undefined;
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={playing===undefined ? undefined : { selected:playing }}
    onPress={onPress} style={({pressed})=>[styles.icon,{
      backgroundColor: playback ? pressed ? colors.accentPressed : colors.accent : colors.surface,
      borderColor: playback ? colors.accent : colors.border, opacity:pressed && !playback ? .75 : 1,
    }]}>
    <Ionicons accessible={false} name={name} color={playback ? colors.onAccent : colors.text} size={22}/>
  </Pressable>;
}

export function Exercise3DPlayer({ exercise, onExit }) {
  const model = Object.hasOwn(definitions, exercise.id) && definitions[exercise.id];
  if (!model) throw new Error(`Missing exercise model: ${exercise.id}`);
  return <Player exercise={exercise} model={model} onExit={onExit}/>;
}

function Player({ exercise, model, onExit }) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const viewportHeight = Math.max(248, Math.min(height*.53, width*.98, 480));
  const initial = useMemo(() => ({ yaw:model.camera, elevation:model.elevation ?? 14, zoom:1, x:0, y:0 }),[model]);
  const [camera,setCamera] = useState(initial);
  const currentCamera = useRef(initial);
  const [position,setPosition] = useState(0);
  const positionRef = useRef(0);
  const [playing,setPlaying] = useState(false);
  const [overlay,setOverlay] = useState(false);
  const [hint,setHint] = useState(true);
  const [failed,setFailed] = useState(false);
  const [revision,setRevision] = useState(0);
  const reduced = useRef(true);
  const transition = useRef(null);
  const lastTap = useRef(null);
  const gesture = useRef(null);
  const stageBounds = useRef(null);

  function updateCamera(next) {
    currentCamera.current = next;
    setCamera(next);
  }
  function reset() {
    cancelAnimationFrame(transition.current);
    if (reduced.current) return updateCamera(initial);
    const from = currentCamera.current;
    const start = Date.now();
    function step() {
      const t = Math.min(1,(Date.now()-start)/170);
      updateCamera(blend(from,initial,1-(1-t)**3));
      if (t<1) transition.current=requestAnimationFrame(step);
    }
    transition.current=requestAnimationFrame(step);
  }

  const responder = useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>true,
    onPanResponderGrant:event=>{
      cancelAnimationFrame(transition.current);
      const point=pivot(event.nativeEvent.touches);
      gesture.current={ first:point, last:point, moved:point?.count===2, startedAt:Date.now() };
    },
    onPanResponderMove:event=>{
      const point=pivot(event.nativeEvent.touches);
      const drag=gesture.current;
      if (!point || !drag?.last) return;
      if (!drag.moved && point.count===1 && Math.hypot(point.x-drag.first.x,point.y-drag.first.y)<5) return;
      drag.moved=true;
      lastTap.current=null;
      setHint(false);
      updateCamera(adjust(currentCamera.current,drag.last,point));
      drag.last=point;
    },
    onPanResponderRelease:()=>{
      const drag=gesture.current;
      if (!drag?.moved && drag?.first) {
        const tap={ ...drag.first,time:Date.now() };
        if (tap.time-drag.startedAt>500) { lastTap.current=null; setHint(false); setOverlay(value=>!value); }
        else if (doubleTap(lastTap.current,tap)) { lastTap.current=null; setHint(false); reset(); }
        else lastTap.current=tap;
      }
      gesture.current=null;
    },
    onPanResponderTerminationRequest:()=>false,
    onPanResponderTerminate:()=>{ gesture.current=null; lastTap.current=null; },
  }),[initial]);

  useEffect(()=>{
    let active=true;
    const update=value=>{ if(active) { reduced.current=value; if(value) setPlaying(false); } };
    AccessibilityInfo.isReduceMotionEnabled().then(update).catch(error => {
      console.warn('[Athlune Studio] Could not read reduced-motion preference', error);
    });
    const motion=AccessibilityInfo.addEventListener('reduceMotionChanged',update);
    const app=AppState.addEventListener('change',state=>{ if(state!=='active') setPlaying(false); });
    return ()=>{ active=false; motion.remove(); app.remove(); cancelAnimationFrame(transition.current); };
  },[]);
  useEffect(()=>{
    if (!playing || failed) return undefined;
    let last=Date.now();
    const duration=checkpointIndex[exercise.id]?.durationMs || model.duration || 3600;
    const id=setInterval(()=>{
      const now=Date.now();
      const next=positionRef.current+Math.min(100,now-last)/duration;
      last=now;
      const moving = !model.timed || positionRef.current < .25;
      positionRef.current=model.timed ? Math.min(1,next) : next%1;
      if(moving) setPosition(positionRef.current);
      if(model.timed && next>=1) setPlaying(false);
    },34);
    return ()=>clearInterval(id);
  },[playing,failed,model,exercise.id]);

  function accessibilityAction(name) {
    const view=currentCamera.current;
    if (name==='reset') return reset();
    if (name==='muscles') return setOverlay(value=>!value);
    if (name==='left' || name==='right') return updateCamera(orbit(view,name==='left'?-28:28,0));
    if (name==='up' || name==='down') return updateCamera(orbit(view,0,name==='up'?-28:28));
    if (name.startsWith('pan')) {
      const x=view.x+(name==='panLeft'?-22:name==='panRight'?22:0);
      const y=view.y+(name==='panUp'?-22:name==='panDown'?22:0);
      return updateCamera({...view,x:clamp(x,-90,90),y:clamp(y,-76,76)});
    }
    return updateCamera({...view,zoom:clamp(view.zoom*(name==='closer'?1.2:1/1.2),.68,2.25)});
  }
  return <SafeAreaView style={{ flex:1,backgroundColor:colors.bg }}>
    <ScrollView contentContainerStyle={styles.content} onScroll={event=>{
      const bounds=stageBounds.current;
      const {contentOffset,layoutMeasurement}=event.nativeEvent;
      if (playing && bounds && (contentOffset.y>=bounds.y+bounds.height || contentOffset.y+layoutMeasurement.height<=bounds.y)) setPlaying(false);
    }} scrollEventThrottle={64}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={[styles.technical, { color: colors.accent }]}>ATHLUNE STUDIO</Text>
          <Text accessibilityRole="header" style={[styles.title,{color:colors.text}]}>{exercise.name}</Text>
        </View>
        <IconAction name="close" label="Close studio" onPress={onExit}/>
      </View>
      <Text style={[styles.metadata, {color:colors.secondary}]}>{exercise.equipment} · Technique review pending</Text>
      {failed ? <>
        <Text accessibilityRole="alert" style={{color:colors.text}}>The 3D tutorial could not render. Use the written instructions below.</Text>
        <Pressable accessibilityRole="button" style={styles.icon} onPress={()=>{setRevision(v=>v+1);setFailed(false);}}>
          <Text style={{color:colors.text}}>Retry</Text>
        </Pressable>
      </> : <>
        <View style={[styles.stage, { backgroundColor: colors.studio, borderColor: colors.border }]}
          onLayout={event=>{stageBounds.current=event.nativeEvent.layout;}} accessible
          accessibilityLabel={`${exercise.name} 3D tutorial. Camera and muscle options are available as accessibility actions.`}
          accessibilityActions={cameraActions.map(([name,label])=>({name,label}))}
          onAccessibilityAction={event=>accessibilityAction(event.nativeEvent.actionName)} {...responder.panHandlers}>
          <CanvasBoundary key={revision} onError={()=>{setFailed(true);setPlaying(false);}}>
            <Stage id={exercise.id} model={model} camera={camera} position={position} height={viewportHeight} overlay={overlay}/>
          </CanvasBoundary>
        </View>
        <View style={[styles.transport, { borderColor: colors.divider }]}>
          <IconAction name={playing?'pause':'play'} label={playing?'Pause tutorial':'Play tutorial'} playing={playing}
            onPress={()=>{if(positionRef.current===1){positionRef.current=0;setPosition(0);}setPlaying(v=>!v);}}/>
          {hint && <Text style={[styles.hint, {color:colors.secondary}]}>Drag to orbit. Pinch to zoom. Two fingers pan. Double-tap to reset. Hold to show muscles.</Text>}
        </View>
        {overlay && <Text style={{color:colors.secondary}}>Primary · {exercise.primary.join(', ')}. Secondary · {exercise.secondary.join(', ') || 'None listed'}. Colours show muscle regions.</Text>}
      </>}
      <Text style={[styles.label,{color:colors.text}]}>Setup</Text>
      <Text style={{color:colors.secondary}}>{checkpointIds.includes(exercise.id) ? exercise.setup.join(' ') : model.setup || exercise.setup.join(' ')}</Text>
      {!!model.setup && <Text style={{color:colors.secondary}}>Use the adjustment instructions on your actual machine.</Text>}
      <Text style={[styles.label,{color:colors.text}]}>Execution</Text>
      <Text style={{color:colors.secondary}}>{checkpointIds.includes(exercise.id) ? exercise.execution.join(' ') : model.cue || exercise.execution.join(' ')}</Text>
    </ScrollView>
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  content:{width:'100%',maxWidth:760,alignSelf:'center',padding:20,paddingBottom:40,gap:12},
  header:{flexDirection:'row',alignItems:'center',gap:12},
  titleBlock:{flex:1,minWidth:0,gap:4},
  title:{fontWeight:'700',fontSize:28,letterSpacing:-.65},
  technical:{fontWeight:'600',fontSize:11,letterSpacing:1.25},
  metadata:{fontSize:13},
  label:{fontWeight:'600',fontSize:17},
  icon:{minHeight:48,minWidth:48,borderWidth:1,borderRadius:8,alignItems:'center',justifyContent:'center'},
  stage:{borderWidth:1,borderRadius:12,overflow:'hidden'},
  transport:{flexDirection:'row',alignItems:'center',gap:12,paddingBottom:12,borderBottomWidth:1},
  hint:{flex:1,fontSize:12,lineHeight:18},
});
