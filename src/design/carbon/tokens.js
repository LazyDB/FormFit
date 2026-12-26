const { apex, contrast, radii, spacing, minimumTarget } = require('../tokens');
function componentColors(value) {
  return Object.freeze({ ...value, muted: value.secondary, action: value.accent, onAction: value.onAccent,
    activity: value.health, training: value.accent, positive: value.success, focus: value.accent,
    disabledSurface: value.raised, disabledText: value.secondary });
}
const palette = Object.freeze({ dark: componentColors(apex.dark), light: componentColors(apex.light) });
const space = Object.freeze({ ...spacing, gutter: spacing.screen, wide: spacing.section, section: spacing.feature, major: 40 });
const shape = Object.freeze({ button: radii.control, panel: radii.feature, pill: 999, touch: minimumTarget });
const motion = Object.freeze({ enter: 140, pressedOpacity: 0.78 });
const type = Object.freeze({
  display: { fontSize: 32, family: 'ApexBold', letterSpacing: -1 },
  title: { fontSize: 28, family: 'ApexBold', letterSpacing: -.65 },
  section: { fontSize: 20, family: 'ApexSemibold', letterSpacing: -.25 },
  body: { fontSize: 15, family: 'ApexRegular' },
  metric: { fontSize: 38, family: 'ApexSemibold', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  caption: { fontSize: 14, family: 'ApexRegular' },
  button: { fontSize: 14, family: 'ApexSemibold' },
  label: { fontSize: 13, family: 'ApexSemibold' },
  technical: { fontSize: 11, family: 'ApexSemibold', letterSpacing: 1.25 },
});

function columnsFor(width, fontScale, minimum = 152, gap = space.lg, maximum = 3) {
  return Math.max(1, Math.min(maximum, Math.floor((width + gap) / (minimum * Math.max(1, fontScale) + gap))));
}

module.exports = { palette, space, shape, motion, type, columnsFor, contrast };
