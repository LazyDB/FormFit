import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

const { exerciseVideo } = require('./media');

const volt = '#D1FF63';
const aqua = '#6EE9E4';

const push = {
  wallpush: { surface: '20,20 20,151 245,151', poses: [
    { head: [111, 50], body: '106,62 139,100 181,148', arms: '106,65 61,77 20,75', legs: '139,100 162,124 181,148 163,148' },
    { head: [72, 56], body: '76,69 129,103 181,148', arms: '79,72 71,100 20,75', legs: '129,103 155,126 181,148 163,148' },
  ] },
  inclinepush: { surface: '12,104 74,104 74,151 244,151', poses: [
    { head: [103, 45], body: '106,59 153,92 218,147', arms: '109,62 92,83 70,103', legs: '153,92 184,118 218,147 204,147' },
    { head: [73, 78], body: '84,89 144,108 218,147', arms: '94,92 113,111 70,103', legs: '144,108 178,127 218,147 204,147' },
  ] },
  pushup: { surface: '12,151 245,151', poses: [
    { head: [60, 75], body: '74,87 141,112 221,147', arms: '79,89 72,116 63,149', legs: '141,112 178,129 221,147 207,148' },
    { head: [59, 119], body: '74,127 142,135 221,147', arms: '79,128 107,137 63,149', legs: '142,135 182,140 221,147 207,148' },
  ] },
  kneepush: { surface: '12,151 245,151', poses: [
    { head: [60, 74], body: '74,86 119,112 171,147', arms: '78,89 72,119 63,149', legs: '171,147 212,147' },
    { head: [56, 115], body: '71,124 117,133 171,147', arms: '77,126 104,135 63,149', legs: '171,147 212,147' },
  ] },
};
const chair = {
  surface: '12,151 245,151 32,151 32,96 84,96 84,151',
  poses: [
    { head: [125, 34], body: '124,49 117,81 115,103', arms: '124,51 139,66 155,69', legs: '115,103 119,122 111,148 133,148' },
    { head: [119, 49], body: '113,61 95,79 84,97', arms: '110,64 142,74 160,75', legs: '84,97 128,108 111,148 133,148' },
  ],
};
const examples = {
  ...push,
  'wall-push-hold': push.wallpush,
  chairsquat: chair,
  'counter-sit-to-stand': chair,
  bridge: { surface: '12,151 245,151', poses: [
    { head: [53, 136], body: '70,144 101,146 135,146', arms: '76,145 114,148', legs: '135,146 171,101 199,148 218,148' },
    { head: [53, 136], body: '70,144 101,124 135,109', arms: '76,144 114,148', legs: '135,109 171,90 199,148 218,148' },
  ] },
};

function interpolatePoints(start, end, progress) {
  const targets = end.split(/[, ]+/).map(Number);
  return start.split(' ').map((pair, index) => pair.split(',').map((value, axis) => {
    const origin = Number(value);
    return origin + (targets[index * 2 + axis] - origin) * progress;
  }).join(',')).join(' ');
}

function poseAt(diagram, progress) {
  const [start, end] = diagram.poses;
  return {
    head: start.head.map((value, index) => value + (end.head[index] - value) * progress),
    body: interpolatePoints(start.body, end.body, progress),
    arms: interpolatePoints(start.arms, end.arms, progress),
    legs: interpolatePoints(start.legs, end.legs, progress),
  };
}

