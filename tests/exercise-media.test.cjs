const assert = require('node:assert/strict');
const test = require('node:test');
const { machineDefinitions } = require('../src/exercises/studio/machines');
const { nextFrame, phaseAt } = require('../src/exercises/studio/movements');
const { examples } = require('../src/exercises/studio/illustrations');

const length = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));
const close = (actual, expected, eps = .0001) => assert.ok(Math.abs(actual-expected)<eps, `${actual} vs ${expected}`);
function distanceFromRod(point,{from,to}) {
  const delta = to.map((value,i)=>value-from[i]);
  const relative = point.map((value,i)=>value-from[i]);
  const ratio = relative.reduce((sum,value,i)=>sum+value*delta[i],0) / delta.reduce((sum,value)=>sum+value**2,0);
  return length(point,from.map((value,i)=>value+delta[i]*Math.max(0,Math.min(1,ratio))));
}

test('machine grips, moving shin roller, rigid segments and braced feet stay aligned throughout the rep', () => {
  for(const [id, model] of Object.entries(machineDefinitions)) {
    if(id==='seated-calf') continue; // Its supported forefoot and moving lever have their own test.
    const start = model.pose(0);
    const end = model.pose(1);
    if(id!=='bike') assert.ok(end.equipment.find(item=>item.center && item.material==='moving').center[1] >
      start.equipment.find(item=>item.center && item.material==='moving').center[1]);
    for(let i=0;i<=24;i++){
      const pose = model.pose(i/24);
      const rods = pose.equipment.filter(part=>part.from && part.material==='moving');
      for(const sign of [-1,1]) {
        const { shoulder, elbow, wrist, hand, hip, knee, ankle, toe, equipmentContact } = pose.side(sign);
        const first = start.side(sign);
        close(length(shoulder,elbow),length(first.shoulder,first.elbow));
        close(length(elbow,wrist),.267);
        close(length(hip,knee),length(first.hip,first.knee));
        close(length(knee,ankle),length(first.knee,first.ankle));
        close(Math.min(...rods.map(rod=>distanceFromRod(hand,rod))),0);
        if(id==='bike') {
          const pedal=pose.equipment.find(part=>part.center?.every((value,j)=>value===equipmentContact[j]));
          assert.ok(pedal);
          close(ankle[1]-pedal.center[1],.078);
        } else if(['leg-extension','legcurl','lying-leg-curl'].includes(id)) {
          const shin = knee.map((value,j)=>value+(ankle[j]-value)*((id==='lying-leg-curl'?.355:.333)/.435));
          close(length(shin,equipmentContact),id==='leg-extension'?.083:.084);
          close(distanceFromRod(equipmentContact,rods[0]),0);
        } else {
          assert.deepEqual(ankle,first.ankle);
          assert.deepEqual(toe,first.toe);
          if (id==='row') {
            const platform = pose.equipment.find(part=>part.role==='footrest' && Math.sign(part.center[0])===sign);
            const [,,z] = platform.center;
            const top = foot => platform.center[1] + platform.size[1]/(2*Math.cos(platform.pitch)) -
              Math.tan(platform.pitch)*(foot[2]-z);
            close(ankle[1]-.052,top(ankle),.009);
            close(toe[1]-.045,top(toe),.011);
          }
        }
      }
      assert.deepEqual(model.pose(phaseAt(0)).side(1),model.pose(phaseAt(1)).side(1));
    }
  }
});

test('original machine diagrams use distinct setup and execution frames and moving equipment paths', () => {
  for (const id of ['legpress','shoulderpress','legcurl','lying-leg-curl']) {
    const [first,last] = examples[id].poses;
    assert.ok(examples[id].equipment.length >= 2);
    assert.notDeepEqual(first.equipment,last.equipment);
    assert.ok(first.arms !== last.arms || first.legs !== last.legs);
  }
  assert.notDeepEqual(examples['counter-sit-to-stand'],examples.chairsquat);
  assert.notDeepEqual(examples['wall-push-hold'].poses[1],examples.wallpush.poses[1]);
});

test('single-repetition playback stops while loop mode returns to setup', () => {
  assert.deepEqual(nextFrame(.99,100,1,false,false),{position:1,stopped:true});
  assert.ok(nextFrame(.99,100,1,false,true).position<.03);
});

test('seated calf raise keeps both forefeet planted while the heel and thigh lever rise', () => {
  const model=machineDefinitions['seated-calf'];
  for (const side of [-1,1]) {
    const low=model.pose(0).side(side), high=model.pose(1).side(side);
    assert.deepEqual(low.toe,high.toe);
    assert.ok(high.ankle[1]>low.ankle[1]);
    assert.ok(high.knee[1]>low.knee[1]);
  }
});

test('Blender clips share the mesh, interpolate a real motion and fall back for an unbaked ID', () => {
  const {openClip,bodyFaces}=require('../src/exercises/studio/blender-runtime');
  const topology=require('../src/exercises/studio/blender/body.json');
  assert.equal(openClip('unregistered-exercise'),null);
  assert.equal(openClip('legpress').checkpoint,true);
  const clip=openClip('chestpress');
  const start=bodyFaces(clip,0), end=bodyFaces(clip,1), mid=bodyFaces(clip,.5);
  assert.equal(start.length,topology.faces.length);
  assert.deepEqual(start,end);
  assert.notDeepEqual(start,mid);
  assert.ok(mid.every(face=>face.vertices.flat().every(Number.isFinite)));
});
