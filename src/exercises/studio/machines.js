// Original rigid-segment demonstrations. +Z is forward, Y is up, units are metres.
const { add, bend } = require('./geometry');

const block = (center, size, material = 'equipment') => ({ center, size, material });
const rod = (from, to, radius, material = 'equipment') => ({ from, to, radius, material });
const sides = [-1, 1];

function tower(z, lift, height = 1.94) {
  return [
    block([0,.05,z],[.62,.1,.56]),
    ...sides.map(s => block([s*.22,height/2,z],[.055,height,.08])),
    block([0,height,z],[.49,.085,.13]),
    block([0,.28,z],[.36,.33,.18],'plate'),
    block([0,.49+lift,z],[.36,.08,.18],'moving'),
  ];
}

function seat(height, z, back) {
  return [
    block([0,.045,z],[.58,.09,.53]),
    block([0,height/2,z],[.13,height,.13]),
    block([0,height,z],[.47,.085,.45],'upholstery'),
    ...(back ? [
      block([0,height+.27,z-.235],[.10,.56,.08]),
      block([0,height+.32,z-.18],[.42,.52,.085],'upholstery'),
    ] : []),
  ];
}

function seated(arm, equipment, { seatHeight = .46, seatZ = -.29, primary, secondary, legs } = {}) {
  const hip = [0,seatHeight+.127,seatZ];
  const chest = add(hip,[0,.44,.075]);
  const neck = add(chest,[0,.137,.004]);
  return {
    rig: 'machine', hip, chest, neck, head: add(neck,[0,.096,.019]), primary, secondary, equipment,
    side(s) {
      const shoulder = add(chest,[s*.221,.018,0]);
      const thigh = add(hip,[s*.119,0,0]);
      const knee = add(thigh,[0,-.045,.402]);
      const ankle = add(knee,[0,-.444,.052]);
      return {
        shoulder, hip: thigh, knee, ankle, toe: add(ankle,[0,-.055,.158]),
        ...legs?.(s, knee), ...arm(s, shoulder),
      };
    },
  };
}

function chestPress(t) {
  const pivot = [0,1.49,-.38];
  const angle = -.33 + .99*t;
  const at = (s, offset = 0) => [s*.35, pivot[1]-.58*Math.cos(angle), pivot[2]+.38+.58*Math.sin(angle)+offset];
  const pieces = [
    ...seat(.46,-.29,true), ...tower(-.70,t*.30,1.51),
    rod([-.43,1.49,-.38],[.43,1.49,-.38],.036),
    ...sides.flatMap(s => {
      const grip = at(s);
      const elbowLink = [s*.39,grip[1],grip[2]];
      return [
        rod([s*.39,pivot[1],pivot[2]],elbowLink,.033),
        rod(elbowLink,[s*.27,grip[1],grip[2]],.026,'moving'),
      ];
    }),
  ];
  return seated((s, shoulder) => {
    const grip = at(s);
    const wrist = add(grip, [0,0,-.032]);
    return { elbow: bend(shoulder,wrist,.309,.267,[s*.74,-.58,-.1]), wrist, hand: grip, contact: grip };
  }, pieces, { primary: 'chest', secondary: 'arms' });
}

function cableRow(t) {
  const pulley = [0,.66,.89];
  const handle = [0,.75+.045*t,.24-.39*t];
  return seated((s, shoulder) => {
    const grip = add(handle,[s*.095,0,0]);
    const wrist = add(grip,[0,0,-.030]);
    return { elbow: bend(shoulder,wrist,.309,.267,[s*.48,-.38,-1]), wrist, hand: grip, contact: grip };
  }, [
    ...seat(.35,-.38,false), ...tower(.98,t*.29,1.13),
    block([0,.09,.30],[.42,.12,1.31]),
    ...sides.map(s => ({ ...block([s*.155,.133,.458],[.21,.055,.25],'upholstery'), pitch: -.236, role: 'footrest' })),
    rod(pulley,handle,.008,'cable'),
    rod(add(handle,[-.13,0,0]),add(handle,[.13,0,0]),.021,'moving'),
  ], {
    seatHeight: .35, seatZ: -.38, primary: 'back', secondary: 'arms',
    legs: (s,knee) => {
      const ankle = add(knee,[s*.035,-.239,.365]);
      return { ankle, toe: add(ankle,[0,.033,.137]) };
    },
  });
}

