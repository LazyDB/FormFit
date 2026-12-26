import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { selectionAsync } from 'expo-haptics';
import { Text } from './Text';
import { useTheme } from './theme';

const { minimumTarget, radii, spacing } = require('./tokens');

export function SectionTitle({ children, detail, action }) {
  const { colors } = useTheme();
  return <View style={styles.section}>
    <View style={styles.sectionCopy}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{children}</Text>
      {!!detail && <Text style={[styles.detail, { color: colors.secondary }]}>{detail}</Text>}
    </View>
    {action}
  </View>;
}

export function SectionTabs({ label, items, selected, onChange }) {
  const { colors } = useTheme();
  return <View accessibilityLabel={label} style={[styles.tabs, { borderColor: colors.divider }]}>
    {items.map(item => {
      const active = item === selected;
      return <Pressable key={item} accessibilityRole="tab" accessibilityLabel={item}
        accessibilityState={{ selected: active }} onPress={() => { selectionAsync().catch(() => {}); onChange(item); }}
        style={({ pressed }) => [styles.tab, {
          backgroundColor: pressed ? colors.raised : active ? colors.selected : 'transparent',
          borderColor: active ? colors.accent : 'transparent',
        }]}>
        <Text style={[styles.tabText, { color: active ? colors.onSelected : colors.secondary }]}>{item}</Text>
      </Pressable>;
    })}
  </View>;
}

export function ProgressTrack({ label, value, tone = 'accent' }) {
  const { colors } = useTheme();
  const percent = Math.round(Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0)) * 100);
  return <View accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityValue={{ min: 0, max: 100, now: percent }} style={[styles.track, { backgroundColor: colors.raised }]}>
    <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors[tone] }]}/>
  </View>;
}

export function TickGauge({ states, label, size = 84, tone = 'accent' }) {
  const { colors } = useTheme();
  return <View accessible accessibilityLabel={label} style={{ width: size, height: size * .78 }}>
    <Svg width="100%" height="100%" viewBox="0 0 100 78" pointerEvents="none">
      {states.map((active, index) => {
        const angle = Math.PI * (.84 + 1.32 * index / Math.max(1, states.length - 1));
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        const inner = index % 3 === 0 ? 32 : 36;
        return <Line key={index} x1={50+x*inner} y1={56+y*inner} x2={50+x*44} y2={56+y*44}
          stroke={active ? colors[tone] : colors.outline} strokeOpacity={active ? 1 : .65} strokeWidth={2.5}/>;
      })}
      <Line x1={41} y1={56} x2={59} y2={56} stroke={colors.divider} strokeWidth={2}/>
    </Svg>
  </View>;
}

export function NavigationItem({ label, caption, icon, selected, onPress }) {
  const { colors } = useTheme();
  const color = selected ? colors.accent : colors.secondary;
  return <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }}
    onPress={onPress} style={({ pressed }) => [styles.navItem, { backgroundColor: pressed ? colors.raised : 'transparent' }]}>
    <View style={[styles.navIndicator, { backgroundColor: selected ? colors.accent : 'transparent' }]}/>
    <Ionicons name={icon} size={21} color={color} accessible={false}/>
    <Text style={[styles.navLabel, { color }]}>{caption}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  section: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  sectionCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 144, gap: spacing.xs },
  title: { fontSize: 20, fontWeight: '600', letterSpacing: -.35 },
  detail: { fontSize: 13 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, borderBottomWidth: 1, paddingBottom: spacing.sm },
  tab: { paddingHorizontal: spacing.md, minHeight: minimumTarget, borderBottomWidth: 2,
    justifyContent: 'center', borderTopLeftRadius: radii.control, borderTopRightRadius: radii.control },
  tabText: { fontSize: 13, fontWeight: '600' },
  track: { minHeight: 5, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 5, borderRadius: 2 },
  navItem: { flex: 1, minWidth: 0, minHeight: 52, alignItems: 'center', justifyContent: 'center',
    borderRadius: radii.control, paddingHorizontal: 2, paddingTop: 7, paddingBottom: 4, gap: 3 },
  navIndicator: { position: 'absolute', top: 0, width: 24, height: 2, borderRadius: 1 },
  navLabel: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
});
