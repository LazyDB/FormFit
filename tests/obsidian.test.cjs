const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { dark, light, resolveMode, contrast, minimumTarget, appearanceOf, setAppearance } = require('../src/design/tokens');
const { definitions, phaseAt, nextFrame } = require('../src/exercises/studio/movements');
const manifest = require('../src/exercises/studio/manifest.json');
const { exercises } = require('../src/exercises/catalog');

test('theme preference resolves system and explicit modes without changing profile records', () => {
  assert.equal(resolveMode(undefined,'dark'),'dark');
  assert.equal(resolveMode('system','light'),'light');
  assert.equal(resolveMode('dark','light'),'dark');
  assert.equal(resolveMode('light','dark'),'light');
  assert.equal(minimumTarget,48);
  for (const theme of [dark,light]) {
    for (const token of ['text','secondary','lime','cyan','violet','gold','red']) {
      assert.ok(contrast(theme[token], theme.bg) >= 4.5, token);
      assert.ok(contrast(theme[token], theme.card) >= 4.5, token);
    }
    assert.ok(contrast(theme.lime, theme.ink) >= 4.5);
    assert.ok(contrast(theme.selected, theme.onSelected) >= 4.5);
  }
});

test('appearance survives the legacy snapshot and stays scoped to one profile', () => {
  const first = { id: 'a', history: [{ id: 'prior' }] };
  const second = { id: 'b' };
  const updated = setAppearance(first, 'light');
  const restored = JSON.parse(JSON.stringify({ version: 1, activeId: 'a', users: [updated,second] }));
  assert.equal(appearanceOf(restored.users[0]), 'light');
  assert.equal(appearanceOf(restored.users[1]), 'system');
  assert.equal(appearanceOf({ appearance: 1 }), 'system');
  assert.deepEqual(restored.users[0].history, first.history);
  assert.equal(first.appearance, undefined);
});

test('phase playback loops, slows and pauses at guided transitions', () => {
  assert.ok(Math.abs(phaseAt(0) - phaseAt(1)) < 1e-9);
  assert.equal(phaseAt(.5),1);
  assert.ok(nextFrame(.1,100,.5,false).position < nextFrame(.1,100,1,false).position);
  assert.deepEqual(nextFrame(.49,100,1,true),{position:.5,stopped:true});
  assert.deepEqual(nextFrame(.99,100,1,true),{position:1,stopped:true});
  assert.ok(nextFrame(.99,100,1,false).position < .04);
});

test('the wall demonstration keeps feet and wrists in contact through the movement', () => {
  const start = definitions.wallpush.pose(0);
  const distance = (x,y) => Math.hypot(...x.map((n,index)=>n-y[index]));
  for(const phase of [0,.2,.5,.8,1]) {
    for (const side of [-1,1]) {
      const pose = definitions.wallpush.pose(phase).side(side);
      assert.deepEqual(pose.wrist,start.side(side).wrist);
      assert.deepEqual(pose.toe,start.side(side).toe);
      assert.ok(Math.abs(distance(pose.shoulder,pose.elbow)-.32)<.002);
      assert.ok(Math.abs(distance(pose.elbow,pose.wrist)-.30)<.002);
    }
  }
});

test('media inventory retains all stable exercise identities and declares complete interactive 3D coverage', () => {
  assert.deepEqual(manifest.map(item=>item.id), exercises.map(item=>item.id));
  assert.ok(manifest.every(item=>item.fallback && item.techniqueReview==='pending'));
  assert.ok(manifest.every(item=>item.format==='interactive-3d' && item.blender));
  const result = JSON.parse(execFileSync(process.execPath,['scripts/exercise-media.cjs','check']));
  assert.equal(result.catalog, exercises.length);
  assert.equal(result['interactive-3d'], Object.keys(definitions).length);
  assert.equal(result.missing3d, 0);
  assert.equal(result.invalid, 0);
});
