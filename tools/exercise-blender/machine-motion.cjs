const { add, scale, bend } = require('../../src/exercises/studio/geometry');
const { athlete, limb, lerp, prop, rod, block, signs } = require('./authoring-motion.cjs');

const pad=(center,size,pitch=0)=>block(center,size,'upholstery',pitch);
const olympic='olympic-bar.glb';
const flat='flat-bench.glb';
const frame=(z=.0)=>[block([0,.044,z],[.67,.088,1.40]),...signs.map(s=>block([s*.29,.053,z],[.093,.105,1.48]))];
const tower=(x,z,h,lift)=>[
  block([x,.085,z],[.48,.12,.36]),block([x,h,z],[.48,.11,.36]),
  ...signs.map(s=>rod([x+s*.147,.14,z],[x+s*.147,h,z],.018,'cable')),
  ...Array.from({length:8},(_,i)=>block([x,.177+i*.042+(i>=4?lift:0),z],[.365,.035,.25],i===4?'moving':'plate')),
];
function pullStack(from,to,stackX,stackZ,height,lift) {
  return [rod(from,to,.008,'cable'),rod(to,[stackX,height,stackZ],.008,'cable'),
    rod([stackX,height,stackZ],[stackX,.488+lift,stackZ],.008,'cable')];
}
function ends(shoulder,hand,s,pole=[0,-1,-1]) {
  const [elbow,wrist]=limb(shoulder,add(hand,[0,.014,-.039]),.307,.271,[pole[0]*s,...pole.slice(1)]);
  return {shoulder,elbow,wrist,hand:add(wrist,[0,-.014,.039])};
}

function assisted(t, dip) {
  const y=(dip?.908:1.160)+.342*t;
  const hip=[0,y,-.105],chest=add(hip,[0,.421,.074]),neck=add(chest,[0,.148,-.008]);
  const grips=dip?1.538:2.181;
  const support=y-.375;
  const e=[...frame(-.15),...tower(.54,-.36,2.215,.32*t),
    ...signs.flatMap(s=>[
      block([s*.412,1.10,-.24],[.072,2.20,.097]),
      rod([s*.412,grips,-.23],[s*.38,grips,.32],.028),
      rod([s*.412,support,-.21],[s*.24,support,-.025],.024,'moving'),
      pad([s*.363,.35,-.01],[.206,.071,.235]),
    ]),
    dip ? pad([0,support,.109],[.48,.09,.43]) : rod([-.42,grips,.108],[.42,grips,.108],.028),
    ...(!dip?[pad([0,support,.109],[.48,.09,.43])]:[]),
    rod([0,support,-.20],[0,2.16,-.20],.009,'cable'),
  ];
  return athlete(hip,chest,neck,s=>{
    const shoulder=add(chest,[s*.209,.01,0]);
    const hand=[s*(dip?.377:.348),grips,dip?.193:.108];
    const thigh=add(hip,[s*.112,0,0]);
    const knee=[s*.115,support+.095,.167];
    const ankle=[s*.131,support+.099,-.233];
    return {...ends(shoulder,hand,s,[.99,-.70,-.65]),hip:thigh,knee,ankle,toe:add(ankle,[0,-.046,-.123])};
  },e);
}

