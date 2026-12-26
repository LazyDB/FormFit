import React, { Component, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Text } from '../../design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../design/theme';

const { checkpointIds } = require('./checkpoint');
const studioMode = process.env.EXPO_PUBLIC_FORMFIT_STUDIO_MODE;
const loadTimeoutMs = 10000;

export function canOpenStudio(id) {
  if (studioMode === 'off') return false;
  if (studioMode === 'checkpoint' && !checkpointIds.includes(id)) return false;
  if (studioMode === 'pilot' && id !== 'curl') return false;
  return require('./manifest.json').some(entry => entry.id === id && entry.format === 'interactive-3d');
}

function StudioFallback({ colors, close, exercise, message }) {
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView contentContainerStyle={styles.fallback}>
      <Text accessibilityRole="alert" style={{ color: colors.text }}>{message}</Text>
      <Action label="Close studio" onPress={close}/>
      <Text accessibilityRole="header" style={{ color: colors.text }}>Setup</Text>
      <Text style={{ color: colors.text }}>{exercise.setup.join(' ')}</Text>
      <Text accessibilityRole="header" style={{ color: colors.text }}>Execution</Text>
      <Text style={{ color: colors.text }}>{exercise.execution.join(' ')}</Text>
    </ScrollView>
  </SafeAreaView>;
}

class StudioBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error, info) {
    console.warn('[Athlune Studio] Player failed', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <StudioFallback {...this.props} message="The 3D demonstration could not open. Follow the written guide below."/>;
  }
}

function Action({ label, onPress }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.action, { backgroundColor: pressed ? colors.raised : colors.surface, borderColor: colors.border }]}>
    <Ionicons name={label === 'Open 3D demonstration' ? 'cube-outline' : 'close-outline'} size={18} color={colors.accent} accessible={false}/>
    <Text style={[styles.actionLabel, { color: colors.text }]}>{label}</Text>
  </Pressable>;
}

function OpenPlayer({ exercise, onExit, colors }) {
  const [Player, setPlayer] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    const timeout = setTimeout(() => {
      fail(new Error('3D demonstration initialization timed out'), 'The 3D demonstration took too long to load.');
    }, loadTimeoutMs);
    function fail(reason, message) {
      if (!active) return;
      active = false;
      clearTimeout(timeout);
      console.warn('[Athlune Studio] Could not load player', reason);
      setMessage(message);
    }

    import('./Player').then(({ Exercise3DPlayer }) => {
      if (!active) return;
      clearTimeout(timeout);
      setPlayer(() => Exercise3DPlayer);
    }).catch(reason => fail(reason, 'The 3D demonstration failed to load.'));

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, []);

  if (message) return <StudioFallback exercise={exercise} colors={colors} close={onExit}
    message={message + ' Follow the written guide below.'}/>;
  if (!Player) return <SafeAreaView style={[styles.fallback, { flex: 1, backgroundColor: colors.bg }]}>
    <ActivityIndicator accessibilityLabel="Loading 3D demonstration" color={colors.text}/>
    <Action label="Close studio" onPress={onExit}/>
  </SafeAreaView>;
  return <Player exercise={exercise} onExit={onExit}/>;
}

export function StudioEntry({ exercise, showUnavailable = false }) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  const close = () => setOpen(false);
  if (!canOpenStudio(exercise.id)) return showUnavailable ? <Text style={{ color: colors.secondary }}>Interactive 3D is unavailable for this exercise.</Text> : null;
  return <>
    <Action label="Open 3D demonstration" onPress={() => setOpen(true)}/>
    {open && <Modal visible animationType="none" onRequestClose={close} presentationStyle="fullScreen">
      <StudioBoundary colors={colors} close={close} exercise={exercise}>
        <OpenPlayer exercise={exercise} colors={colors} onExit={close}/>
      </StudioBoundary>
    </Modal>}
  </>;
}

const styles = StyleSheet.create({
  action: { minHeight: 48, padding: 12, borderRadius: 8, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionLabel: { flex: 1, fontWeight: '600', fontSize: 14 },
  fallback: { flex: 1, padding: 20, gap: 16 },
});
