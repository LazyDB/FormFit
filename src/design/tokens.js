const apex = Object.freeze({
  dark: Object.freeze({
    background: '#101113', surface: '#171B22', raised: '#222833', field: '#171B22',
    text: '#F5F6F8', secondary: '#A6AEBD', muted: '#858D9A', border: '#38404D', divider: '#303640',
    outline: '#6D788B', accent: '#79A7FF', accentPressed: '#5E91EF', onAccent: '#101113',
    selected: '#263B5D', onSelected: '#C3D7FF',
    success: '#87C6AA', warning: '#E6BA7B', error: '#F2A0A6', health: '#88C5D4', recovery: '#BEB1E7',
    scrim: '#080A10BD', studio: '#161A20',
  }),
  light: Object.freeze({
    background: '#F2F4F8', surface: '#FFFFFF', raised: '#E7EDF6', field: '#F8FAFD',
    text: '#151C28', secondary: '#455367', muted: '#525F72', border: '#B7C3D5', divider: '#D5DDE9',
    outline: '#69788E', accent: '#245CB5', accentPressed: '#194C9D', onAccent: '#FFFFFF',
    selected: '#DAE8FF', onSelected: '#204C92',
    success: '#24694F', warning: '#795019', error: '#9F2E42', health: '#225E72', recovery: '#634991',
    scrim: '#1625378C', studio: '#161A20',
  }),
});
function applicationColors(tokens) {
  return Object.freeze({
    ...tokens, bg: tokens.background, card: tokens.surface, interactive: tokens.raised, line: tokens.border,
    ink: tokens.onAccent, lime: tokens.accent, cyan: tokens.health, gold: tokens.warning,
    violet: tokens.recovery, red: tokens.error, hero: tokens.surface, heroEnd: tokens.surface,
  });
}
const dark = applicationColors(apex.dark);
const light = applicationColors(apex.light);
const modes = ['system', 'dark', 'light'];
const spacing = Object.freeze({ xs: 4, sm: 8, md: 12, lg: 16, screen: 20, section: 24, feature: 32 });
const typography = Object.freeze({ display: 32, title: 28, heading: 20, body: 15, caption: 13, label: 11, metric: 38 });
const radii = Object.freeze({ control: 8, field: 8, panel: 12, feature: 14, sheet: 16 });
const minimumTarget = 48;
function appearanceOf(profile) {
  return modes.includes(profile?.appearance) ? profile.appearance : 'system';
}
function setAppearance(profile, mode) {
  return modes.includes(mode) && profile.appearance !== mode ? { ...profile, appearance: mode } : profile;
}
function resolveMode(preference, system) {
  return preference === 'dark' || preference === 'light' ? preference : system === 'dark' ? 'dark' : 'light';
}
function contrast(first, second) {
  function luminance(hex) {
    return [0, 2, 4].map(index => parseInt(hex.slice(index + 1, index + 3), 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      .reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0);
  }
  const a = luminance(first), b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
module.exports = { apex, dark, light, modes, spacing, typography, radii, minimumTarget, appearanceOf, setAppearance, resolveMode, contrast };
