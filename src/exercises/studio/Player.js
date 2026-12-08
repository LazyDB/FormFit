import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';
import { useTheme } from '../../design/theme';
const { render } = require('./geometry');
const { definitions, nextFrame, phaseAt } = require('./movements');

function Control({ label, onPress, selected }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={selected == null ? undefined : { selected }}
    onPress={onPress} style={({ pressed }) => [styles.control, { backgroundColor: selected ? colors.selected : colors.interactive, opacity: pressed ? .73 : 1 }]}>
    <Text style={{ color: selected ? colors.onSelected : colors.text, fontWeight: '700', fontSize: 14 }}>{label}</Text>
  </Pressable>;
}

class CanvasBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function Stage({ model, position, yaw, zoom, detail, overlay, height, focus }) {
  const faces = useMemo(() => render(model.pose(phaseAt(position)), { yaw, zoom, detail, overlay, framing: model.scale }), [model, position, yaw, zoom, detail, overlay]);
  return <Svg width="100%" height={height} viewBox={focus ? "24 0 272 256" : "0 0 320 256"}>
    {faces.map((face, index) => <Polygon key={index} points={face.points} fill={face.fill} />)}
  </Svg>;
}

function distance(touches) {
  return touches.length > 1 ? Math.hypot(touches[0].pageX-touches[1].pageX,touches[0].pageY-touches[1].pageY) : null;
}
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