function legExtension(t) {
  const pivot = [0,.542,.112];
  const angle = -.10 + 1.51*t;
  const direction = [0,-Math.cos(angle),Math.sin(angle)];
  const normal = [0,Math.sin(angle),Math.cos(angle)];
  const lower = distance => add(pivot,direction.map(value => value*distance));
  const roller = add(lower(.333),normal.map(value => value*.083));
  return seated((s, shoulder) => {
    const wrist = [s*.275,.52,-.012];
    return { elbow: bend(shoulder,wrist,.309,.267,[s*.35,0,-1]), wrist, hand: wrist, contact: wrist };
  }, [
    ...seat(.46,-.29,true), ...tower(-.68,.28*t,1.32),
    block([.32,.27,pivot[2]],[.073,.55,.09]),
    rod([.32,pivot[1],pivot[2]],[.32,roller[1],roller[2]],.032),
    rod([-.28,roller[1],roller[2]],[.32,roller[1],roller[2]],.052,'moving'),
    ...sides.map(s => rod([s*.275,.52,-.10],[s*.275,.52,.07],.020,'moving')),
  ], {
    primary: 'legs', legs: (s,knee) => {
      const ankle = add(knee,direction.map(value => value*.435));
      const toe = add(ankle,add(normal.map(value => value*.158),direction.map(value => value*.038)));
      return { ankle, toe, equipmentContact: add(roller,[s*.119,0,0]) };
    },
  });
}

function pushdown(t) {
  const angle = 1.44 - 1.39*t;
  const elbow = [0,1.14,-.12];
  const bar = [0, elbow[1]-.267*Math.cos(angle), elbow[2]+.267*Math.sin(angle)];
  return {
    rig: 'machine', hip: [0,.94,-.32], chest: [0,1.41,-.28], neck: [0,1.55,-.26], head: [0,1.65,-.245],
    primary: 'triceps', equipment: [
      ...tower(.53,.36*t,2.01),
      rod([0,2.01,.53],[0,2.01,.29],.04),
      rod([0,2.01,.29],bar,.009,'cable'),
      rod(add(bar,[-.27,0,0]),add(bar,[.27,0,0]),.022,'moving'),
    ],
    side(s) {
      const shoulder = [s*.221,1.43,-.28];
      const wrist = add(bar,[s*.20,0,0]);
      return { shoulder, elbow:add(elbow,[s*.20,0,0]), wrist, hand:wrist, contact:wrist,
        hip:[s*.112,.94,-.32], knee:[s*.12,.52,-.292],
        ankle:[s*.12,.105,-.31], toe:[s*.12,.052,-.146] };
    },
  };
}

function shoulderPress(t) {
  const angle = -.34 + .94*t;
  const pivot = [0,1.22,-.50];
  const handle = [0,pivot[1]+Math.sin(angle)*.53,pivot[2]+Math.cos(angle)*.53];
  const equipment = [
    ...seat(.46,-.29,true), ...tower(-.70,t*.29,1.45),
    rod([-.39,pivot[1],pivot[2]],[.39,pivot[1],pivot[2]],.034),
    ...sides.flatMap(s => [
      rod([s*.385,pivot[1],pivot[2]],add(handle,[s*.385,0,0]),.031),
      rod(add(handle,[s*.385,0,0]),add(handle,[s*.276,0,0]),.022,'moving'),
    ]),
  ];
  return seated((s,shoulder)=>{
    const hand=add(handle,[s*.327,0,0]);
    const wrist=add(hand,[0,-.021,-.012]);
    return {hand,wrist,elbow:bend(shoulder,wrist,.309,.267,[s*.75,-1,0])};
  },equipment,{primary:'shoulders',secondary:'arms'});
}

function latPulldown(t) {
  const bar = [0,1.56-.49*t,-.05+.095*t];
  const pulley = [0,1.97,-.035];
  return seated((s,shoulder)=>{
    const hand=add(bar,[s*.37,-.019,0]);
    const wrist=add(hand,[0,-.023,-.011]);
    return {hand,wrist,elbow:bend(shoulder,wrist,.309,.267,[s*.72,-1,-.35])};
  },[
    ...seat(.46,-.29,false), ...tower(.48,.28*t,1.98),
    rod([0,1.97,.48],pulley,.041),
    rod(pulley,bar,.008,'cable'),
    rod(add(bar,[-.31,0,0]),add(bar,[.31,0,0]),.021,'moving'),
    ...sides.flatMap(s=>[
      rod(add(bar,[s*.31,0,0]),add(bar,[s*.43,-.038,0]),.021,'moving'),
      rod([s*.28,.25,.074],[s*.28,.67,.074],.03),
      rod([s*.28,.667,.074],[s*.049,.667,.074],.056,'upholstery'),
    ]),
  ],{primary:'back',secondary:'arms'});
}

