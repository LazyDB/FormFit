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

const machineDefinitions = {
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
