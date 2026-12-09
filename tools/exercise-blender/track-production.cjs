const fs = require('node:fs');
const path = require('node:path');
const { exercises } = require('../../src/exercises/catalog');
const baked = require('../../src/exercises/studio/blender/index.json');
const manifest = require('../../src/exercises/studio/manifest.json');
const profiles = require('./production-profiles.json');
const review = require('./production-review.json');
const baselineMissing = new Set(require('./production-baseline.json').missing);

const order = ['machines','cables','dumbbells','barbells','bodyweight','core','kettlebells','bands','cardio','mobility','specialist'];
const groups = {Machine:'machines',Cable:'cables',Dumbbell:'dumbbells',Barbell:'barbells',Bodyweight:'bodyweight',
  Kettlebell:'kettlebells',Band:'bands'};

function groupFor(exercise) {
  if (exercise.category==='Mobility' || exercise.pattern.endsWith('mobility')) return 'mobility';
  if (exercise.category==='Cardio' || exercise.pattern==='Locomotion') return 'cardio';
  if (exercise.equipment==='Bodyweight' && (/^Anti-/.test(exercise.pattern) || exercise.pattern==='Trunk flexion')) return 'core';
  return groups[exercise.equipment] || 'specialist';
}

const root = path.join(__dirname,'../..');
const benchmarks = new Set(review.benchmarks.ids);
const androidLog = path.join(__dirname,'production-reports/android-movements.txt');
const emulatorChecks = new Set(fs.existsSync(androidLog)
  ? Array.from(fs.readFileSync(androidLog,'utf8').matchAll(/^PLAYED ([\w-]+) \| /gm),entry=>entry[1])
  : []);
const rows = exercises.map(exercise=>{
  const item = manifest.find(row=>row.id===exercise.id);
  const clip = baked[exercise.id];
  const batch = review.batches[clip?.batch] || {};
  const approved = benchmarks.has(exercise.id);
  const glb = clip ? `src/exercises/studio/blender/authoring/${exercise.id}.glb` : null;
  const validFiles = !clip || fs.existsSync(path.join(root,glb)) &&
    fs.existsSync(path.join(root,`src/exercises/studio/blender/${exercise.id}.json`));
  const emulatorTested = emulatorChecks.has(exercise.id);
  return { id:exercise.id,name:exercise.name,equipment:exercise.equipment,pattern:exercise.pattern,
    group:groupFor(exercise), hadInteractive3D: !baselineMissing.has(exercise.id),
    integrated:item?.format==='interactive-3d' && validFiles,
    rig:clip?'shared-MPFB':item?.animation?'earlier-procedural':null,
    approvedBenchmark:approved, productionBatch:clip?.batch||null, profileBatch:profiles[exercise.id]?.batch||null,
    technical:validFiles ? item?.technical || 'pending' : 'missing asset',
    visual:approved?'owner-approved':batch.visuallyInspected?.includes(exercise.id)?'contact-sheets inspected':'pending',
    android:approved?'owner-tested-Samsung':emulatorTested?'emulator-smoke-tested':'pending',
    emulatorTested,
    qualifiedTechnique:batch.qualifiedTechniqueReviewed?.includes(exercise.id)?'reviewed':'pending',
    source:clip?.source||null, motion:clip?.motion||null, glb, runtimeBytes:clip?.runtimeBytes||null };
});
const batches = order.map(name=>{
  const has = rows.filter(row=>row.group===name);
  const produced = rows.filter(row=>row.productionBatch===name && row.integrated);
  const batchLog = `tools/exercise-blender/production-reports/${name}.txt`;
  return {name, catalog:has.length, newlyGenerated:produced.filter(row=>!row.hadInteractive3D).map(row=>row.id),
    upgraded:produced.filter(row=>row.hadInteractive3D).map(row=>row.id),
    interactive3d:has.filter(row=>row.integrated).length,
    approvedBenchmark:has.filter(row=>row.approvedBenchmark).length,
    invalid:has.filter(row=>row.technical==='missing asset').length,
    technicallyChecked:has.filter(row=>row.technical==='geometry-checked').length,
    visuallyInspected:has.filter(row=>row.visual!=='pending').length,
    androidTested:has.filter(row=>row.android!=='pending').length,
    qualifiedTechniqueReviewed:has.filter(row=>row.qualifiedTechnique==='reviewed').length,
    remainingMissing:has.filter(row=>!row.integrated).map(row=>row.id),
    remainingVisualScreening:has.filter(row=>row.visual==='pending').map(row=>row.id),
    remainingBenchmarkReview:has.filter(row=>!row.approvedBenchmark).map(row=>row.id),
    preparedProfiles:Object.entries(profiles).filter(([id,p])=>p.batch===name && !baked[id]?.batch).map(([id])=>id),
    blenderLog:fs.existsSync(path.join(root,batchLog))?batchLog:null};
});
const count = predicate => rows.filter(predicate).length;
const checkedPatterns = new Set(rows.filter(row=>row.emulatorTested).map(row=>row.pattern));
const inventory = {schemaVersion:1, benchmarkEvidence:review.benchmarks.approvedBy,
  totals:{catalog:rows.length,interactive3d:count(r=>r.integrated),missing:count(r=>!r.integrated),
    bakedMPFB:count(r=>r.integrated&&r.rig==='shared-MPFB'),
    primitiveHuman:count(r=>r.integrated&&r.rig==='earlier-procedural'),
    approvedBenchmark:count(r=>r.approvedBenchmark),visuallyInspected:count(r=>r.visual!=='pending'),
    androidTested:count(r=>r.android!=='pending'),emulatorTested:count(r=>r.emulatorTested),
    qualifiedTechnique:count(r=>r.qualifiedTechnique==='reviewed'),invalid:count(r=>r.technical==='missing asset')},
  emulatorPatterns:{checked:[...checkedPatterns].sort(),
    remaining:[...new Set(rows.map(row=>row.pattern))].filter(pattern=>!checkedPatterns.has(pattern)).sort()},
  batches, exercises:rows};
fs.writeFileSync(path.join(root,'EXERCISE_3D_PRODUCTION.json'),JSON.stringify(inventory,null,2)+'\n');
console.log(JSON.stringify(inventory.totals));