function seatedLegCurl(t) {
  const pivot=[0,.542,.112];
  const angle=1.23-1.66*t;
  const direction=[0,-Math.cos(angle),Math.sin(angle)];
  const normal=[0,Math.sin(angle),Math.cos(angle)];
  const roller=add(pivot,add(direction.map(v=>v*.333),normal.map(v=>v*-.084)));
  return seated((s,shoulder)=>{
    const wrist=[s*.285,.56,.029];
    return {wrist,hand:wrist,elbow:bend(shoulder,wrist,.309,.267,[s*.42,0,-1])};
  },[
    ...seat(.46,-.29,true), ...tower(-.68,.26*t,1.27),
    block([.32,.27,pivot[2]],[.073,.55,.09]),
    rod([.32,pivot[1],pivot[2]],[.32,roller[1],roller[2]],.032),
    rod([-.28,roller[1],roller[2]],[.32,roller[1],roller[2]],.053,'moving'),
    rod([-.28,.669,.042],[.31,.669,.042],.057,'upholstery'),
    ...sides.map(s=>rod([s*.285,.56,-.04],[s*.285,.56,.10],.020,'moving')),
  ],{primary:'hamstrings',legs:(s,knee)=>{
    const ankle=add(knee,direction.map(v=>v*.435));
    const toe=add(ankle,add(normal.map(v=>v*.15),direction.map(v=>v*.038)));
    return {ankle,toe,equipmentContact:add(roller,[s*.119,0,0])};
  }});
}

function stationaryBike(t) {
  const hip=[0,.96,-.29],chest=[0,1.32,-.11],neck=[0,1.46,-.055];
  const crank=[0,.44,.075];
  const pedal=s=>add(crank,[s*.162,Math.cos(t*2*Math.PI+(s<0?Math.PI:0))*.146,Math.sin(t*2*Math.PI+(s<0?Math.PI:0))*.146]);
  return {rig:'machine',hip,chest,neck,head:add(neck,[0,.095,.015]),primary:'legs',equipment:[
    block([0,.045,.08],[.56,.09,1.28]),
    block([0,.115,-.43],[.59,.06,.10]),block([0,.115,.57],[.59,.06,.10]),
    rod([0,.14,-.27],[0,.83,-.31],.066),
    rod([0,.14,.48],[0,1.21,.46],.044),
    block([0,.841,-.29],[.35,.067,.37],'upholstery'),
    rod([-.32,1.20,.40],[.32,1.20,.40],.027,'moving'),
    rod([-.12,.44,.075],[.12,.44,.075],.17,'plate'),
    ...sides.flatMap(s=>{
      const [x,y,z]=pedal(s);
      return [rod([s*.17,crank[1],crank[2]],[x,y,z],.022),block([x,y,z],[.18,.037,.165],'moving')];
    }),
  ],side(s) {
    const shoulder=add(chest,[s*.215,.018,0]);
    const hand=[s*.284,1.20,.40], wrist=add(hand,[0,.017,-.027]);
    const thigh=add(hip,[s*.114,0,0]);
    const [x,y,z]=pedal(s);
    const ankle=[x,y+.078,z-.048],toe=[x,y+.048,z+.095];
    return {shoulder,elbow:bend(shoulder,wrist,.309,.267,[s*.45,-1,0]),wrist,hand,hip:thigh,
      knee:bend(thigh,ankle,.42,.41,[0,0,1]),ankle,toe,equipmentContact:[x,y,z]};
  }};
}

function lyingLegCurl(t) {
  const hip=[0,.637,.06],chest=[0,.605,.449],neck=[0,.622,.56];
  const pivot=[0,.582,-.35];
  const angle=.12+1.30*t;
  const direction=[0,Math.sin(angle),-Math.cos(angle)];
  const normal=[0,Math.cos(angle),Math.sin(angle)];
  const roller=add(pivot,add(direction.map(v=>v*.355),normal.map(v=>v*.084)));
  return {rig:'machine',hip,chest,neck,head:[0,.66,.653],primary:'hamstrings',equipment:[
    block([0,.044,.07],[.59,.086,1.42]),
    block([0,.255,.24],[.14,.51,.11]),
    block([0,.50,.14],[.48,.127,.94],'upholstery'),
    ...tower(-.79,.25*t,1.18),
    block([.325,.291,pivot[2]],[.065,.582,.10]),
    rod([.325,pivot[1],pivot[2]],[.325,roller[1],roller[2]],.028),
    rod([-.28,roller[1],roller[2]],[.325,roller[1],roller[2]],.051,'moving'),
    ...sides.map(s=>rod([s*.29,.45,.42],[s*.29,.45,.64],.022,'moving')),
  ],side(s) {
    const shoulder=add(chest,[s*.201,0,0]);
    const wrist=[s*.29,.45,.57], knee=add(pivot,[s*.119,0,0]);
    const ankle=add(knee,direction.map(v=>v*.435));
    const toe=add(ankle,add(normal.map(v=>v*-.142),direction.map(v=>v*.045)));
    return {shoulder,elbow:bend(shoulder,wrist,.309,.267,[s*.28,-.8,-1]),wrist,hand:wrist,
      hip:add(hip,[s*.119,0,0]),knee,ankle,toe,equipmentContact:add(roller,[s*.119,0,0])};
  }};
}