export function Demonstration({ exercise }) {
  const diagram = examples[exercise.id];
  const video = exerciseVideo(exercise.id, Paths.document.uri);
  const [phase, setPhase] = useState(0);
  const [progress, setProgress] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const animation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (mounted) setReduceMotion(enabled);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (!diagram) return;
    const listener = animation.addListener(({ value }) => setProgress(value));
    return () => animation.removeListener(listener);
  }, [animation, diagram]);
  useEffect(() => {
    if (!diagram) return;
    if (reduceMotion) {
      animation.setValue(phase);
      return;
    }
    const transition = Animated.timing(animation, { toValue: phase, duration: 470, useNativeDriver: false });
    transition.start();
    return () => transition.stop();
  }, [animation, diagram, phase, reduceMotion]);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const captionStart = 'Setup';
  const captionEnd = exercise.id === 'wall-push-hold' ? 'Hold' : 'Movement';

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setPhase(current => 1 - current), 1100);
    return () => clearInterval(timer);
  }, [playing]);

  async function openVideo() {
    setBusy(true);
    setError('');
    try {
      if (video.remote) await Linking.openURL(video.uri);
      else await new File(video.uri).preview({ mimeType: 'video/mp4' });
    } catch {
      setError('Video is unavailable. You can still follow the written guide.');
    } finally {
      setBusy(false);
    }
  }

  const pose = diagram && poseAt(diagram, progress);
  const phaseLabel = phase ? captionEnd : captionStart;
  return (
    <View style={styles.demo}>
      <Text style={styles.label}>DEMONSTRATION</Text>
      {pose ? <>
        <View accessible accessibilityRole="image" accessibilityLabel={`${exercise.name}, ${phaseLabel.toLowerCase()} illustration`}>
          <Svg width="100%" height={182} viewBox="0 0 250 166">
            {[30, 60, 90, 120, 150].map(y => <Line key={y} x1={0} x2={250} y1={y} y2={y} stroke="#20344B" />)}
            <Polyline points={diagram.surface} fill="none" stroke="#6A8198" strokeWidth={3} strokeLinejoin="round" />
            <Polyline points={pose.body} fill="none" stroke={volt} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
            <Polyline points={pose.arms} fill="none" stroke={aqua} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
            <Polyline points={pose.legs} fill="none" stroke={aqua} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
            <Circle cx={pose.head[0]} cy={pose.head[1]} r={10} fill={volt} />
          </Svg>
        </View>
        <View style={styles.controls}>
          {[captionStart, captionEnd].map((label, index) => (
            <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: phase === index }}
              style={[styles.control, phase === index && styles.selected]} onPress={() => { setPlaying(false); setPhase(index); }}>
              <Text style={styles.controlText}>{label}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" style={styles.control} onPress={() => setPlaying(value => !value)}>
            <Text style={styles.controlText}>{playing ? 'Pause' : 'Play loop'}</Text>
          </Pressable>
        </View>
        <Text style={styles.muted}>Original movement illustration</Text>
      </> : !video && <Text style={styles.empty}>No demonstration media yet. Follow the setup and movement guide below.</Text>}
      {!!video && <>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} style={styles.control} onPress={openVideo}>
          {busy ? <ActivityIndicator color={volt} /> : <Text style={styles.controlText}>Open demonstration video</Text>}
        </Pressable>
        <Text style={styles.muted}>{video.credit} · {video.licence}</Text>
      </>}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.muted}>{error}</Text>}
    </View>
  );
}

const regions = {
  Shoulders: ['M29 33l-9 5 -3 10 8 1 8 -10z M51 33l9 5 3 10 -8 1 -8 -10z', 'M29 33l-9 5 -3 10 8 1 8 -10z M51 33l9 5 3 10 -8 1 -8 -10z'],
  Chest: ['M30 36l9 2v12H28l-3-5z M50 36l-9 2v12h11l3-5z'],
  Core: ['M31 52h18v20l-9 5 -9-5z'],
  Biceps: ['M19 50l8 1 -4 13h-7z M61 50l-8 1 4 13h7z'],
  Triceps: [null, 'M18 49l9 2 -4 13h-8z M62 49l-9 2 4 13h8z'],
  Forearms: ['M15 66l8 1 -6 14h-6z M65 66l-8 1 6 14h6z'],
  Quads: ['M29 78l10 2 -1 25h-8z M51 78l-10 2 1 25h8z'],
  Adductors: ['M36 80l4 1 -1 22 -4-6z M44 80l-4 1 1 22 4-6z'],
  'Hip flexors': ['M28 72l11 6 -2 7 -9-5z M52 72l-11 6 2 7 9-5z'],
  Shins: ['M30 109h7l-3 22h-5z M50 109h-7l3 22h5z'],
  Glutes: [null, 'M29 70l10 3v13l-12-3z M51 70l-10 3v13l12-3z'],
  Hamstrings: [null, 'M29 87l10 2 -2 17h-7z M51 87l-10 2 2 17h7z'],
  Calves: [null, 'M29 110h8l-2 19h-7z M51 110h-8l2 19h7z'],
  Lats: [null, 'M28 47l10 4 -2 17 -8-9z M52 47l-10 4 2 17 8-9z'],
  'Upper back': [null, 'M30 38l10-6 10 6 -5 12H35z'],
  'Lower back': [null, 'M32 59h16v12H32z'],
};

