const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { definitions, phaseAt } = require('../../src/exercises/studio/movements');

const tool = __dirname;
const out = path.resolve(tool,'../../src/exercises/studio/blender');
const blender = process.env.FORMFIT_BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender';
const { checkpointIds } = require('../../src/exercises/studio/checkpoint');
const args = process.argv.slice(2);
const checkpoint = args[0] === '--checkpoint';
const production = args[0] === '--batch';
const authored = { ...require('./authoring-motion.cjs').definitions, ...require('./machine-motion.cjs').definitions, ...require('./specialist-motion.cjs').definitions, ...require('./specialty-cardio.cjs').definitions };
const profiles = require('./production-profiles.json');
const ids = checkpoint ? args.slice(1) : production ? args.slice(2) : args;
const manifestPath = path.join(out,'index.json');
const current = fs.existsSync(manifestPath) ? require(manifestPath) : {};
const supported = ['wallpush','calf','chestpress','row','leg-extension','triceps','shoulderpress','pulldown','legcurl','bike',
  'curl','db-hammer-curl','lateral','chairsquat','standing-hip-hinge','seated-calf'];
const allowed = checkpoint ? checkpointIds : production ? Object.keys(profiles).filter(id=>profiles[id].batch===args[1]) :
  supported.filter(id=>!current[id]?.checkpoint && !current[id]?.batch);
const batch = ids.length ? ids : allowed;
if (!batch.length || batch.some(id=>!allowed.includes(id))) throw Error('Unknown Blender profile or batch. Use --checkpoint or --batch <name> [exercise IDs].');
fs.mkdirSync(out,{recursive:true});
const work = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'formfit-blender-'));
function poseSamples(id, model) {
  return Array.from({length:25},(_,i)=>{
    const t=i/24;
    const amount=model.timed?Math.min(1,t*4):model.cyclic?t:phaseAt(t);
    const p=model.pose(id==='wallpush'?amount*.73:amount);
    return { ...p, sides:[p.side(-1),p.side(1)] };
  });
}
const data = Object.fromEntries(batch.map(id=>{
  if (checkpoint) {
    return [id,{checkpoint:true, duration:id==='legpress'?4500:4000,
      sourceOut:path.join(tool,'checkpoint-scenes')}];
  }
  if (production) {
    return [id,{production:profiles[id],duration:profiles[id].duration,
      ...(profiles[id].legacy ? {poses:poseSamples(id,authored[id]||definitions[id])} : {}),
      sourceOut:path.join(tool,'production-scenes')}];
  }
  const model=definitions[id];
  return [id,{duration:model.duration||3600,poses:poseSamples(id,model)}];
}));
const fingerprint=createHash('sha256');
const sourceFiles = folder => fs.readdirSync(path.join(tool,folder)).sort().map(file=>path.join(tool,folder,file));
const files = [__filename,path.join(tool,'produce.py'),...sourceFiles('source')];
if (checkpoint || production) files.push(path.join(tool,'checkpoint.py'));
if (checkpoint) files.push(...sourceFiles('external'));
if (production) files.push(...['production.py','cable_station.py','reference_motion.py','landmark_scene.py','loaded_reference.py','cardio.py','desk_motion.py'].map(file=>path.join(tool,file)));
for(const file of files){
  fingerprint.update(fs.readFileSync(file));
}
const revision=fingerprint.digest('hex');
for(const definition of Object.values(data)) {
  const { sourceOut, ...content } = definition;
  const clipHash=createHash('sha256').update(revision).update(JSON.stringify(content));
  if (production) for (const asset of [definition.production.source,...definition.production.equipment||[]].filter(Boolean)) {
    clipHash.update(fs.readFileSync(path.join(tool,'production-sources',asset)));
  }
  definition.hash=clipHash.digest('hex');
}
try {
  const input=path.join(work,'poses.json');
  fs.writeFileSync(input,JSON.stringify(data));
  const result=spawnSync(blender,['--background','--factory-startup','--python-exit-code','1','--python',
    path.join(tool,'produce.py'),'--',input,out],{stdio:'inherit'});
  const manifest=JSON.parse(fs.readFileSync(path.join(out,'index.json'),'utf8'));
  const entries=Object.keys(manifest).sort().map(id=>`  '${id}': () => require('./${id}.json'),`);
  fs.writeFileSync(path.join(out,'clips.js'),'module.exports = {\n'+entries.join('\n')+'\n};\n');
  if(result.status!==0) throw result.error||Error('Blender production failed');
} finally { fs.rmSync(work,{recursive:true,force:true}); }
