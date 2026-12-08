const dark = Object.freeze({
  bg: '#101214', surface: '#15181B', card: '#1B1F23', interactive: '#252A2F', line: '#30363B',
  text: '#F4F5F2', secondary: '#A9B0B7', muted: '#A9B0B7',
  lime: '#C6F65C', cyan: '#86D7E5', violet: '#B8A9F4', gold: '#F2BD79', red: '#F28C92',
  ink: '#101214', selected: '#334124', onSelected: '#C6F65C', hero: '#20291C', heroEnd: '#15181B',
});
const light = Object.freeze({
  bg: '#F7F5EF', surface: '#EFEEE7', card: '#FFFFFF', interactive: '#E6E8DF', line: '#C4C8BC',
  text: '#20251F', secondary: '#48524A', muted: '#50594F',
  lime: '#386409', cyan: '#1B6070', violet: '#59489C', gold: '#814909', red: '#A42D3D',
  ink: '#FFFFFF', selected: '#DCEAC9', onSelected: '#294806', hero: '#ECF2E1', heroEnd: '#FFFFFF',
});
const modes = ['system', 'dark', 'light'];
const spacing = Object.freeze({ xs: 4, sm: 8, md: 12, lg: 16, screen: 20, section: 24, feature: 32 });
const typography = Object.freeze({ display: 36, title: 28, heading: 20, body: 15, caption: 13, metric: 30 });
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
module.exports = { dark, light, modes, spacing, typography, minimumTarget, appearanceOf, setAppearance, resolveMode, contrast };
