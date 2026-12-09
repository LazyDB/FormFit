const fs = require('node:fs');
const path = require('node:path');
const { exercises } = require('../src/exercises/catalog');
const { openClip, bodyFaces, equipmentFaces, checkpointFrame } = require('../src/exercises/studio/blender-runtime');
const { frameModel, render } = require('../src/exercises/studio/geometry');
const { definitions } = require('../src/exercises/studio/movements');
const { machineDefinitions } = require('../src/exercises/studio/machines');
const { examples } = require('../src/exercises/studio/illustrations');
const { modelPreview, illustrationPreview, contactSheet } = require('./media-preview.cjs');

const folder = path.resolve(__dirname,'../src/exercises/studio');
const blender = require('../src/exercises/studio/blender/index.json');
const productionReview = require('../tools/exercise-blender/production-review.json');
const command = process.argv[2] || 'check';
const licence = 'Original FormFit artwork';
const approvedBenchmarks = new Set(productionReview.benchmarks.ids);
const sampled = new Set(Object.values(productionReview.batches).flatMap(batch=>batch.visuallyInspected));
const playbackLog = path.resolve(__dirname,'../tools/exercise-blender/production-reports/android-movements.txt');
const emulatorTested = new Set(fs.existsSync(playbackLog)
  ? Array.from(fs.readFileSync(playbackLog,'utf8').matchAll(/^PLAYED ([\w-]+) \| /gm),entry=>entry[1])
  : []);
const frames = [0,.125,.25,.375,.5,.625,.75,.875,1];
const views = [0,45,90,180,270];
const catalog = new Set(exercises.map(exercise=>exercise.id));
if (catalog.size!==exercises.length) throw Error('Duplicate exercise ID');
for(const id of [...Object.keys(definitions),...Object.keys(examples)]) if(!catalog.has(id)) throw Error('Unknown media ID '+id);

const previews=Object.fromEntries(Object.entries(examples).map(([id,illustration])=>[id,illustrationPreview(illustration)]));
const pointCount = points => typeof points==='string' && /^(?:-?[0-9.]+,-?[0-9.]+)(?: -?[0-9.]+,-?[0-9.]+)+$/.test(points) ? points.split(' ').length : 0;
for (const [id, item] of Object.entries(examples)) {
  const [a,b]=item.poses;
  const first=a?.equipment||[],second=b?.equipment||[];
  if(item.poses.length!==2 || !item.poses.every(pose=>pose.head.length===2 && pose.head.every(Number.isFinite)) ||
    !pointCount(item.surface) || (item.equipment||[]).some(line=>!pointCount(line)) ||
    !['body','arms','legs'].every(key=>pointCount(a[key])>0 && pointCount(a[key])===pointCount(b[key])) ||
    first.length!==second.length || first.some((line,index)=>!pointCount(line)||pointCount(line)!==pointCount(second[index])) ||
    JSON.stringify(a)===JSON.stringify(b)) throw Error('Invalid illustrated pose '+id);
}
for (const [id, definition] of Object.entries(definitions)) {
  if (!definition.model || !Number.isFinite(definition.camera) || (definition.duration!=null && !(definition.duration>=1000))) throw Error('Invalid model '+id);
  if (blender[id]?.checkpoint || blender[id]?.bakedEquipment) {
    const clip=openClip(id);
    if (!clip?.checkpoint) throw Error('Missing checkpoint data ' + id);
    const framing=checkpointFrame(clip);
    const view=(time,yaw)=>render(null,{...framing,yaw,elevation:definition.elevation ?? 14,
      skinned:bodyFaces(clip,time),equipment:equipmentFaces(clip,time)});
    const phases=[0,.25,.5].flatMap(time=>[definition.camera,definition.camera+(id==='legpress'?170:76)].map(yaw=>view(time,yaw)));
    if (phases.some(faces=>faces.length<100 || faces.some(face=>/NaN|Infinity/.test(face.points)))) {
      throw Error('Invalid checkpoint geometry '+id);
    }
    previews[id]=modelPreview(view(.25,definition.camera));
    if(command==='sheets') {
      const out=process.argv[3];
      if(!out) throw Error('Pass an output directory for rendered contact sheets');
      fs.mkdirSync(out,{recursive:true});
      fs.writeFileSync(path.join(out,id+'.png'),contactSheet(phases));
    }
    continue;
  }
  const framing=frameModel(definition);
  const checkPose=(time,yaw)=>render(definition.pose(time),{...framing,yaw,detail:6});
  for(const t of frames) {
    const pose=definition.pose(t);
    if (machineDefinitions[id] && (!pose.equipment?.some(part=>part.material==='moving') || !definition.setup || !definition.cue)) {
      throw Error('Missing machine interaction '+id);
    }
    for (const yaw of views) {
      const faces=checkPose(t,yaw);
      if(!faces.length || new Set(faces.map(face=>face.fill)).size<4 ||
        faces.some(face=>!Number.isFinite(face.depth)||/NaN|Infinity/.test(face.points))) throw Error('Invalid geometry '+id);
    }
  }
  const signatures=new Set(frames.map(t=>JSON.stringify(checkPose(t,definition.camera))));
  if(signatures.size<3) throw Error('No distinct movement or hold setup '+id);
  const thumbnail=render(definition.pose(.48),{...framing,yaw:definition.camera,detail:4});
  previews[id]=modelPreview(thumbnail);
  if(command==='sheets') {
    const out=process.argv[3];
    if(!out) throw Error('Pass an output directory for rendered contact sheets');
    fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(path.join(out,id+'.png'),contactSheet([0,.5,1].flatMap(t=>
      [definition.camera,(definition.camera+90)%360].map(yaw=>checkPose(t,yaw)))));
  }
}

