const test = require('node:test');
const assert = require('node:assert/strict');
const { palette, space, shape, type, columnsFor, contrast } = require('../src/design/carbon/tokens');

test('Carbon text, state and control pairs meet their contrast floor in both themes', () => {
  for (const [mode, colors] of Object.entries(palette)) {
    function check(foreground, background, minimum) {
      const ratio = contrast(colors[foreground], colors[background]);
      assert.ok(ratio >= minimum, `${mode} ${foreground}/${background} = ${ratio.toFixed(2)} < ${minimum}`);
    }
    for (const surface of ['background', 'surface', 'raised']) {
      for (const tone of ['text', 'muted', 'activity', 'training', 'recovery', 'positive', 'error']) check(tone, surface, 4.5);
      for (const tone of ['outline', 'focus']) check(tone, surface, 3);
    }
    check('onAction', 'action', 4.5);
    check('onSelected', 'selected', 4.5);
    check('disabledText', 'disabledSurface', 4.5);
    check('action', 'background', 3);
  }
});

test('Carbon spacing and type preserve minimum targets and responsive grid capacity', () => {
  assert.ok(Object.values(space).every(value => value % 4 === 0));
  assert.equal(shape.touch, 48);
  assert.ok(type.caption.fontSize >= 14);
  assert.deepEqual(type.metric.fontVariant, ['tabular-nums']);
  const viewportWidths = [320, 360, 390, 430];
  assert.deepEqual(viewportWidths.map(width => columnsFor(width - 40, 1)), [1, 2, 2, 2]);
  assert.deepEqual(viewportWidths.map(width => columnsFor(width - 40, 1.5)), [1, 1, 1, 1]);
  assert.equal(columnsFor(760, 1, 152, space.lg, 2), 2);
  assert.equal(columnsFor(0, 2), 1);
});
