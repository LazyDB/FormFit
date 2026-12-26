const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const { apex, contrast, minimumTarget, radii } = require('../src/design/tokens');
const { weekEnding } = require('../src/today/model');
const { trainingDays, stepSeries } = require('../src/today/presentation');

test('Apex controls, semantic colours and text remain legible in dark and light', () => {
  for (const colors of Object.values(apex)) {
    for (const accent of ['accent','accentPressed']) assert.ok(contrast(colors.onAccent, colors[accent]) >= 4.5);
    assert.ok(contrast(colors.onSelected, colors.selected) >= 4.5);
    assert.ok(contrast(colors.outline, colors.field) >= 3);
    for (const surface of ['background','surface','raised']) {
      for (const tone of ['text','secondary','accent','health','success','warning','error','recovery']) {
        assert.ok(contrast(colors[tone], colors[surface]) >= 4.5, `${tone} on ${surface}`);
      }
    }
  }
  assert.equal(minimumTarget, 48);
  assert.ok(radii.control >= 8 && radii.control <= 10);
});

test('training gauge counts distinct recorded days within the visible week', () => {
  const week = weekEnding('2026-12-10','2026-12-10');
  assert.deepEqual(trainingDays(week, [
    { date: '2026-12-01' }, { date: '2026-12-04' }, { date: '2026-12-07' }, { date: '2026-12-07' },
  ]), ['2026-12-04','2026-12-07']);
  assert.deepEqual(trainingDays(week, []), []);
});

test('activity chart preserves missing days, explicit zero and the configured source', () => {
  const user = { days: { '2026-12-08': { steps: 4150, stepsLogged: true }, '2026-12-10': { steps: 0, stepsLogged: true } } };
  const health = { granted: ['Steps'], buckets: { Steps: { '2026-12-08': { value: 5500 } } } };
  assert.deepEqual(stepSeries(user, health, '2026-12-10').map(point => point.value), [null,null,null,null,5500,null,0]);
  assert.equal(stepSeries({ ...user, healthPrefs: { steps: 'manual' } }, health, '2026-12-10')[4].value, 4150);
});

test('Apex screen components resolve in the shell and Studio uses one playback control', () => {
  const root = path.resolve(__dirname,'..');
  for (const pathname of ['App.js','src/today/Today.js','src/exercises/studio/Player.js']) {
    const source = fs.readFileSync(path.join(root,pathname),'utf8');
    traverse(parse(source,{sourceType:'unambiguous',plugins:['jsx']}),{
      JSXOpeningElement(element) {
        const { name } = element.node;
        const tag = name.type === 'JSXMemberExpression' ? name.object.name : name.name;
        if (tag && /^[A-Z]/.test(tag)) assert.ok(element.scope.hasBinding(tag), `${pathname} is missing ${tag}`);
      },
    });
  }
  const studio = fs.readFileSync(path.join(root,'src/exercises/studio/Player.js'),'utf8');
  assert.equal((studio.match(/label=\{playing\?'Pause tutorial':'Play tutorial'\}/g) || []).length,1);
  assert.match(studio,/accessibilityActions=\{cameraActions/);
});
