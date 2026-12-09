const test = require('node:test');
const assert = require('node:assert/strict');
const { adjust, blend, doubleTap, orbit, pivot } = require('../src/exercises/studio/camera');
const { definitions } = require('../src/exercises/studio/movements');
const { frameModel, render } = require('../src/exercises/studio/geometry');
const { spawnSync } = require('node:child_process');
const initial = { yaw:350,elevation:14,zoom:1,x:0,y:0 };
const touch = (x,y) => ({pageX:x,pageY:y});

test('orbit wraps yaw, clamps tilt and ignores pointer-count transitions', () => {
  const one = pivot([touch(10,20)]), next = pivot([touch(70,1000)]);
  assert.equal(adjust(initial,one,next).yaw,29);
  assert.equal(adjust(initial,one,next).elevation,-12);
  assert.equal(orbit(initial,0,-1000).elevation,66);
  assert.equal(adjust(initial,one,pivot([touch(4,2),touch(6,2)])),initial);
});

test('pinch and pan have independent bounded ranges and camera reset follows the shorter arc', () => {
  const pair = pivot([touch(0,0),touch(60,0)]);
  const panned=adjust(initial,pair,pivot([touch(400,400),touch(460,400)]));
  assert.deepEqual([panned.zoom,panned.x,panned.y],[1,90,76]);
  assert.equal(adjust(initial,pair,pivot([touch(0,0),touch(600,0)])).zoom,2.25);
  assert.equal(adjust(initial,pair,pivot([touch(0,0),touch(1,0)])).zoom,.68);
  assert.equal(blend(initial,{...initial,yaw:10},.5).yaw,0);
  assert.ok(doubleTap({x:4,y:4,time:100},{x:10,y:5,time:310}));
  assert.ok(!doubleTap({x:4,y:4,time:100},{x:70,y:5,time:310}));
  assert.ok(!doubleTap({x:4,y:4,time:100},{x:4,y:4,time:420}));
});

test('scene framing is finite and production coverage still requires technique approval', () => {
  for(const id of ['pushup','legcurl','bike','pulldown','plank']) {
    const model=definitions[id], frame=frameModel(model);
    assert.ok(frame.target.every(Number.isFinite));
    assert.ok(frame.framing>0 && frame.framing<=1.21);
    const scene=render(model.pose(.5),{...frame,yaw:model.camera,elevation:44});
    assert.ok(scene.length>100);
  }
  const gate=spawnSync(process.execPath,['scripts/exercise-media.cjs','gate'],{encoding:'utf8'});
  assert.equal(gate.status,1);
  assert.match(gate.stderr,/3D release coverage gate failed/);
  assert.doesNotMatch(gate.stderr,/missing animation/);
  assert.doesNotMatch(gate.stderr,/verified video/);
});
