import React, { forwardRef } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput } from 'react-native';
import { useTheme } from './theme';

function useFont(style) {
  const { fontsReady } = useTheme();
  if (!fontsReady) return style;
  const { fontFamily, fontStyle, fontWeight } = StyleSheet.flatten(style) || {};
  if (fontFamily || fontStyle === 'italic') return style;
  const weight = fontWeight === 'bold' ? 700 : Number(fontWeight);
  const family = weight >= 700 ? 'ApexBold' : weight >= 500 ? 'ApexSemibold' : 'ApexRegular';
  return [style, { fontFamily: family, fontWeight: 'normal' }];
}

export const Text = forwardRef(function Text({ style, ...props }, ref) {
  return <NativeText ref={ref} {...props} style={useFont(style)}/>;
});

export const TextInput = forwardRef(function TextInput({ style, selectionColor, ...props }, ref) {
  const { colors } = useTheme();
  return <NativeTextInput ref={ref} {...props} selectionColor={selectionColor ?? colors.accent} style={useFont(style)}/>;
});
