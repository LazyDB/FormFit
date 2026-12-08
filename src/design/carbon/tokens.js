const palette = Object.freeze({
  dark: Object.freeze({
    background: '#111311', surface: '#1D211F', raised: '#282D29',
    text: '#F5F5EF', muted: '#A4AAA4', action: '#E0FF58', onAction: '#171D08',
    activity: '#91C8F6', training: '#FF9865', recovery: '#BAADE9', positive: '#91B59B',
    error: '#FFAAA4', focus: '#91C8F6', outline: '#77817A',
    divider: '#363E38', disabledSurface: '#282D29', disabledText: '#A4AAA4',
    selected: '#E0FF58', onSelected: '#171D08', scrim: '#080A09B8',
  }),
  light: Object.freeze({
    background: '#F5F0E7', surface: '#FFF9F1', raised: '#EBE3D7',
    text: '#23231D', muted: '#55584E', action: '#33451D', onAction: '#F5FFC9',
    activity: '#205A82', training: '#8D3E22', recovery: '#604D85', positive: '#335D45',
    error: '#9B332C', focus: '#205A82', outline: '#777769',
    divider: '#D8CDBC', disabledSurface: '#EBE3D7', disabledText: '#55584E',
    selected: '#DFE9C6', onSelected: '#273916', scrim: '#201D18A6',
  }),
});

const space = Object.freeze({ xs: 4, sm: 8, md: 12, lg: 16, gutter: 20, wide: 24, section: 32, major: 40 });
const shape = Object.freeze({ button: 8, panel: 16, pill: 999, touch: 48 });
const motion = Object.freeze({ enter: 160, pressedOpacity: 0.78 });
const type = Object.freeze({
  display: { fontSize: 44, family: 'CarbonDisplay' },
  title: { fontSize: 32, family: 'CarbonDisplay' },
  section: { fontSize: 24, family: 'CarbonDisplay' },
  body: { fontSize: 17, family: 'CarbonBody' },
  metric: { fontSize: 36, family: 'CarbonDisplay', fontVariant: ['tabular-nums'] },
  caption: { fontSize: 14, family: 'CarbonBody' },
  button: { fontSize: 16, family: 'CarbonStrong' },
  label: { fontSize: 15, family: 'CarbonStrong' },
});

function columnsFor(width, fontScale, minimum = 152, gap = space.lg, maximum = 3) {
  return Math.max(1, Math.min(maximum, Math.floor((width + gap) / (minimum * Math.max(1, fontScale) + gap))));
}

function contrast(a, b) {
  function luminance(hex) {
    const rgb = hex.slice(1).match(/../g).map(part => parseInt(part, 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  }
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

module.exports = { palette, space, shape, motion, type, columnsFor, contrast };
