import React, { useContext, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Inline, Stack } from './layout';
import { CarbonOverlayFocus, CarbonText, motion, shape, space, useCarbon, useCarbonType } from './theme';

export function CarbonIcon({ name, size = 20, tone = 'text' }) {
  const { color } = useCarbon();
  return <Ionicons name={name} size={size} color={color[tone]} accessible={false} importantForAccessibility="no"/>;
}

function Control({ label, displayLabel = label, icon, kind, disabled, loading, selected, onPress, style, role = 'button' }) {
  const { color } = useCarbon();
  const [focused, setFocused] = useState(false);
  const blocked = disabled || loading;
  const fill = disabled ? 'disabledSurface' : kind === 'primary' ? 'action' :
    selected ? 'selected' : kind === 'secondary' ? 'raised' : 'surface';
  const tone = disabled ? 'disabledText' : kind === 'primary' ? 'onAction' : selected ? 'onSelected' : 'text';
  const outline = focused ? 'focus' : !blocked && ['chip', 'secondary'].includes(kind) && !selected ? 'outline' : fill;
  return <Pressable
    accessibilityRole={role}
    accessibilityLabel={label}
    accessibilityState={{ disabled: !!blocked, busy: !!loading, selected }}
    disabled={blocked}
    focusable={!blocked}
    onFocus={() => setFocused(true)}
    onBlur={() => setFocused(false)}
    onPress={onPress}
    style={({ pressed }) => [
      styles.control,
      kind === 'icon' && styles.iconControl,
      kind === 'chip' && styles.chip,
      kind === 'nav' && styles.navControl,
      style,
      { backgroundColor: pressed && kind === 'primary' ? color.accentPressed : color[fill],
        borderColor: color[outline], opacity: pressed && kind !== 'primary' ? motion.pressedOpacity : 1 },
    ]}>
    {loading ? <ActivityIndicator color={color[tone]} accessible={false}/> :
      icon && <CarbonIcon name={icon} tone={tone} size={kind === 'icon' || kind === 'nav' ? 22 : 18}/>}
    {kind !== 'icon' && <CarbonText variant={kind === 'nav' ? 'caption' : 'button'} tone={tone} style={styles.controlText}>{displayLabel}</CarbonText>}
  </Pressable>;
}

export function PrimaryButton(props) {
  return <Control {...props} kind="primary"/>;
}

export function SecondaryButton(props) {
  return <Control {...props} kind="secondary"/>;
}

export function IconButton(props) {
  return <Control {...props} kind="icon"/>;
}

export function FilterChip({ selected = false, ...props }) {
  return <Control {...props} selected={selected} icon={selected ? 'checkmark' : props.icon} kind="chip"/>;
}

function Options({ items, value, onChange, kind, label }) {
  const { width, fontScale } = useWindowDimensions();
  const compact = kind === 'nav' && width / Math.max(1, fontScale) < items.length * 64;
  return <Inline accessibilityLabel={label} style={kind === 'nav' ? styles.navGroup : undefined}>
    {items.map(item => <Control key={item.value} label={item.label} displayLabel={compact ? item.compactLabel : undefined} icon={item.icon}
      selected={item.value === value} disabled={item.disabled} kind={kind} role="tab"
      onPress={() => onChange(item.value)} style={kind === 'nav' ? styles.navItem : undefined}/>)}
  </Inline>;
}

export function Tabs(props) {
  return <Options {...props} kind="tab"/>;
}

export function SegmentedControl(props) {
  const { color } = useCarbon();
  return <View style={[styles.segment, { backgroundColor: color.raised }]}>
    <Options {...props} kind="segment"/>
  </View>;
}

export function BottomNavigation(props) {
  const { color } = useCarbon();
  return <View style={[styles.navigation, { backgroundColor: color.surface, borderColor: color.divider }]}>
    <Options {...props} kind="nav"/>
  </View>;
}

export function FormInput({ label, hint, error, disabled = false, leadingIcon, trailing, onFocus, onBlur, ...input }) {
  const { color, mode } = useCarbon();
  const typography = useCarbonType('body');
  const setOverlayEditing = useContext(CarbonOverlayFocus);
  const [focused, setFocused] = useState(false);
  const message = error || hint;
  return <Stack gap={space.xs}>
    <CarbonText variant="label">{label}</CarbonText>
    <View style={[styles.field, {
      backgroundColor: disabled ? color.disabledSurface : color.surface,
      borderColor: error ? color.error : focused ? color.focus : color.outline,
    }]}>
      {!!leadingIcon && <CarbonIcon name={leadingIcon} tone="muted"/>}
      <TextInput keyboardAppearance={mode} {...input} accessibilityLabel={label}
        accessibilityHint={message} accessibilityState={{ disabled }}
        editable={!disabled} placeholderTextColor={color.muted} selectionColor={color.focus}
        onFocus={event => { setFocused(true); setOverlayEditing?.(true); onFocus?.(event); }}
        onBlur={event => { setFocused(false); setOverlayEditing?.(false); onBlur?.(event); }}
        style={[typography, styles.input, { color: disabled ? color.disabledText : color.text }]}/>
      {trailing}
    </View>
    {!!message && <CarbonText variant="caption" tone={error ? 'error' : 'muted'} accessibilityLiveRegion={error ? 'polite' : 'none'}>{message}</CarbonText>}
  </Stack>;
}

export function SearchField({ onClear, ...props }) {
  return <FormInput {...props} leadingIcon="search-outline" returnKeyType="search" autoCorrect={false}
    trailing={props.value && onClear ? <IconButton label="Clear search" icon="close" disabled={props.disabled} onPress={onClear}/> : null}/>;
}

export function NumericInput({ keyboardType = 'decimal-pad', ...props }) {
  return <FormInput {...props} keyboardType={keyboardType}/>;
}

export function Progress({ label, value, tone = 'activity' }) {
  const { color } = useCarbon();
  const percent = Number.isFinite(value) ? Math.round(Math.max(0, Math.min(1, value)) * 100) : 0;
  return <View accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ gap: space.sm }}>
    <CarbonText variant="label" accessible={false}>{label} · {percent}%</CarbonText>
    <View style={[styles.track, { backgroundColor: color.raised, borderColor: color.outline }]}>
      <View style={[styles.fill, { width: `${percent}%`, backgroundColor: color[tone] }]}/>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  control: {
    minHeight: shape.touch, minWidth: shape.touch, maxWidth: '100%',
    borderRadius: shape.button, borderWidth: 1, paddingHorizontal: space.md, paddingVertical: space.sm,
    flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center',
  },
  controlText: { flexShrink: 1, textAlign: 'center' },
  iconControl: { paddingHorizontal: 0 },
  chip: { borderRadius: shape.button },
  segment: { padding: space.xs, borderRadius: shape.button },
  navigation: { borderTopWidth: StyleSheet.hairlineWidth, padding: space.sm },
  navGroup: { alignItems: 'stretch' },
  navItem: { flexGrow: 1, flexShrink: 1, flexBasis: 56 },
  navControl: { flexDirection: 'column', paddingHorizontal: space.xs },
  field: {
    minHeight: shape.touch, flexDirection: 'row', alignItems: 'center', gap: space.sm,
    borderWidth: 1, borderRadius: shape.button, paddingHorizontal: space.md,
  },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: space.sm },
  track: { height: space.md, borderRadius: shape.pill, borderWidth: 1 },
  fill: { height: '100%', borderRadius: shape.pill },
});