const manifest=exercises.map(({id,name,equipment,category,pattern,primary,secondary,easier,harder,alt})=>{
  const model=definitions[id], visual=!!examples[id];
  return { id,name,equipment,category,pattern,primary,secondary,
    variation:{easier:easier||null,harder:harder||null,alternative:alt||null},
    format:model?'interactive-3d':visual?'illustration':'missing',
    model:model?.model||null, animation:model?id:null, timed:!!model?.timed,
    blender:blender[id]?{ ...blender[id], asset:`blender/authoring/${id}.glb`, playback:(blender[id].checkpoint || blender[id].bakedEquipment)?'baked-body-and-rigid-meshes':'baked-vertex-stream' }:null,
    preview:previews[id]?`previews/${id}.png`:null, previewBytes:previews[id]?.length||0,
    needsEquipmentModel:equipment!=='Bodyweight'&&!model,
    generated:!!model, integrated:!!model, technical:model?'geometry-checked':visual?'illustration-checked':'pending',
    visualInspection:approvedBenchmarks.has(id)?'owner-approved':sampled.has(id)?'contact-sheet-sampled':'pending',
    androidTest:approvedBenchmarks.has(id)?'owner-tested-Samsung':emulatorTested.has(id)?'emulator-smoke-tested':'pending',
    emulatorTested:emulatorTested.has(id),
    techniqueReview:model?.techniqueReview||'pending',
    production3d:model?.productionValidated===true,
    licence:blender[id]?.source==='desk-break-exercises.glb'?'MIT motion, CC0-1.0 character; FormFit retargeting':
      (blender[id]?.checkpoint || blender[id]?.bakedEquipment)?'CC0-1.0 source assets; FormFit adaptations':model||visual?licence:null,
    fallback:'written',
    missing:model?[]:['interactive-3d'],
  };
});
const index='module.exports = {\n'+Object.keys(previews).sort().map(id=>`  '${id}': require('./previews/${id}.png'),\n`).join('')+'};\n';
const targets=[['preview-assets.js',Buffer.from(index)],['manifest.json',Buffer.from(JSON.stringify(manifest)+'\n')],
  ...Object.entries(previews).map(([id,png])=>[`previews/${id}.png`,png])];
if(command==='generate') fs.mkdirSync(path.join(folder,'previews'),{recursive:true});
if(!['audit','sheets'].includes(command)){
  for(const [file,bytes] of targets){
    const destination=path.join(folder,file);
    const unchanged=fs.existsSync(destination)&&fs.readFileSync(destination).equals(bytes);
    if(!unchanged && command==='generate') fs.writeFileSync(destination,bytes);
    else if(!unchanged) throw Error('Regenerate '+file);
  }
}
const count=key=>manifest.filter(item=>item.format===key).length;
const pending=manifest.filter(item=>!item.production3d);
console.log(JSON.stringify({ catalog:manifest.length,'interactive-3d':count('interactive-3d'),illustration:count('illustration'),
  missing:count('missing'), missing3d:manifest.length-count('interactive-3d'),
  blenderGenerated:Object.keys(blender).length,
  missingEquipmentModels:manifest.filter(item=>item.needsEquipmentModel).length,
  productionReady:manifest.length-pending.length,invalid:0 }));
if(command==='gate' && pending.length) {
  console.error(`3D release coverage gate failed: ${pending.length} exercises lack a production-validated interactive tutorial.`);
  pending.forEach(item=>console.error(item.id+' '+(item.animation?'3D quality validation pending':'missing animation')));
  process.exitCode=1;
}
