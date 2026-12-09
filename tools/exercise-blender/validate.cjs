const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { exercises } = require('../../src/exercises/catalog');
const catalog = new Map(exercises.map(exercise=>[exercise.id,exercise]));
const { definitions, phaseAt } = require('../../src/exercises/studio/movements');
const { render, frameModel } = require('../../src/exercises/studio/geometry');
const { openClip, bodyFaces, equipmentFaces, checkpointFrame } = require('../../src/exercises/studio/blender-runtime');
const { contactSheet } = require('../../scripts/media-preview.cjs');

const folder=path.resolve(__dirname,'../../src/exercises/studio/blender');
const index=require(path.join(folder,'index.json'));
const snapshots=process.argv[2];
if(snapshots) fs.mkdirSync(snapshots,{recursive:true});
function parseGLB(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  assert.equal(bytes.toString('ascii',16,20),'JSON');
  return JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
}
const checkpointTracks = {
  pushup: [],
  curl: ['Left dumbbell','Right dumbbell'],
  chestpress: ['Press arms and cam','Selected plates','Cam cable','Stack cable'],
  pulldown: ['Lat bar and grips','Selected plates','Lat cable','Stack cable'],
  legpress: ['Sled, footplate and plates'],
};
let glbBytes=0,runtimeBytes=0;
const motionSignatures = new Map();
for(const [id,meta] of Object.entries(index)) {
  assert.ok(definitions[id],id);
  const bytes=fs.readFileSync(path.join(folder,'authoring',id+'.glb'));
  const data=parseGLB(bytes);
  assert.equal(bytes.length,meta.glbBytes,id);
  assert.ok(data.skins?.some(skin=>skin.joints.length>=50 && skin.joints.every(joint=>!!data.nodes[joint])),id);
  assert.ok(data.meshes.some(mesh=>mesh.primitives.some(({attributes:a})=>Number.isInteger(a.JOINTS_0)&&Number.isInteger(a.WEIGHTS_0))),id);
  assert.ok(data.animations.length>0,id);
  const boneNodes=new Set(data.skins.flatMap(skin=>skin.joints));
  assert.ok(data.animations.some(animation=>animation.channels.filter(channel=>
    boneNodes.has(channel.target.node)&&channel.target.path==='rotation'&&
    data.accessors[animation.samplers[channel.sampler].input].count>1).length>10),id);
  assert.ok(data.animations.some(animation=>animation.samplers.some(sampler=>data.accessors[sampler.input]?.max?.[0]>1)),id);
  const clip=openClip(id);
  assert.equal(clip.frames,meta.frames,id);
  assert.equal(clip.stride/3,meta.vertices,id);
  const runtimePath=path.join(folder,id+'.json');
  assert.equal(fs.statSync(runtimePath).size,meta.runtimeBytes,id+' runtime file size');
  const coordinates=clip.coordinates;
  const signature=createHash('sha256').update(Buffer.from(coordinates.buffer,coordinates.byteOffset,coordinates.byteLength))
    .update(JSON.stringify(clip.equipment ?? null)).digest('hex');
  assert.ok(!motionSignatures.has(signature),id+' duplicates '+motionSignatures.get(signature));
  motionSignatures.set(signature,id);
  const first=clip.coordinates.slice(0,clip.stride);

  const last=clip.coordinates.slice(-clip.stride);
  if(!meta.timed) assert.ok(clip.coordinates.some((value,i)=>Math.abs(value-first[i%clip.stride])>20),id);
  if(!meta.timed) assert.ok(first.every((value,i)=>Math.abs(value-last[i])<=2),id+' loop discontinuity');
  const model=definitions[id];
  const framing=clip.checkpoint ? checkpointFrame(clip) : frameModel(model);
  if(clip.checkpoint) {
    assert.ok(meta.checkpoint || meta.bakedEquipment,id);
    assert.ok(data.nodes.every(node=>!/^Icosphere/i.test(node.name || "")),id+" imported rig display helper");
    const props = new Set(data.animations.flatMap(animation=>animation.channels.filter(channel=>
      !boneNodes.has(channel.target.node) && data.accessors[animation.samplers[channel.sampler].input].count>1)
      .map(channel=>data.nodes[channel.target.node].name)));
    if (checkpointTracks[id]) assert.deepEqual([...props].sort(),[...checkpointTracks[id]].sort(),id+' exported prop tracks');
    assert.equal(data.images?.length || 0,0,id+' textures must stay out of the checkpoint');
    assert.equal(data.extensionsRequired?.length || 0,0,id+' required GLB extensions');
    const seconds = Math.max(...data.animations.flatMap(animation=>animation.samplers.map(s=>data.accessors[s.input].max[0])));
    assert.ok(Math.abs(seconds-meta.durationMs/1000)<2/24+.001,id+' animation duration');
    assert.ok(clip.regions.includes(1) && clip.regions.includes(2),id);
    const first=equipmentFaces(clip,0), last=equipmentFaces(clip,1);
    assert.equal(first.length,meta.equipmentTriangles,id);
    if(catalog.get(id)?.equipment!=='Bodyweight') assert.ok(first.length>0,id+' missing required equipment mesh');
    assert.ok(first.length<=2200,id+' mobile equipment triangle budget');
    if (!meta.timed) assert.deepEqual(first,last,id+' equipment loop discontinuity');
    if (props.size && !meta.source?.startsWith('kimorel-')) assert.ok([.25,.5,.75].some(time=>
      JSON.stringify(first)!==JSON.stringify(equipmentFaces(clip,time))),id+' equipment must move');
  }
  const poses=[0,.25,.5].flatMap(time=>[model.camera,model.camera+(id==='legpress'?170:75)].map(yaw=>{
    const frame=render(clip.checkpoint ? null : model.pose(model.cyclic?time:phaseAt(time)),{...framing,yaw,elevation:model.elevation ?? 14,skinned:bodyFaces(clip,time),equipment:clip.checkpoint ? equipmentFaces(clip,time) : null});
    assert.ok(frame.length>100 && frame.every(face=>!(/NaN|Infinity/.test(face.points))),id);
    return frame;
  }));
  if(snapshots) fs.writeFileSync(path.join(snapshots,id+'.png'),contactSheet(poses));
  glbBytes+=bytes.length;
  runtimeBytes+=meta.runtimeBytes;
}
console.log(JSON.stringify({generated:Object.keys(index).length,technicallyValidated:motionSignatures.size,glbBytes,runtimeBytes}));
