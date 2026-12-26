import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { useTheme } from './theme';
const { minimumTarget, spacing, typography } = require('./tokens');

export function Disclosure({ title, detail, children, initial = false }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(initial);
  return <View style={[styles.group, { borderColor: colors.line }]}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)} style={styles.button}>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={{ color: colors.text, fontSize: typography.body, fontWeight: '700' }}>{title}</Text>
        {!!detail && <Text style={{ color: colors.secondary, fontSize: typography.caption }}>{detail}</Text>}
      </View>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} color={colors.secondary} size={18} />
    </Pressable>
    {open && <View style={styles.content}>{children}</View>}
  </View>;
}

const styles = StyleSheet.create({
  group: { borderBottomWidth: StyleSheet.hairlineWidth },
  button: { minHeight: minimumTarget, paddingVertical: spacing.md, gap: spacing.md, flexDirection: 'row', alignItems: 'center' },
  content: { paddingBottom: spacing.lg, gap: spacing.md },
});
