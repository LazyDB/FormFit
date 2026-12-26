import { KeyboardScrollView } from '../design/KeyboardScrollView';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Modal, Platform, Pressable, StyleSheet, View, KeyboardAvoidingView } from 'react-native';
import { Text, TextInput } from '../design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { themedStyles, useTheme } from '../design/theme';
const { dark, spacing, typography, radii, minimumTarget } = require('../design/tokens');
const T = require('./timing');

const workoutPalette = colors => ({ ...colors, panel: colors.card, volt: colors.lime, aqua: colors.cyan });
export const palette = workoutPalette(dark);
export function feedback(success = false) {
  (success ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.selectionAsync()).catch(() => {});
}

export function Button({ label, onPress, icon, primary, selected, disabled, danger, compact, accessibilityLabel }) {
  const { s, palette } = useWorkoutTheme();

  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ disabled: !!disabled, selected }}
    disabled={disabled} onPress={() => { feedback(); onPress(); }}
    style={({ pressed }) => [s.button, compact && s.compact, primary && s.primary,
      selected && s.selected, disabled && s.dim, pressed && (primary ? s.primaryPressed : s.pressed)]}>
    {icon && <Ionicons name={icon} size={compact ? 17 : 20} color={primary ? palette.ink : danger ? palette.red : selected ? palette.onSelected : palette.secondary} accessible={false}/>}
    {!!label && <Text style={[s.buttonText, primary && s.dark, danger && s.danger]}>{label}</Text>}
  </Pressable>;
}

export function Field({ label, value, onChange, number, multiline, maxLength, editable = true }) {
  const { s } = useWorkoutTheme();
  const [focused, setFocused] = useState(false);

  return <View style={s.field}>
    <Text style={s.muted}>{label}</Text>
    <TextInput accessibilityLabel={label} value={String(value ?? '')} onChangeText={onChange} multiline={multiline}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      maxLength={maxLength} editable={editable} keyboardType={number ? 'decimal-pad' : 'default'}
      style={[s.input, number && s.numeric, multiline && s.multiline, focused && s.focused, !editable && s.inputReadOnly]} />
  </View>;
}

export const WorkoutOverlay = createContext(null);

