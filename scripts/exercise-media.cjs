const fs = require('node:fs');
const path = require('node:path');
const { exercises } = require('../src/exercises/catalog');
const { render } = require('../src/exercises/studio/geometry');
const { definitions } = require('../src/exercises/studio/movements');
const { machineDefinitions } = require('../src/exercises/studio/machines');
const { videos, resolveVideo } = require('../src/exercises/media');
const { examples } = require('../src/exercises/studio/illustrations');
const { modelPreview, illustrationPreview } = require('./media-preview.cjs');

const folder = path.join(__dirname, '../src/exercises/studio');
const licence = 'Original FormFit artwork';
const previews = Object.fromEntries(Object.entries(examples).map(([id,illustration])=>[id,illustrationPreview(illustration)]));
for (const [id, definition] of Object.entries(definitions)) {
  const faces = render(definition.pose(.4), { yaw: definition.camera, detail: 4, framing: definition.scale });
  previews[id] = modelPreview(faces);
}
const manifest = exercises.map(exercise => {
  const { id, name, equipment, pattern, primary, secondary } = exercise;
  const model = definitions[id];
  const visual = !!examples[id];
  const video = videos[id] ? resolveVideo(videos[id], 'file:///unverified') : null;
  const needsEquipment = ['Machine','Cable','Barbell','Dumbbell','Band','Cardio'].includes(equipment);
  return { id, name, equipment, pattern, primary, secondary,
    format: model ? 'interactive-3d' : visual ? 'illustration' : 'missing',
    model: model?.model ?? null,
    equipmentModel: model?.model ?? null,
    needsEquipmentModel: needsEquipment && !model,
    video: video ? { source: videos[id].url || videos[id].path, licence: video.licence, credit: video.credit, playback: 'unverified' } : null,
    animation: model || visual ? id : null,
    preview: previews[id] ? `previews/${id}.png` : null,
    source: model || visual ? 'FormFit source geometry' : null,
    licence: model || visual ? licence : null,
    technical: model ? 'geometry checks' : visual ? 'source pose checks' : 'pending',
    techniqueReview: 'pending', fallback: visual ? 'illustration-and-text' : 'text',
    missing: model ? [] : visual ? ['interactive-3d'] : ['visual','preview'],
  };
});
const index = 'module.exports = {\n' + Object.keys(previews).sort().map(id=>`  '${id}': require('./previews/${id}.png'),\n`).join('') + '};\n';
const targets = [['preview-assets.js',Buffer.from(index)], ['manifest.json', Buffer.from(JSON.stringify(manifest) + '\n')],
  ...Object.entries(previews).map(([id,png])=>[`previews/${id}.png`,png])];
const catalog = new Set(exercises.map(exercise => exercise.id));
if (catalog.size !== exercises.length) throw Error('Duplicate exercise ID');
for (const id of [...Object.keys(definitions), ...Object.keys(examples), ...Object.keys(videos)]) {
  if (!catalog.has(id)) throw Error('Unknown visual exercise ID ' + id);
}
for (const [id, definition] of Object.entries(definitions)) {
  if ((!machineDefinitions[id] && !['wall','chair','dumbbells','floor','raised-bench'].includes(definition.model)) || !previews[id]?.length) throw Error('Invalid preview ' + id);
  for (const t of [0,.125,.25,.375,.5,.625,.75,.875,1]) {
    const pose = definition.pose(t);
    if (machineDefinitions[id] && (!pose.equipment?.some(part=>part.material==='moving') || !definition.setup || !definition.cue)) throw Error('Missing machine interaction '+id);
    for (const yaw of [0,45,90,180,270]) {
      const faces = render(pose, { yaw, framing: definition.scale });
      if (!faces.length || new Set(faces.map(face=>face.fill)).size < 4 ||
          faces.some(face => !Number.isFinite(face.depth) || /NaN|Infinity/.test(face.points))) throw Error('Invalid geometry ' + id);
    }
  }
}
const pointCount = points => typeof points==='string' && /^(?:-?[0-9.]+,-?[0-9.]+)(?: -?[0-9.]+,-?[0-9.]+)+$/.test(points) ? points.split(' ').length : 0;
for (const [id, item] of Object.entries(examples)) {
  const [a,b] = item.poses;
  const first = a?.equipment || [], second = b?.equipment || [];
  if (item.poses.length !== 2 || !item.poses.every(pose => pose.head.length===2 && pose.head.every(Number.isFinite)) ||
      !pointCount(item.surface) || (item.equipment || []).some(line=>!pointCount(line)) ||
      !['body','arms','legs'].every(key=>pointCount(a[key])>0 && pointCount(a[key])===pointCount(b[key])) ||
      first.length!==second.length || first.some((line,index)=>!pointCount(line) || pointCount(line)!==pointCount(second[index])) ||
      JSON.stringify(a)===JSON.stringify(b)) throw Error('Invalid illustrated pose ' + id);
}
for (const [id, entry] of Object.entries(videos)) {
  if (!resolveVideo(entry, 'file:///unverified')) throw Error('Invalid video reference '+id);
}
const generate = process.argv[2] === 'generate';
if (generate) fs.mkdirSync(path.join(folder,'previews'),{recursive:true});
for (const [file, value] of targets) {
  const destination = path.join(folder,file);
  if (generate) fs.writeFileSync(destination, value);
  else if (!fs.existsSync(destination) || !fs.readFileSync(destination).equals(value)) throw Error('Regenerate ' + file);
}
const counts = Object.fromEntries(['interactive-3d','illustration','missing'].map(key => [key,manifest.filter(item=>item.format===key).length]));
console.log(JSON.stringify({
  catalog: manifest.length, ...counts, illustratedSequences: Object.keys(examples).length,
  video: manifest.filter(item=>item.video?.playback==='verified').length,
  videoUnverified: manifest.filter(item=>item.video?.playback==='unverified').length,
  missingEquipmentModels: manifest.filter(item=>item.needsEquipmentModel).length,
  techniqueReviewed: manifest.filter(item=>item.techniqueReview==='approved').length, invalid: 0,
}));
