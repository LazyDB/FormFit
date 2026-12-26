import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { useFonts } from 'expo-font';
const { dark, light, resolveMode } = require('./tokens');

const fonts = {
  ApexRegular: require('../../assets/apex/Inter-Regular.ttf'),
  ApexSemibold: require('../../assets/apex/Inter-SemiBold.ttf'),
  ApexBold: require('../../assets/apex/Inter-Bold.ttf'),
};
const Theme = createContext({ colors: dark, mode: 'dark', fontsReady: false });

export function ThemeProvider({ preference, children }) {
  const system = useColorScheme();
  const [fontsReady, fontError] = useFonts(fonts);
  useEffect(() => { Appearance.setColorScheme('unspecified'); }, []);
  const mode = resolveMode(preference, system);
  const value = useMemo(() => ({ mode, colors: mode === 'light' ? light : dark, fontsReady, fontError }), [mode, fontsReady, fontError]);
  return <Theme.Provider value={value}>{children}</Theme.Provider>;
}

export function useTheme() {
  return useContext(Theme);
}

export function themedStyles(factory) {
  const cache = new WeakMap();
  return function useStyles() {
    const { colors } = useTheme();
    if (!cache.has(colors)) cache.set(colors, factory(colors));
    return cache.get(colors);
  };
}
