const { add, bend } = require('./geometry');
const { floorDefinitions } = require('./floor-movements');
const { machineDefinitions } = require('./machines');

function standing(amount, type) {
  const rise = type === 'calf' ? amount*.105 : 0;
  const hip = [0,.92+rise,0], chest = [0,1.40+rise,0];
  return {
    hip, chest, neck: [0,1.57+rise,0], head: [0,1.67+rise,.015],
    primary: type === 'calf' ? 'calves' : 'arms',
    side(side) {
      const shoulder = [side*.235,1.43+rise,0], elbow = [side*.25,1.12+rise,.018];
      const angle = (type === 'calf' ? .1 : .1 + amount*2.26);
      const wrist = add(elbow,[0,-.285*Math.cos(angle),.285*Math.sin(angle)]);
      const axis = type === 'hammer' ? [0,Math.sin(angle),Math.cos(angle)] : [1,0,0];
      return { shoulder, elbow, wrist, hip: [side*.113,hip[1],0], knee: [side*.113,.52+rise,.01],
        ankle: [side*.113,.105+rise,-rise*.45], toe: [side*.113,.053,.17],
        weight: type !== 'calf' ? { axis } : null };
    },
  };
}

function wallPush(amount) {
  const ankleZ = -.64;
  const lean = .22 + .30*amount;
  const hip = [0,.105+.83*Math.cos(lean),ankleZ+.83*Math.sin(lean)];
  const chest = [0,.105+1.34*Math.cos(lean),ankleZ+1.34*Math.sin(lean)];
  const neck = [0,.105+1.51*Math.cos(lean),ankleZ+1.51*Math.sin(lean)];
  return {
    hip, chest, neck, head: add(neck,[0,.092,.026]), primary: 'chest',
    equipment: [
      { center:[0,1.02,.31], size:[1.06,2.04,.07] },
      { center:[0,1.36,.271], size:[.79,.025,.008], material:'plate' },
    ],
    side(side) {
      const shoulder = add(chest,[side*.215,.025,0]);
      const wrist = [side*.27,1.36,.255];
      const elbow = bend(shoulder,wrist,.32,.30,[side*.6,-1,0]);
      return { shoulder, elbow, wrist, hip: add(hip,[side*.112,0,0]),
        knee:[side*.112,.105+.42*Math.cos(lean),ankleZ+.42*Math.sin(lean)],
        ankle:[side*.112,.105,ankleZ], toe:[side*.112,.053,ankleZ+.17] };
    },
  };
}
function squat(amount) {
  const hip = [0,.95-.44*amount,-.30*amount], chest = add(hip,[0,.47-.065*amount,.14*amount]);
  const neck = add(chest,[0,.16,.023*amount]);
  return {
    hip, chest, neck, head:add(neck,[0,.095,.015]), primary:'legs',
    equipment: [{center:[0,.435,-.48],size:[.60,.08,.44]},
      ...[-1,1].flatMap(side=>[-.64,-.31].map(z=>({center:[side*.25,.216,z],size:[.045,.43,.045]})))],
    side(side) {
      const leg = add(hip,[side*.135,0,0]), ankle=[side*.135,.11,.035];
      const shoulder=add(chest,[side*.22,.025,0]);
      const arm=.15+amount*1.05;
      const elbow=add(shoulder,[0,-.29*Math.cos(arm),.29*Math.sin(arm)]);
      return { shoulder, elbow,wrist:add(elbow,[0,-.26*Math.cos(arm),.26*Math.sin(arm)]),
        hip:leg,knee:bend(leg,ankle,.44,.43,[0,0,1]),ankle,toe:[side*.135,.055,.205] };
    },
  };
}
function lateralRaise(amount) {
  const base = standing(0,'curl');
  return {
    ...base, primary:'shoulders',
    side(side) {
      const body = base.side(side), theta = .10 + 1.28*amount;
      const elbow=add(body.shoulder,[side*.31*Math.sin(theta),-.31*Math.cos(theta),.06*Math.sin(theta)]);
      const wrist=add(elbow,[side*.275*Math.sin(theta),-.275*Math.cos(theta),.095*Math.sin(theta)]);
      return { ...body, elbow, wrist, weight:{ axis:[0,0,1] } };
    },
  };
}

function inclinePush(amount) {
  const ankleZ = -.84, radians = .80 - .26*amount;
  const bodyAt = length => [0,.105+length*Math.sin(radians),ankleZ+length*Math.cos(radians)];
  const hip = bodyAt(.84), chest = bodyAt(1.32), neck = bodyAt(1.48);
  return {
    hip, chest, neck, head:add(neck,[0,.073,.095]), primary:'chest',
    equipment: [
      { center:[0,.65,.42], size:[.76,.10,.52] },
      ...[-1,1].flatMap(side=>[.25,.59].map(z=>({center:[side*.31,.30,z],size:[.075,.60,.075]}))),
      { center:[0,.24,.42], size:[.67,.065,.12] },
    ],
    side(side) {
      const shoulder=add(chest,[side*.218,.023,0]), wrist=[side*.24,.72,.19];
      const elbow = bend(shoulder,wrist,.32,.30,[side*.52,0,-1]);
      return {
        shoulder, elbow, wrist, hip:add(hip,[side*.112,0,0]), knee:add(bodyAt(.42),[side*.112,0,0]),
        ankle:[side*.112,.105,ankleZ],toe:[side*.112,.045,ankleZ+.12],
      };
    },
  };
}
const definitions = {
  ...machineDefinitions,
  ...floorDefinitions,
  legpress: { model: 'plate-loaded-45-degree-leg-press', camera: -96, elevation: 14 },
  'wall-push-hold': { model:'wall', pose:t=>wallPush(t*.27), camera:-68, timed:true, duration:10000 },
  inclinepush: { model: 'raised-bench', pose: inclinePush, camera: 65, phase: 'Lower towards the support' },
  lateral: { model: 'dumbbells', pose: lateralRaise, camera: 20, phase: 'Raise slightly forward of your sides' },
  wallpush: { model: 'wall', pose: wallPush, camera: -68, phase: 'Lower towards the wall' },
  chairsquat: { model: 'chair', pose: squat, camera: 62, phase: 'Lower to the seat' },
  curl: { model: 'dumbbells', pose: amount => standing(amount,'curl'), camera: 40, phase: 'Curl without swinging' },
  'db-hammer-curl': { model: 'dumbbells', pose: amount => standing(amount,'hammer'), camera: 40, phase: 'Curl with palms facing in' },
  calf: { model: 'floor', pose: amount => standing(amount,'calf'), camera: 55, phase: 'Rise through the balls of your feet' },
};
for (const [id, meta] of Object.entries(require('./blender/index.json'))) {
  if (meta.batch) definitions[id] = { ...definitions[id], model: meta.model,
    camera: meta.camera, elevation: meta.elevation, timed: meta.timed, bakedEquipment: true };
}
const clamp = value => Math.min(1,Math.max(0,value));
function phaseAt(timeline) { return (1-Math.cos(2*Math.PI*clamp(timeline)))/2; }
function nextFrame(position, delta, speed, guided, loop = true) {
  const next = position + Math.max(0,delta)*speed/3600;
  if (guided) {
    const stop = position < .5 ? .5 : 1;
    if (next >= stop) return { position:stop, stopped:true };
  }
  if (!loop && next >= 1) return { position:1, stopped:true };
  return { position:next%1, stopped:false };
}

module.exports = { definitions, phaseAt, nextFrame };
