import React, { Children, useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardScrollView } from '../KeyboardScrollView';
import { columnsFor, space, useCarbon } from './theme';

export function CarbonScreen({ header, footer, navigation, children, style }) {
  const { color, reducedMotion } = useCarbon();
  const { width } = useWindowDimensions();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const margin = width < 350 ? space.lg : width < 400 ? space.gutter : space.wide;
  return <SafeAreaView style={[styles.screen, { backgroundColor: color.background }, style]}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.viewport}>
      {header && <View style={{ paddingHorizontal: margin }}>{header}</View>}
      <KeyboardScrollView style={styles.viewport} animateKeyboardScroll={!reducedMotion}
        contentContainerStyle={[styles.content, { paddingHorizontal: margin }]}>
        {children}
      </KeyboardScrollView>
      {footer && <View style={[styles.footer, { paddingHorizontal: margin, borderColor: color.divider }]}>{footer}</View>}
      {!keyboardVisible && navigation}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function Stack({ gap = space.md, style, children, ...props }) {
  return <View {...props} style={[{ gap, minWidth: 0 }, style]}>{children}</View>;
}

export function Inline({ gap = space.sm, style, children, ...props }) {
  return <View {...props} style={[styles.inline, { gap }, style]}>{children}</View>;
}

export function Grid({ children, minimum, maximum, gap = space.lg }) {
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const columns = columnsFor(width, fontScale, minimum, gap, maximum);
  const cellWidth = columns === 1 ? '100%' : Math.floor((width - gap * (columns - 1)) / columns);
  return <View style={[styles.inline, { gap, alignItems: 'stretch' }]} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {Children.map(children, child => child && <View style={{ width: cellWidth, minWidth: 0 }}>{child}</View>)}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  viewport: { flex: 1, minHeight: 0 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingTop: space.wide, paddingBottom: space.major, gap: space.section },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: space.sm },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minWidth: 0 },
});
