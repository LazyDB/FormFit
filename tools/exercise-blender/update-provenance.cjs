const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const bake = require('../../src/exercises/studio/blender/index.json');
const profiles = require('./production-profiles.json');
const data = require('../../ASSET_PROVENANCE.json');
const root = path.join(__dirname,'../..');
const folder='tools/exercise-blender';
const out='src/exercises/studio/blender';
const kimorel='6ab67cf9d8d0e88024f20c0c90af1f339cf79f97';
const desk='8d475aa476b2c0e9ec6d09d8558faf17161e19ef';
const cc0={commercialUse:true,modification:true,redistribution:true,mobileEmbedding:true,rawRedistribution:true,
  attributionRequired:false,licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/'};
const sources = {
  'legcurl.glb':'seated-leg-curl-selectorized-2e35583f',
  'leg-extension.glb':'selectorized-leg-extension-801a55d9',
  'row.glb':'seated-cable-row-with-footplate-and-v-handle-61bfb22a',
  'shoulderpress.glb':'seated-shoulder-press-machine-3d981909',
  'pec-deck.glb':'pec-deck-fly-machine-1c255b49'
};
const gear = {
  'olympic-bar.glb':[33563,'barbell-loaded-33928ba8'],
  'kettlebell.glb':[33564,'kettlebell-single-cf7fa12b'],
  'treadmill.glb':[33568,'treadmill-b07460be'],
  'air-rower.glb':[33569,'rowing-machine-3d9e95df'],
  'upright-bike.glb':[33570,'exercise-bike-upright-7f281ff6'],
  'flat-bench.glb':[33575,'flat-bench-7fd01050'],
  'incline-bench.glb':[33577,'adjustable-bench-incline-af9360f6'],
  'crossover.glb':[33578,'cable-crossover-frame-1fb97f17'],
  'plyo-box.glb':[33581,'plyo-box-b65bb5f6']
};
function fileInfo(file) {
  const contents=fs.readFileSync(path.join(root,file));
  return {path:file,bytes:contents.length,sha256:createHash('sha256').update(contents).digest('hex')};
}
function acquisition(file,exercises) {
  const identity=file.slice(0,-4);
  const original=fileInfo(`${folder}/production-sources/${file}`);
  const common={id:'production-'+identity,license:'CC0-1.0',rights:cc0,original,exercises,thirdParty:[],
    status:exercises.length?'integrated':'evaluated-only'};
  if(file==='desk-break-exercises.glb') {
    return {...common,author:'Shlomy Reshef (parametric.co.il)',sourceVersion:desk,license:'MIT',
      rights:{...cc0,attributionRequired:true,licenseUrl:`https://github.com/shlomorsh/desk-break/blob/${desk}/LICENSE`},
      sourceUrl:`https://raw.githubusercontent.com/shlomorsh/desk-break/${desk}/library/exercises.glb`,
      licenseEvidence:[`https://github.com/shlomorsh/desk-break/tree/${desk}/library`,`${folder}/production-sources/DESK-BREAK-LICENSE.txt`],
      modifications:['Selected named actions, sampled the Desk Break skeleton and retargeted movement onto MPFB. Original wooden mannequin and props were discarded. MIT notice travels with each runtime clip.']};
  }
  if(file.startsWith('kimorel-')) {
    const motion=identity.slice(8);
    return {...common,author:'Kimorel contributors',sourceVersion:kimorel,
      sourceUrl:`https://raw.githubusercontent.com/alcazardaas/kimorel/${kimorel}/assets/exercises/${motion}.glb`,
      licenseEvidence:[`https://github.com/alcazardaas/kimorel/blob/${kimorel}/docs/asset-license-cc0.md`,
        `https://github.com/alcazardaas/kimorel/blob/${kimorel}/assets/ASSET_LICENSES.json`],
      modifications:['Retargeted exercise-specific motion onto shared MPFB body. Retained applicable contact equipment, adjusted variation loads and pivots, compacted for mobile playback.']};
  }
  if(sources[file]) {
    const slug=sources[file];
    return {...common,author:'Innerscene Corp',sourceVersion:'Canonical download pinned by SHA-256',
      sourceUrl:`https://www.innerscene.com/api/library/${slug}/download`,
      licenseEvidence:[`https://www.innerscene.com/tools/library/3d-parts/${slug}`,'Public CC0 listing and GLB source author'],
      modifications:['Separated equipment and moving components, rigged their actual contact motion, decimated meshes and applied FormFit materials.']};
  }
  if(gear[file]) {
    const [number,slug]=gear[file];
    return {...common,author:'3DAssets.dev (@3dassets)',sourceVersion:`asset ${number}, v1`,
      sourceUrl:`https://cdn.3dassets.dev/assets/${number}/v1/model.glb`,
      licenseEvidence:[`https://3dassets.dev/assets/gym-and-fitness-studio-${slug}`],
      modifications:['Fitted asset geometry to the exercise, separated or added moving components where needed, and prepared mobile materials and mesh reduction.']};
  }
  throw Error('Unclassified input '+file);
}

const baseAssets=data.assets.filter(asset=>!asset.id.startsWith('production-'));
const output=data.exports.filter(asset=>!asset.batch);
const localFiles=fs.readdirSync(path.join(__dirname,'production-sources')).filter(file=>file.endsWith('.glb')).sort();
const allProfiles=Object.entries(profiles).filter(([id,profile])=>bake[id]?.batch===profile.batch);
const additional=localFiles.map(file=>acquisition(file,allProfiles.filter(([,p])=>
  [p.source,...p.equipment||[]].includes(file)).map(([id])=>id)));
const sourcesByName=new Map([...additional,...baseAssets].map(asset=>[path.basename(asset.original.path),asset.id]));
for (const [id,profile] of allProfiles) {
  const sourceAssets=['mpfb-body','mpfb-rig','mpfb-weights'];
  for (const filename of [profile.source,...profile.equipment||[]].filter(Boolean)) {
    const asset = filename.endsWith('external/kimorel-dumbbell.glb') ? 'kimorel-dumbbell' : sourcesByName.get(path.basename(filename));
    if (!asset) throw Error('Missing license record '+filename);
    sourceAssets.push(asset);
  }
  output.push({exerciseId:id,batch:profile.batch,sourceAssets,motion:profile.motion,durationMs:bake[id].durationMs,
    techniqueReview:'pending',scene:fileInfo(`${folder}/production-scenes/${id}.blend`),
    glb:fileInfo(`${out}/authoring/${id}.glb`),runtime:fileInfo(`${out}/${id}.json`)});
}
fs.writeFileSync(path.join(root,'ASSET_PROVENANCE.json'),JSON.stringify({...data,assets:[...baseAssets,...additional],exports:output},null,2)+'\n');
console.log(`Recorded ${additional.length} production sources and ${output.length} exercise exports`);
