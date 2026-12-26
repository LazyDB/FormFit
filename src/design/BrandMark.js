import React from 'react';
import { Image } from 'react-native';
import { useTheme } from './theme';

const darkLogo = require('../../assets/brand-mark.png');
const lightLogo = require('../../assets/athlune/logo-light-transparent.png');

export function BrandMark({ size }) {
  const { mode } = useTheme();
  return <Image source={mode === 'light' ? lightLogo : darkLogo}
    style={{ width: size, height: size }} resizeMode="contain" accessible={false}/>;
}