export function Sheet({ title, close, children, bottom = false, contentKey, closeLabel = 'Close' }) {
  const { s } = useWorkoutTheme();

  const footer = useContext(WorkoutOverlay);
  const panel = <SafeAreaView style={bottom ? s.bottomSheet : s.full} accessibilityViewIsModal>
    <View style={s.sheetHeader}><Text accessibilityRole="header" style={[s.heading, s.flex]}>{title}</Text>
      <Button icon={closeLabel==='Back'?'arrow-back':'close'} compact accessibilityLabel={closeLabel} onPress={close} /></View>
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <KeyboardScrollView key={contentKey} style={s.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}>{children}</KeyboardScrollView>
    </KeyboardAvoidingView>
    {footer}
  </SafeAreaView>;
  return <Modal visible onRequestClose={close} transparent={bottom} presentationStyle={bottom ? 'overFullScreen' : 'fullScreen'}>
    {bottom ? <View style={s.sheetBackdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
      {panel}
    </View> : panel}
  </Modal>;
}

export function Enter({ children }) {
  const { s } = useWorkoutTheme();

  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!mounted || reduced) return;
      opacity.setValue(0.7);
      Animated.timing(opacity, { toValue: 1, duration: 140, useNativeDriver: true }).start();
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

export function WorkoutClock({ session, compact, render }) {
  const { s } = useWorkoutTheme();

  const now = useClock(session.pausedAt == null, session.id);
  const label = (session.pausedAt != null ? 'Paused · ' : '') + T.formatTime(T.elapsed(session, now));
  return render ? render(label) : <Text style={compact ? s.clock : s.timer}>{label}</Text>;
}

export function RestDock({ session, preferences, onAction, monitor = true, show = true }) {
  const { s } = useWorkoutTheme();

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
    <View style={s.wrap}>
      <View style={s.restClock}><Text style={s.kicker}>{frozen != null ? 'REST PAUSED' : 'REST'}</Text><Text style={s.clock}>{T.formatTime(Math.ceil(left / 1000) * 1000)}</Text></View>
      {frozen != null ? <Button compact icon="play" accessibilityLabel="Resume rest" disabled={session.pausedAt != null} onPress={() => onAction('resume')} /> :
        <Button compact icon="pause" accessibilityLabel="Pause rest" onPress={() => onAction('pause')} />}
      <Button compact label="Skip" onPress={() => onAction('skip')} />
      <Button compact label="−15" accessibilityLabel="Subtract 15 seconds from rest" onPress={() => onAction('adjust', -15)} />
      <Button compact label="+15" accessibilityLabel="Add 15 seconds to rest" onPress={() => onAction('adjust', 15)} />
    </View>
  </View>;
}

function createStyles(palette) { return StyleSheet.create({
  full: { flex: 1, backgroundColor: palette.bg },
  flex: { flex: 1, minWidth: 0 },
  scroll: { flex: 1, minHeight: 0 },
  stack: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  panel: { backgroundColor: palette.panel, borderColor: palette.divider, borderWidth: 1, borderRadius: radii.panel, padding: spacing.lg, gap: spacing.md },
  hero: { borderRadius: radii.feature, borderWidth: 1, borderColor: palette.border, padding: spacing.lg, gap: spacing.md, backgroundColor: palette.surface },
  title: { color: palette.text, fontSize: typography.title, fontWeight: '700', letterSpacing: -.65 },
  heading: { color: palette.text, fontSize: typography.heading, fontWeight: '600', letterSpacing: -.25 },
  body: { color: palette.text, fontSize: 15, lineHeight: 21 },
  muted: { color: palette.secondary, fontSize: 13, lineHeight: 19 },
  kicker: { color: palette.secondary, fontSize: 11, fontWeight: '600', letterSpacing: 1.2 },
  danger: { color: palette.red },
  dark: { color: palette.ink },
  timer: { color: palette.volt, fontSize: 36, fontWeight: '600', fontVariant: ['tabular-nums'] },
  clock: { color: palette.volt, fontSize: 21, fontWeight: '600', fontVariant: ['tabular-nums'] },
  button: { flexDirection: 'row', gap: 7, minHeight: 49, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 7,
    backgroundColor: palette.interactive, borderRadius: radii.control, borderWidth: 1, borderColor: palette.line, flexShrink: 1 },
  compact: { paddingHorizontal: 9, minHeight: minimumTarget, minWidth: minimumTarget },
  primary: { backgroundColor: palette.volt, borderColor: palette.volt },
  primaryPressed: { backgroundColor: palette.accentPressed, borderColor: palette.accentPressed },
  selected: { backgroundColor: palette.selected, borderColor: palette.accent },
  dim: { opacity: 0.62 },
  pressed: { opacity: 0.75 },
  buttonText: { color: palette.text, fontWeight: '600', fontSize: 14, flexShrink: 1, textAlign: 'center' },
  field: { gap: 3, flexGrow: 1, flexShrink: 1, minWidth: 80 },
  input: { backgroundColor: palette.field, borderColor: palette.outline, borderWidth: 1, borderRadius: radii.field, minHeight: minimumTarget, color: palette.text, padding: spacing.md, fontSize: 15 },
  numeric: { fontVariant: ['tabular-nums'], fontWeight: '600' },
  focused: { borderColor: palette.accent },
  inputReadOnly: { borderColor: palette.divider, color: palette.secondary },
  multiline: { minHeight: 85, textAlignVertical: 'top' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: palette.scrim },
  bottomSheet: { height: '80%', minHeight: 0, backgroundColor: palette.bg, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet },
  sheet: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: spacing.screen, paddingBottom: spacing.feature, gap: spacing.lg },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.screen, paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderColor: palette.divider, gap: spacing.sm },
  restClock: { flexGrow: 1, minWidth: 55 },
  dock: { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: palette.surface, borderTopWidth: 1, borderColor: palette.line, gap: 4 },
  rule: { borderTopWidth: 1, borderColor: palette.line, paddingTop: 10, gap: 8 },
}); }
export const s = createStyles(palette);
const useWorkoutStyles = themedStyles(colors => createStyles(workoutPalette(colors)));
export function useWorkoutTheme() {
  const { colors } = useTheme();
  const s = useWorkoutStyles();
  const palette = React.useMemo(() => workoutPalette(colors), [colors]);
  return { s, palette };
}