function Player({ exercise, model, onExit }) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [guided, setGuided] = useState(false);
  const [loop, setLoop] = useState(true);
  const [focus, setFocus] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const stageBounds = useRef(null);
  const [overlay, setOverlay] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [detail, setDetail] = useState(6);
  const [yaw, setYaw] = useState(model.camera);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const current = useRef({});
  const timeline = useRef(position);
  const gesture = useRef({});
  const trackWidth = useRef(1);
  current.current = { yaw, zoom };
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (event, state) => event.nativeEvent.touches.length > 1 || Math.abs(state.dx) > 12 && Math.abs(state.dx) > Math.abs(state.dy),
    onPanResponderGrant: event => {
      gesture.current = { ...current.current, pinch: distance(event.nativeEvent.touches) };
      setPlaying(false);
    },
    onPanResponderMove: (event, state) => {
      const gap = distance(event.nativeEvent.touches);
      if (gap) {
        gesture.current.pinch ||= gap;
        setZoom(clamp(gesture.current.zoom * gap / gesture.current.pinch, .7, 1.6));
      } else setYaw((gesture.current.yaw + state.dx*.72)%360);
    },
  }), []);
  useEffect(() => {
    let live = true;
    function update(value) { if (live) { setReduceMotion(value); if (value) setPlaying(false); } }
    AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    const app = AppState.addEventListener('change', state => { if (state !== 'active') setPlaying(false); });
    return () => { live = false; motion.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    if (!playing || failed) return;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const frame = nextFrame(timeline.current, Math.min(100, now-last), speed, guided, loop);
      last = now;
      timeline.current = frame.position;
      setPosition(frame.position);
      if (frame.stopped) setPlaying(false);
    }, detail === 6 ? 34 : 65);
    return () => clearInterval(timer);
  }, [playing, speed, guided, loop, detail, failed]);
  function seek(value) {
    setPlaying(false);
    timeline.current = clamp(value,0,1);
    setPosition(timeline.current);
  }
  function togglePlayback() {
    if (timeline.current === 1) {
      timeline.current = 0;
      setPosition(0);
    }
    setPlaying(value => !value);
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView contentContainerStyle={styles.content} scrollEventThrottle={32} onScroll={event => {
      const bounds = stageBounds.current;
      const { contentOffset, layoutMeasurement } = event.nativeEvent;
      if (playing && bounds && (contentOffset.y >= bounds.y + bounds.height ||
        contentOffset.y + layoutMeasurement.height <= bounds.y)) setPlaying(false);
    }}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={{ flex: 1, color: colors.text, fontSize: 27, fontWeight: '800' }}>{exercise.name}</Text>
        <Control label="Close studio" onPress={onExit} />
      </View>
      <Text style={{ color: colors.secondary, fontSize: 14 }}>Interactive 3D · technique review pending</Text>
      {failed ? <Text accessibilityRole="alert" style={{ color: colors.text }}>The studio could not render. Close it to use the exercise guide.</Text> : <>
        <View style={styles.stage} onLayout={event => { stageBounds.current = event.nativeEvent.layout; }} accessible accessibilityLabel={`${exercise.name} movement preview. Camera and zoom buttons follow.`} {...pan.panHandlers}>
          <CanvasBoundary onError={() => setFailed(true)}>
            <Stage model={model} position={position} yaw={yaw} zoom={zoom} detail={detail} overlay={overlay} focus={focus} height={focus ? Math.max(250, Math.min(height*.59,620)) : 265} />
          </CanvasBoundary>
        </View>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{position < .08 ? 'Setup and start position' : position < .5 ? model.phase : position === .5 ? 'End of movement' : 'Controlled return'}</Text>
        <View accessibilityRole="adjustable" accessibilityLabel="Movement timeline" accessibilityValue={{ min: 0, max: 100, now: Math.round(position*100) }}
          accessibilityActions={[{ name: 'increment' },{ name: 'decrement' }]}
          onAccessibilityAction={event => seek(timeline.current + (event.nativeEvent.actionName === 'increment' ? .1 : -.1))}
          onStartShouldSetResponder={() => true} onResponderGrant={event => seek(event.nativeEvent.locationX / Math.max(1,trackWidth.current))}
          onResponderMove={event => seek(event.nativeEvent.locationX / Math.max(1,trackWidth.current))}
          onLayout={event => { trackWidth.current = event.nativeEvent.layout.width; }} style={styles.scrub}>
          <View pointerEvents="none" style={[styles.track,{ backgroundColor: colors.interactive }]}>
            <View style={{ width: `${position*100}%`, height: 6, backgroundColor: colors.lime }} />
          </View>
        </View>
        <View style={styles.controls}>
          <Control label={playing ? 'Pause' : 'Play'} onPress={togglePlayback} />
          <Control label={speed === 1 ? 'Speed 1×' : 'Speed ½×'} onPress={() => setSpeed(value => value === 1 ? .5 : 1)} />
          <Control label="Loop" selected={loop} onPress={() => setLoop(value => !value)} />
          <Control label={focus ? 'Exit full screen' : 'Full screen'} selected={focus} onPress={() => setFocus(value => !value)} />
          <Control label="Guided pauses" selected={guided} onPress={() => setGuided(value => !value)} />
        </View>
        {!focus && <View style={styles.controls}>
          <Control label="Setup phase" onPress={() => seek(0)} />
          <Control label="Execution phase" onPress={() => seek(.25)} />
          <Control label="End phase" onPress={() => seek(.5)} />
          <Control label="Return phase" onPress={() => seek(.76)} />
        </View>}
        <View style={styles.controls}>
          <Control label="Camera and zoom" selected={showCamera} onPress={() => setShowCamera(value => !value)} />
          <Control label="Muscle overlay" selected={overlay} onPress={() => setOverlay(value => !value)} />
        </View>
        {showCamera && <View style={styles.controls}>
          {[[0,'Front'],[90,'Side'],[180,'Rear'],[45,'Three-quarter']].map(([angle,label]) =>
            <Control key={label} label={label} selected={yaw===angle} onPress={() => setYaw(angle)} />)}
          <Control label="Zoom in" onPress={() => setZoom(value => clamp(value+.15,.7,1.6))} />
          <Control label="Zoom out" onPress={() => setZoom(value => clamp(value-.15,.7,1.6))} />
          <Control label="Reset camera" onPress={() => { setYaw(model.camera); setZoom(1); }} />
          <Control label="Lower graphics detail" selected={detail===4} onPress={() => setDetail(value => value===4?6:4)} />
        </View>}
        {overlay && <Text style={{ color: colors.secondary }}>Primary · {exercise.primary.join(', ')}{exercise.secondary.length ? ' · Secondary: '+exercise.secondary.join(', ') : ''}. Highlighting is approximate.</Text>}
        {reduceMotion && <Text style={{ color: colors.secondary }}>Reduced motion is on. Use the phase buttons or start playback when ready.</Text>}
        {!focus && <>
          <Text style={{ color: colors.text, fontWeight: '700' }}>Equipment setup</Text>
          <Text style={{ color: colors.secondary }}>{model.setup || exercise.setup[0]}</Text>
          {!!model.setup && <Text style={{ color: colors.secondary }}>Machine designs differ. Follow the placard on your machine and ask gym staff about unfamiliar adjustments.</Text>}
          <Text style={{ color: colors.text, fontWeight: '700' }}>Execution cue</Text>
          <Text style={{ color: colors.secondary }}>{model.cue || exercise.breathing}</Text>
        </>}
      </>}
    </ScrollView>
  </SafeAreaView>;
}

export function StudioEntry({ exercise, onActive }) {
  const [visible, setVisible] = useState(false);
  const model = definitions[exercise.id];
  if (!model) return null;
  function toggle(value) { setVisible(value); onActive?.(value); }
  return <>
    <Control label="Open 3D demonstration" onPress={() => toggle(true)} />
    {visible && <Modal visible animationType="none" onRequestClose={() => toggle(false)} presentationStyle="fullScreen">
      <Player exercise={exercise} model={model} onExit={() => toggle(false)} />
    </Modal>}
  </>;
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 36, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  control: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9, justifyContent: 'center' },
  stage: { backgroundColor: '#182023', borderRadius: 14, overflow: 'hidden' },
  scrub: { height: 48, justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
});
