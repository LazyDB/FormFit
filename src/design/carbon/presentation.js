import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View, findNodeHandle, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardScrollView } from '../KeyboardScrollView';
import { CarbonIcon, IconButton, PrimaryButton, SecondaryButton } from './controls';
import { Inline, Stack } from './layout';
import { CarbonOverlayFocus, CarbonText, shape, space, useCarbon } from './theme';

export function ScreenHeader({ title, subtitle, onBack, action }) {
  return <Inline style={{ paddingVertical: space.sm }}>
    {onBack && <IconButton label="Go back" icon="arrow-back-outline" onPress={onBack}/>}
    <Stack gap={space.xs} style={{ flex: 1, minWidth: 100 }}>
      <CarbonText variant="title" accessibilityRole="header">{title}</CarbonText>
      {!!subtitle && <CarbonText tone="muted" variant="caption">{subtitle}</CarbonText>}
    </Stack>
    {action}
  </Inline>;
}

export function SectionHeader({ title, description, action }) {
  return <Inline style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
    <Stack gap={space.xs} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 156 }}>
      <CarbonText variant="section" accessibilityRole="header">{title}</CarbonText>
      {!!description && <CarbonText tone="muted">{description}</CarbonText>}
    </Stack>
    {action}
  </Inline>;
}

export function Metric({ label, value, unit, tone = 'text' }) {
  const { color } = useCarbon();
  return <Stack gap={space.xs} accessible accessibilityLabel={`${label}, ${value}${unit ? ' ' + unit : ''}`}
    style={{ borderTopWidth: 2, borderColor: color.divider, paddingTop: space.sm }}>
    <CarbonText variant="label" tone="muted">{label}</CarbonText>
    <Inline gap={space.xs} style={{ alignItems: 'baseline' }}>
      <CarbonText variant="metric" tone={tone} style={{ flexShrink: 1 }}>{value}</CarbonText>
      {!!unit && <CarbonText variant="caption" tone="muted">{unit}</CarbonText>}
    </Inline>
  </Stack>;
}

export function ListRow({ title, detail, icon, onPress, disabled = false, selected }) {
  const { color } = useCarbon();
  const [focused, setFocused] = useState(false);
  const body = <>
    {!!icon && <CarbonIcon name={icon} tone="muted"/>}
    <Stack gap={space.xs} style={{ flex: 1 }}>
      <CarbonText variant="label">{title}</CarbonText>
      {!!detail && <CarbonText variant="caption" tone="muted">{detail}</CarbonText>}
    </Stack>
    {!!onPress && <CarbonIcon name={selected ? 'checkmark' : 'chevron-forward'} tone="muted"/>}
  </>;
  const row = [styles.row, { borderColor: focused ? color.focus : color.divider }];
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}. ${detail}` : title}
    accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => [row, { backgroundColor: disabled || pressed || selected ? color.raised : color.background }]}>{body}</Pressable> :
    <View style={row}>{body}</View>;
}

export function Status({ kind, title, detail, action, onAction }) {
  const { color } = useCarbon();
  const isError = kind === 'error';
  return <Stack gap={space.sm} style={[styles.status, { backgroundColor: color.surface }]}>
    <Inline>
      {kind === 'loading' ? <ActivityIndicator color={color.activity} accessible={false}/> :
        <CarbonIcon name={isError ? 'alert-circle-outline' : 'layers-outline'} tone={isError ? 'error' : 'muted'}/>}
      <CarbonText variant="label" tone={isError ? 'error' : 'text'} accessibilityLiveRegion="polite" style={{ flex: 1 }}>{title}</CarbonText>
    </Inline>
    {!!detail && <CarbonText tone="muted">{detail}</CarbonText>}
    {!!action && <SecondaryButton label={action} onPress={onAction}/>}
  </Stack>;
}

function Overlay({ visible, onClose, title, children, bottom }) {
  const { color, reducedMotion } = useCarbon();
  const { height } = useWindowDimensions();
  const closeControl = useRef(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!visible) {
      setEditing(false);
      return undefined;
    }
    const hide = Keyboard.addListener('keyboardDidHide', () => setEditing(false));
    return () => hide.remove();
  }, [visible]);
  // Android's transparent dialog can overlay the IME without resizing its content root.
  const dockEditing = Platform.OS === 'android' && editing;
  return <Modal visible={visible} transparent animationType={reducedMotion ? 'none' : 'fade'}
    statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']}
    onRequestClose={onClose} onShow={() => {
      const target = findNodeHandle(closeControl.current);
      if (target) AccessibilityInfo.setAccessibilityFocus(target);
    }}>
    <SafeAreaView style={[styles.modal, { backgroundColor: color.scrim }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.modal, { justifyContent: dockEditing ? 'flex-start' : bottom ? 'flex-end' : 'center' }]}>
        <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={onClose}/>
        <View accessibilityViewIsModal accessibilityLabel={title}
          style={[styles.panel, !bottom && { width: '92%' }, { backgroundColor: color.surface, maxHeight: height * (dockEditing ? 0.42 : 0.82) }]}>
          <View ref={closeControl} accessible accessibilityRole="header" accessibilityLabel={title}>
            <CarbonText variant="title">{title}</CarbonText>
          </View>
          <KeyboardScrollView animateKeyboardScroll={!reducedMotion} style={styles.modalScroll}>
            <CarbonOverlayFocus.Provider value={setEditing}>{children}</CarbonOverlayFocus.Provider>
          </KeyboardScrollView>
          {bottom && <SecondaryButton label="Close sheet" onPress={onClose}/>}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

export function BottomSheet(props) {
  return <Overlay {...props} bottom/>;
}

export function Dialog({ visible, title, detail, onClose, confirmLabel, onConfirm }) {
  return <Overlay visible={visible} title={title} onClose={onClose}>
    <Stack>
      <CarbonText>{detail}</CarbonText>
      <PrimaryButton label={confirmLabel} onPress={onConfirm}/>
      <SecondaryButton label="Cancel" onPress={onClose}/>
    </Stack>
  </Overlay>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: shape.touch, borderBottomWidth: 1 },
  status: { padding: space.lg, borderRadius: shape.button },
  modal: { flex: 1 },
  panel: { alignSelf: 'center', width: '100%', maxWidth: 560, borderRadius: shape.panel, padding: space.gutter, gap: space.md },
  modalScroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
});
