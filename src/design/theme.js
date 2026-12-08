import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Appearance, useColorScheme } from 'react-native';
const { dark, light, resolveMode } = require('./tokens');

const Theme = createContext({ colors: dark, mode: 'dark' });

export function ThemeProvider({ preference, children }) {
  const system = useColorScheme();
  useEffect(() => { Appearance.setColorScheme('unspecified'); }, []);
  const mode = resolveMode(preference, system);
  const value = useMemo(() => ({ mode, colors: mode === 'light' ? light : dark }), [mode]);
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