function hack(t){
  const y=.985-.333*t,z=-.238+.161*t;
  const hip=[0,y,z],chest=add(hip,[0,.38,-.218]),neck=add(chest,[0,.149,-.08]);
  const e=[...frame(.055),...signs.flatMap(s=>[
    rod([s*.36,.135,.68],[s*.36,1.735,-.566],.032),
    rod([s*.43,.135,-.56],[s*.43,1.74,-.566],.035),
    pad([s*.148,chest[1]+.138,chest[2]+.006],[.201,.085,.276],-.45),
    rod([s*.33,chest[1],chest[2]-.13],[s*.585,chest[1],chest[2]-.13],.025),
    rod([s*.421,chest[1],chest[2]-.13],[s*.50,chest[1],chest[2]-.13],.162,'plate'),
  ]),pad([0,.167,.282],[.69,.069,.47],.22),
  pad([0,y+.232,z-.236],[.38,.096,.67],1.10)];
  return athlete(hip,chest,neck,s=>{
    const thigh=add(hip,[s*.113,0,0]); const ankle=[s*.163,.241,.161];
    return {...ends(add(chest,[s*.21,.03,0]),[s*.279,chest[1]+.016,chest[2]+.19],s,[.6,-1,0]),
      hip:thigh,knee:bend(thigh,ankle,.424,.420,[0,.03,1]),ankle,toe:[s*.17,.208,.315]};
  },e);
}
function belt(t){
  const hip=[0,1.104-.34*t,-.17-.11*t],lean=.15+.19*t;
  const chest=add(hip,[0,.43,.14+lean*.21]),neck=add(chest,[0,.14,.042]);
  const beltPoint=add(hip,[0,-.11,.094]);
  const e=[...frame(.023),pad([-.235,.155,.088],[.325,.111,.54]),
    pad([.235,.155,.088],[.325,.111,.54]),...tower(.64,.36,1.34,.28*t),
    block([0,.195,hip[2]],[.10,.08,.11],'plate'),
    pad([0,hip[1]-.02,hip[2]-.046],[.38,.102,.23]),
    ...signs.flatMap(s=>[rod([s*.42,.11,.41],[s*.40,1.17,.40],.027),rod([s*.39,1.17,.39],[s*.24,1.17,.08],.025)]),
    ...pullStack(beltPoint,[0,.22,hip[2]],.64,.36,1.34,.28*t)];
  return athlete(hip,chest,neck,s=>{
    const thigh=add(hip,[s*.117,0,0]),ankle=[s*.191,.272,.112];
    return {...ends(add(chest,[s*.218,.021,0]),[s*.32,1.17,.188],s,[.7,-1,-.5]),
      hip:thigh,knee:bend(thigh,ankle,.434,.428,[s*.26,.10,1]),ankle,toe:add(ankle,[s*.022,-.045,.143])};
  },e);
}
function standingCurl(t){
  const hip=[0,.94,-.285],chest=[0,1.365,-.208],neck=[0,1.511,-.17];
  const angle=.13+1.39*t;
  const knee=[.112,.527,-.289],ankle=add(knee,[0,-.405*Math.cos(angle),-.405*Math.sin(angle)]);
  const roll=add(knee,[0,-.323*Math.cos(angle)+.058*Math.sin(angle),-.323*Math.sin(angle)-.058*Math.cos(angle)]);
  const e=[...frame(-.16),...tower(.54,.36,1.53,.23*t),
    block([.333,.29,-.31],[.068,.53,.101]),
    rod([.332,knee[1],knee[2]],[.331,roll[1],roll[2]],.029),
    rod([.061,roll[1],roll[2]],[.335,roll[1],roll[2]],.058,'moving'),
    pad([0,.728,.079],[.37,.164,.107]),pad([0,1.18,.085],[.38,.317,.10]),
    ...signs.map(s=>rod([s*.292,.99,.063],[s*.292,1.32,.065],.027))];
  return athlete(hip,chest,neck,s=>{
    const thigh=add(hip,[s*.112,0,0]),foot=s>0?ankle:[-.129,.083,-.286];
    return {...ends(add(chest,[s*.213,0,0]),[s*.29,1.20,.065],s,[1,-.7,-.6]),hip:thigh,
      knee:s>0?knee:[-.125,.523,-.27],ankle:foot,toe:add(foot,[0,-.052,.154])};
  },e);
}
function hipMachine(t,adduct){
  const hip=[0,.609,-.286],chest=[0,1.035,-.272],neck=[0,1.18,-.25];
  const alpha=.12+.69*(adduct?1-t:t);
  const e=[...frame(-.08),...tower(.62,-.29,1.59,.20*t),
    pad([0,.487,-.27],[.47,.084,.46]),pad([0,.818,-.43],[.44,.641,.084])];
  const limbs={};
  for(const s of signs){
    const thigh=add(hip,[s*.112,0,0]),knee=add(thigh,[s*.38*Math.sin(alpha),-.044,.38*Math.cos(alpha)]);
    const ankle=add(knee,[0,-.422,.054]);
    const outer=s*(adduct?-.10:.10);
    e.push(rod([s*.122,.421,-.241],add(knee,[0,-.129,0]),.036,'moving'));
    e.push(pad(add(knee,[outer,0,-.035]),[.077,.224,.221]));
    e.push(block(add(ankle,[0,-.074,.058]),[.183,.067,.255],'plate'));
    e.push(rod([s*.29,.632,-.309],[s*.29,.632,-.085],.025));
    limbs[s]={...ends(add(chest,[s*.224,.016,0]),[s*.29,.632,-.15],s,[.72,-.43,-1]),hip:thigh,knee,ankle,toe:add(ankle,[0,-.034,.149])};
  }
  return athlete(hip,chest,neck,s=>limbs[s],e);
}
function thrustMachine(t){
  const hip=[0,.299+.27*t,-.054],chest=[0,.477,-.49],neck=[0,.502,-.638];
  const e=[...frame(-.11),pad([0,.408,-.498],[.57,.104,.38]),pad([0,.095,.518],[.75,.103,.48]),
    ...signs.flatMap(s=>[rod([s*.342,.134,.367],[s*.312,hip[1]+.15,hip[2]],.033),
      rod([s*.316,hip[1]+.12,hip[2]],[s*.468,hip[1]+.12,hip[2]],.17,'plate')]),
    rod([-.303,hip[1]+.127,hip[2]],[.303,hip[1]+.127,hip[2]],.079,'moving')];
  return athlete(hip,chest,neck,s=>{
    const thigh=add(hip,[s*.126,0,0]),ankle=[s*.157,.192,.465];
    return {...ends(add(chest,[s*.209,0,0]),[s*.23,hip[1]+.137,hip[2]],s,[1,-.24,-.43]),hip:thigh,
      knee:bend(thigh,ankle,.421,.421,[0,1,.09]),ankle,toe:add(ankle,[0,-.043,.15])};
  },e,[0,.543,-.74]);
}
function calfMachine(t){
  const delta=.091*t,hip=[0,1.001+delta,-.13],chest=add(hip,[0,.427,0]),neck=add(chest,[0,.149,0]);
  const e=[...frame(.11),...tower(.63,-.29,1.75,.19*t),
    ...signs.flatMap(s=>[rod([s*.32,.132,.13],[s*.32,1.77,.13],.029),
      pad([s*.172,1.518+delta,-.12],[.205,.108,.41]),
      rod([s*.245,1.353+delta,.113],[s*.245,1.45+delta,.253],.023,'moving')]),
    block([0,.133,.046],[.52,.153,.278],'plate')];
  return athlete(hip,chest,neck,s=>{
    const thigh=add(hip,[s*.111,0,0]),ankle=[s*.135,.183+delta,-.135-.019*t];
    return {...ends(add(chest,[s*.214,0,0]),[s*.245,1.385+delta,.183],s,[.78,-.8,-1]),
      hip:thigh,knee:bend(thigh,ankle,.427,.424,[0,.17,1]),ankle,toe:[s*.135,.259,.069]};
  },e);
}
function seatedLever(t, kind){
  const leaning=kind==='high-row';
  const hip=[0,.594,.02],chest=[0,1.030,leaning?.095:-.047],neck=[0,1.176,leaning?.117:-.006];
  const e=[...frame(-.035),...tower(.57,-.32,1.83,.23*t),pad([0,.471,.016],[.44,.085,.47])];
  if(kind==='preacher') e.push(pad([0,.89,.242],[.482,.10,.38],-.61));
  else e.push(pad([0,.836,leaning?.233:-.237],[.43,.645,.105],leaning?0:-.20));
  const limbs={};
  for(const s of signs){
    const shoulder=add(chest,[s*.224,.039,0]);
    let hand;
    if(kind==='incline') hand=[s*.297,1.029+.334*t,.145+.176*t];
    else if(kind==='high-row') hand=[s*.314,1.406-.33*t,.406-.241*t];
    else hand=[s*.232,.807+.342*t,.487-.221*t];
    const pivot=kind==='preacher'?[s*.314,.973,.283]:[s*.37,1.541,-.19];
    const arm=ends(shoulder,hand,s,[kind==='preacher'?.30:.96,-1,-.48]);
    e.push(rod(pivot,add(arm.hand,[s*.076,0,0]),.033,'equipment'));
    e.push(rod(add(arm.hand,[-.063,0,0]),add(arm.hand,[.063,0,0]),.024,'moving'));
    const thigh=add(hip,[s*.111,0,0]),knee=add(thigh,[s*.022,-.053,.398]),ankle=add(knee,[0,-.447,.098]);
    limbs[s]={...arm,hip:thigh,knee,ankle,toe:add(ankle,[0,-.048,.147])};
  }
  return athlete(hip,chest,neck,s=>limbs[s],e);
}
function trunkMachine(t, back){
  const angle=back?.83*(1-t):.63*t;
  const hip=back?[0,.756,.014]:[0,.562,-.223];
  const chest=add(hip,back?[0,.46*Math.cos(angle),.46*Math.sin(angle)]:[0,.443*Math.cos(angle),.443*Math.sin(angle)]);
  const neck=add(chest,[0,.144*Math.cos(angle),.148*Math.sin(angle)]);
  const e=back?[...frame(.043),pad([0,.687,.012],[.51,.126,.427],.19),
    pad([0,.307,-.37],[.62,.121,.221]),block([0,.326,.022],[.16,.632,.144])]:
    [...frame(.05),...tower(.591,-.317,1.68,.21*t),pad([0,.438,-.218],[.475,.089,.461]),
      rod([-.29,chest[1],chest[2]+.147],[.29,chest[1],chest[2]+.147],.067,'moving')];
  const limbs={};
  for(const s of signs){
    const shoulder=add(chest,[s*.209,.023,0]);
    const hand=back?add(chest,[-s*.095,.019,.153]):[s*.27,chest[1]+.027,chest[2]+.151];
    const thigh=add(hip,[s*.118,0,0]);
    const ankle=back?[s*.151,.35,-.425]:[s*.152,.08,.28];
    const knee=back?add(thigh,[0,-.257,-.274]):add(thigh,[0,-.053,.387]);
    limbs[s]={...ends(shoulder,hand,s,[1,-.74,.28]),hip:thigh,knee,ankle,toe:add(ankle,[0,-.048,.159])};
  }
  return athlete(hip,chest,neck,s=>limbs[s],e);
}
function reverseFly(t) {
  const hip=[0,.596,.151],chest=[0,1.022,.125],neck=[0,1.17,.119],sides={};
  const equipment=[...frame(.06),...tower(.53,-.23,1.89,.24*t),
    pad([0,.472,.153],[.45,.083,.451]),pad([0,.905,-.026],[.414,.54,.087]),
    rod([-.46,1.735,-.11],[.46,1.735,-.11],.036)];
  for(const sign of signs){
    // Left/right are anatomical; the athlete faces the chest pad towards −Z.
    const shoulder=[-sign*.217,1.069,.104];
    const grip=[-sign*(.17+.509*t),1.091,-.391+.516*t];
    const a=ends(shoulder,grip,-sign,[.58,-.65,.85]);
    const thigh=add(hip,[-sign*.106,0,0]),knee=add(thigh,[-sign*.04,-.060,-.38]),ankle=add(knee,[0,-.448,-.037]);
    equipment.push(rod([-sign*.426,1.735,-.11],add(a.hand,[-sign*.053,0,0]),.032));
    equipment.push(rod(add(a.hand,[0,-.095,0]),add(a.hand,[0,.088,0]),.026,'moving'));
    sides[sign]={...a,hip:thigh,knee,ankle,toe:add(ankle,[0,-.044,-.151])};
  }
  return athlete(hip,chest,neck,sign=>sides[sign],equipment);
}
const definitions={
 'reverse-pec-deck':{pose:reverseFly},
 pullup:{pose:t=>assisted(t,false)},'assisted-dip':{pose:t=>assisted(t,true)},
 'hack-squat':{pose:hack},'belt-squat':{pose:belt},'standing-leg-curl':{pose:standingCurl},
 'hip-abductor':{pose:t=>hipMachine(t,false)},'hip-adductor':{pose:t=>hipMachine(t,true)},
 'machine-hip-thrust':{pose:thrustMachine},'machine-standing-calf':{pose:calfMachine},
 'machine-incline-press':{pose:t=>seatedLever(t,'incline')},
 'machine-high-row':{pose:t=>seatedLever(t,'high-row')},
 'machine-preacher-curl':{pose:t=>seatedLever(t,'preacher')},
 'machine-crunch':{pose:t=>trunkMachine(t,false)},
 'machine-back-extension':{pose:t=>trunkMachine(t,true)},
};
module.exports = {definitions};