function Body({ back, primary, secondary, selected, onSelect }) {
  return <Svg width={95} height={157} viewBox="0 0 80 140">
    <Circle cx={40} cy={17} r={10} fill="#32475D" />
    <Path d="M34 26h12l2 5 12 5 4 14 7 34h-8L52 53l1 19 -1 32 3 29h-12l-3-44 -3 44H25l3-29 -1-32 1-19 -11 31H9l7-34 4-14 12-5z" fill="#32475D" />
    <Rect x={39} y={34} width={2} height={40} fill="#25384C" />
    {[...secondary, ...primary].map(muscle => {
      const region = regions[muscle]?.[back ? 1 : 0];
      return region ? <Path key={muscle} d={region} fill={primary.includes(muscle) ? volt : aqua}
        opacity={!selected || selected === muscle ? 1 : 0.25} stroke={selected === muscle ? '#FFFFFF' : 'none'}
        strokeWidth={0.6} onPress={() => onSelect(muscle)} /> : null;
    })}
  </Svg>;
}

export function MuscleDiagram({ primary, secondary }) {
  const [selected, setSelected] = useState('');
  const select = muscle => setSelected(current => current === muscle ? '' : muscle);
  const muscles = [...new Set([...primary, ...secondary])];
  return <View>
    <View style={styles.bodies}>
      <View style={styles.figure}><Body primary={primary} secondary={secondary} selected={selected} onSelect={select} /><Text style={styles.muted}>Front</Text></View>
      <View style={styles.figure}><Body back primary={primary} secondary={secondary} selected={selected} onSelect={select} /><Text style={styles.muted}>Back</Text></View>
    </View>
    <View style={styles.controls}>
      {muscles.map(muscle => <Pressable key={muscle} accessibilityRole="button" accessibilityState={{ selected: selected === muscle }}
        accessibilityLabel={`${muscle}, ${primary.includes(muscle) ? 'primary' : 'secondary'} muscle`}
        style={[styles.control, selected === muscle && styles.selected]} onPress={() => select(muscle)}>
        <Text style={primary.includes(muscle) ? styles.primary : styles.secondary}>{muscle}</Text>
      </Pressable>)}
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.muted}>{selected ?
      `${selected} · ${primary.includes(selected) ? 'primary' : 'secondary'} muscle` : 'Volt · primary   Aqua · secondary'}</Text>
  </View>;
}

const styles = StyleSheet.create({
  demo: { backgroundColor: '#14253B', borderColor: '#29435C', borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  label: { color: aqua, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  muted: { color: '#ADBDD0', fontSize: 13 },
  empty: { color: '#DCE7F3', paddingVertical: 24, lineHeight: 22 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  control: { borderWidth: 1, borderColor: '#496078', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  selected: { backgroundColor: '#25444A', borderColor: aqua },
  controlText: { color: '#F5F7FC', fontWeight: '700' },
  bodies: { flexDirection: 'row', justifyContent: 'space-evenly', marginBottom: 12, flexWrap: 'wrap' },
  figure: { alignItems: 'center' },
  primary: { color: volt, fontWeight: '700', marginBottom: 4 },
  secondary: { color: aqua, fontWeight: '700' },
});
