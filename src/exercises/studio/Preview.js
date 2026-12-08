import React, { memo } from 'react';
import { Image } from 'react-native';
const previews = require('./preview-assets');

export const ExercisePreview = memo(function ExercisePreview({ id }) {
  return <Image source={previews[id]} style={{ width: 48, height: 48, borderRadius: 8 }} resizeMode="cover"
    accessible={false} importantForAccessibility="no" />;
});
