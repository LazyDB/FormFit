import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Text, useColorScheme } from 'react-native';
import { useFonts } from 'expo-font';

export const { palette, space, shape, motion, type, columnsFor } = require('./tokens');

const fonts = {
  CarbonDisplay: require('../../../assets/carbon/BarlowCondensed-Bold.ttf'),
  CarbonBody: require('../../../assets/carbon/Barlow-Regular.ttf'),
  CarbonStrong: require('../../../assets/carbon/Barlow-SemiBold.ttf'),
};
export const CarbonOverlayFocus = createContext(null);

const Carbon = createContext({ mode: 'dark', color: palette.dark, fontsReady: false, reducedMotion: true });

export function CarbonProvider({ mode, children }) {
  const system = useColorScheme();
  const resolved = (mode ?? system) === 'light' ? 'light' : 'dark';
  const [fontsReady, fontError] = useFonts(fonts);
  const [reducedMotion, setReducedMotion] = useState(true);
  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      changed = true;
      setReducedMotion(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active && !changed) setReducedMotion(value);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return <Carbon.Provider value={{ mode: resolved, color: palette[resolved], fontsReady, fontError, reducedMotion }}>
    {children}
  </Carbon.Provider>;
}

export const useCarbon = () => useContext(Carbon);

export function useCarbonType(variant) {
  const { fontsReady } = useCarbon();
  const { family, ...style } = type[variant];
  return [style, fontsReady ? { fontFamily: family } : { fontWeight: family === 'CarbonBody' ? '400' : '700' }];
}

export function CarbonText({ variant = 'body', tone = 'text', style, ...props }) {
  const { color } = useCarbon();
  const typography = useCarbonType(variant);
  return <Text {...props} style={[typography, { color: color[tone] }, style]}/>;
}

export function Enter({ children }) {
  const { reducedMotion } = useCarbon();
  const opacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(1);
      return undefined;
    }
    const animation = Animated.timing(opacity, { toValue: 1, duration: motion.enter, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [opacity, reducedMotion]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}
