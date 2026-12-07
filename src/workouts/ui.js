import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

const T = require('./timing');

export const palette = { bg: '#0B101B', panel: '#151E2D', line: '#293B52', ink: '#101A10', text: '#F5F7FC', muted: '#ADBBD0', volt: '#D1FF63', aqua: '#6EE9E4', red: '#FF9E9E' };
export function feedback(success = false) {
  (success ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.selectionAsync()).catch(() => {});
}

export function Button({ label, onPress, icon, primary, selected, disabled, danger, compact, accessibilityLabel }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ disabled: !!disabled, selected }}
    disabled={disabled} onPress={() => { feedback(); onPress(); }}
    style={({ pressed }) => [s.button, compact && s.compact, primary && s.primary, selected && s.selected, (disabled || pressed) && s.dim]}>
    {icon && <Ionicons name={icon} size={compact ? 17 : 20} color={primary ? palette.ink : danger ? palette.red : palette.aqua} />}
    {!!label && <Text style={[s.buttonText, primary && s.dark, danger && s.danger]}>{label}</Text>}
  </Pressable>;
}

export function Field({ label, value, onChange, number, multiline, maxLength, editable = true }) {
  return <View style={s.field}>
    <Text style={s.muted}>{label}</Text>
    <TextInput accessibilityLabel={label} value={String(value ?? '')} onChangeText={onChange} multiline={multiline}
      maxLength={maxLength} editable={editable} keyboardType={number ? 'decimal-pad' : 'default'} style={[s.input, multiline && s.multiline]} />
  </View>;
}

export const WorkoutOverlay = createContext(null);

export function Sheet({ title, close, children }) {
  const footer = useContext(WorkoutOverlay);
  return <Modal visible onRequestClose={close} presentationStyle="fullScreen">
    <SafeAreaView style={s.full}>
      <View style={s.sheetHeader}><Text accessibilityRole="header" style={[s.heading, s.flex]}>{title}</Text>
        <Button icon="close" compact accessibilityLabel="Close" onPress={close} /></View>
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}>{children}</ScrollView>
      </KeyboardAvoidingView>
      {footer}
    </SafeAreaView>
  </Modal>;
}

export function Enter({ children }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!mounted || reduced) return;
      opacity.setValue(0.7);
      Animated.timing(opacity, { toValue: 1, duration: 210, useNativeDriver: true }).start();
    }).catch(() => {});
    return () => { mounted = false; opacity.stopAnimation(); };
  }, [opacity]);
  return <Animated.View style={[s.stack, { opacity }]}>{children}</Animated.View>;
}

function useClock(running, identity, deadline, interval = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!running) return;
    let timer;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (deadline && time >= deadline) clearInterval(timer);
    };
    if (!deadline || Date.now() < deadline) timer = setInterval(tick, interval);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') tick(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [running, identity, deadline, interval]);
  return now;
}

export function WorkoutClock({ session, compact }) {
  const now = useClock(session.pausedAt == null, session.id);
  return <Text style={compact ? [s.muted, s.dark] : s.timer}>{session.pausedAt != null ? 'Paused · ' : ''}{T.formatTime(T.elapsed(session, now))}</Text>;
}

export function RestDock({ session, preferences, onAction, monitor = true, show = true }) {
  const until = session?.restUntil || 0;
  const frozen = session?.restRemaining;
  const now = useClock(until > 0 && frozen == null, until, until, 250);
  const left = T.remaining(session, now);
  const alert = useRef({ key: null, observed: false, done: false });
  const identity = session?.restToken ? `${session.id}/${session.restToken}` : until ? `${session.id}/legacy` : null;
  useEffect(() => {
    if (!monitor) return;
    if (alert.current.key !== identity) alert.current = { key: identity, observed: false, done: false };
    if (left > 0 && identity) alert.current.observed = true;
    if (!identity || left > 0 || !until || alert.current.done || !alert.current.observed || AppState.currentState === 'background') return;
    alert.current.done = true;
    if (preferences?.vibrate !== false) feedback(true);
    if (preferences?.announce) AccessibilityInfo.announceForAccessibility('Rest complete');
  }, [identity, left, monitor, preferences, until]);
  if (!show || !left) return null;
  return <View style={s.dock}>
    <View style={s.row}>
      <View style={s.flex}><Text style={s.kicker}>{frozen != null ? 'REST PAUSED' : 'REST'}</Text><Text style={s.clock}>{T.formatTime(Math.ceil(left / 1000) * 1000)}</Text></View>
      {frozen != null ? <Button compact icon="play" accessibilityLabel="Resume rest" disabled={session.pausedAt != null} onPress={() => onAction('resume')} /> :
        <Button compact icon="pause" accessibilityLabel="Pause rest" onPress={() => onAction('pause')} />}
      <Button compact label="Skip" onPress={() => onAction('skip')} />
    </View>
    <View style={s.wrap}>
      <Button compact label="−15 s" onPress={() => onAction('adjust', -15)} />
      <Button compact label="+15 s" onPress={() => onAction('adjust', 15)} />
    </View>
  </View>;
}

export const s = StyleSheet.create({
  full: { flex: 1, backgroundColor: palette.bg },
  flex: { flex: 1 },
  stack: { gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  panel: { backgroundColor: palette.panel, borderColor: palette.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10 },
  hero: { borderRadius: 23, padding: 20, gap: 12, backgroundColor: '#172935' },
  title: { color: palette.text, fontSize: 34, fontWeight: '900', letterSpacing: -1.1 },
  heading: { color: palette.text, fontSize: 19, fontWeight: '800' },
  body: { color: palette.text, fontSize: 15, lineHeight: 21 },
  muted: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  kicker: { color: palette.aqua, fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  danger: { color: palette.red },
  dark: { color: palette.ink },
  timer: { color: palette.volt, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  clock: { color: palette.volt, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] },
  button: { flexDirection: 'row', gap: 7, minHeight: 49, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 7,
    backgroundColor: '#1B293C', borderRadius: 12, borderWidth: 1, borderColor: palette.line, flexShrink: 1 },
  compact: { paddingHorizontal: 9, minHeight: 44, minWidth: 44 },
  primary: { backgroundColor: palette.volt, borderColor: palette.volt },
  selected: { backgroundColor: '#24424A', borderColor: palette.aqua },
  dim: { opacity: 0.5 },
  buttonText: { color: palette.text, fontWeight: '800', fontSize: 14, flexShrink: 1, textAlign: 'center' },
  field: { gap: 3, flexGrow: 1, flexShrink: 1, minWidth: 80 },
  input: { backgroundColor: palette.bg, borderColor: palette.line, borderWidth: 1, borderRadius: 10, minHeight: 46, color: palette.text, padding: 9, fontSize: 17 },
  multiline: { minHeight: 85, textAlignVertical: 'top' },
  sheet: { padding: 16, paddingBottom: 36, gap: 13 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderColor: palette.line, gap: 8 },
  dock: { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: '#122535', borderTopWidth: 1, borderColor: palette.line, gap: 4 },
  rule: { borderTopWidth: 1, borderColor: palette.line, paddingTop: 10, gap: 8 },
});