function seatedCalf(t) {
  const heelLift=.09*t;
  const seatZ=-.38;
  const padY=.467+heelLift*.65;
  const toeZ=.30;
  const leverPivot=[0,.575,.58];
  const pad=[0,padY,.033];
  return seated((s,shoulder)=>{
    const hand=[s*.287,.65,.21], wrist=add(hand,[0,0,-.024]);
    return {hand,wrist,elbow:bend(shoulder,wrist,.309,.267,[s*.45,-1,0])};
  },[
    ...seat(.35,seatZ,false),
    block([0,.052,.20],[.49,.095,.86]),
    block([0,.132,toeZ],[.48,.12,.15],'plate'),
    block([0,.247,.52],[.10,.48,.13]),
    rod(leverPivot,pad,.035),
    ...sides.map(s=>rod([s*.049,padY,.033],[s*.246,padY,.033],.056,'moving')),
    ...sides.map(s=>rod([s*.287,.65,.15],[s*.287,.65,.27],.024,'moving')),
  ],{seatHeight:.35,seatZ,primary:'calves',legs:(s,knee)=>{
    const ankle=[s*.118,.225+heelLift,.164-.037*t];
    return {ankle,knee:add(knee,[0,heelLift*.65,0]),toe:[s*.118,.227,toeZ]};
  }});
}

const machineDefinitions = {
  'seated-calf': {model:'seated-calf-lever',pose:seatedCalf,camera:-61,
    setup:'Set the pad above your knees and place the balls of your feet on the step. Follow the machine instructions for releasing the catch.',
    cue:'Raise the heels steadily, then lower through a comfortable range while keeping the forefeet supported.'},
  bike: {model:'upright-stationary-bike',pose:stationaryBike,camera:56,scale:.92,cyclic:true,duration:1700,
    setup:'Adjust the saddle so the knee stays slightly bent at the bottom of the pedal stroke.',
    cue:'Pedal evenly and keep the shoulders relaxed. Pick a cadence and resistance you can sustain.'},
  'lying-leg-curl': {model:'selectorized-prone-leg-curl',pose:lyingLegCurl,camera:-68,scale:.94,
    setup:'Position your knees near the machine pivot and place the roller above the heels. Keep your pelvis on the pad.',
    cue:'Curl your heels towards your hips, then lower slowly without lifting your pelvis.'},
  shoulderpress: {model:'selectorized-overhead-press',pose:shoulderPress,camera:-46,scale:.93,
    setup:'Set the seat so the handles begin near shoulder height. Sit against the pad and keep feet supported.',
    cue:'Press upwards within a comfortable range, then lower without arching your lower back.'},
  pulldown: {model:'high-cable-lat-pulldown',pose:latPulldown,camera:-53,scale:.93,
    setup:'Set the thigh pads so your hips stay seated. Use a grip and width that feel comfortable.',
    cue:'Pull the bar in front towards the upper chest and return slowly. Avoid leaning back to finish.'},
  legcurl: {model:'selectorized-seated-leg-curl',pose:seatedLegCurl,camera:-65,scale:.95,
    setup:'Align your knees with the pivot. Place the moving pad behind your lower legs and set the thigh restraint.',
    cue:'Curl your heels down and back with the hips supported. Return without lifting the thighs.'},
  chestpress: {
    model: 'selectorized-chest-press', pose: chestPress, camera: -47, scale: .94, phase: 'Press the moving handles',
    setup: 'Use the seat adjustment to place the grips near mid-chest. Choose a comfortable start position and keep your back supported.',
    cue: 'Push evenly. Return until your shoulders are comfortable, keeping the stack under control.',
  },
  row: {
    model: 'low-cable-row', pose: cableRow, camera: -62, scale: .92, phase: 'Row towards the lower ribs',
    setup: 'Clip on the handle and brace feet on the footrests. Start with soft knees and enough reach to keep the stack slightly raised.',
    cue: 'Keep the torso steady as elbows travel back. Reach forward without yanking the cable.',
  },
  'leg-extension': {
    model: 'selectorized-leg-extension', pose: legExtension, camera: -65, scale: .95, phase: 'Extend the knees',
    setup: 'Line up your knees with the visible pivot. Adjust the backrest and set the roller on the lower shins just above the ankles.',
    cue: 'Move through a comfortable range without kicking or forcing the knees into lockout. Lower slowly.',
  },
  triceps: {
    model: 'high-pulley-straight-bar', pose: pushdown, camera: -43, scale: .94, phase: 'Straighten at the elbows',
    setup: 'Set the pulley high, attach a straight bar and stand close enough that the cable clears your face and torso.',
    cue: 'Keep the upper arms still and let the elbows bend on the return. Avoid leaning your weight onto the bar.',
  },
};

module.exports = { machineDefinitions };
