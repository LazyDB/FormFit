const { add, bend, scale } = require('./geometry');

const mat = { center:[0,.006,-.28],size:[.74,.022,1.98],material:'mat' };
function floorPress(amount,{ knee = false, forearm = false, incline = 0, decline = 0, narrow = false, hold = false } = {}) {
  const anchor = [0,knee?.077:.10+decline,knee?-.47:-.84];
  const startLean = (forearm ? knee ? .33 : .22 : knee ? .62 : .414) + incline*.36-decline*.83;
  const lean = startLean - amount*(hold ? .007 : .27);
  const hip = add(anchor,[0,(knee?.42:.83)*Math.sin(lean),(knee?.42:.83)*Math.cos(lean)]);
  const chest = add(hip,[0,.46*Math.sin(lean),.46*Math.cos(lean)]);
  const neck = add(chest,[0,.045,.105]);
  const equipment = [mat];
  if (incline) equipment.push({ center:[0,incline-.055,.42],size:[.76,.11,.48] },...[-1,1].map(s=>({center:[s*.29,incline*.45,.42],size:[.08,incline*.9,.35]})));
  if (decline) equipment.push({ center:[0,decline-.055,-.98],size:[.67,.11,.44] },...[-1,1].map(s=>({center:[s*.24,decline*.45,-.98],size:[.08,decline*.90,.35]})));
  return {
    hip,chest,neck,head:add(neck,[0,.065,.083]),primary:'chest',secondary:'arms',equipment,
    side(s) {
      const shoulder=add(chest,[s*.19,0,0]), thigh=add(hip,[s*.10,0,0]), leg=[s*.10,anchor[1],anchor[2]];
      const forearmZ = anchor[2]+(knee?.88:1.29)*Math.cos(startLean);
      const wrist=[s*(narrow?.16:.24),incline+.071,forearm ? forearmZ+.265 : .47];
      const elbow = forearm ? [s*.195,.072,wrist[2]-.265] : bend(shoulder,wrist,.31,.28,[s*.65,-.10,-1]);
      const ankle=knee?add(leg,[0,.045,-.39]):leg;
      return { shoulder,elbow,wrist,hip:thigh,knee:knee?leg:add(leg,scale([0,Math.sin(lean),Math.cos(lean)],.42)),
        ankle,toe:add(ankle,[0,-.064,.13]),hand:add(wrist,[0,-.022,.021]) };
    },
  };
}

function bridge(amount,single=false) {
  const chest=[0,.225,.49], hip=[0,.16+amount*.35,.045+amount*.08], neck=[0,.158,.61];
  return { chest,hip,neck,head:[0,.148,.713],primary:'glutes',secondary:'legs',equipment:[mat],
    side(s) {
      const thigh=add(hip,[s*.115,0,0]), ankle=[s*.136,.077,-.52];
      const bent=bend(thigh,ankle,.415,.413,[0,1,.08]);
      const knee=single&&s===1?add(thigh,[0,.235,-.34]):bent;
      const foot=single&&s===1?add(knee,[0,.17,-.375]):ankle;
      return { shoulder:[s*.203,.20,.48],elbow:[s*.24,.079,.23],wrist:[s*.235,.059,-.032],
        hip:thigh,knee,ankle:foot,toe:add(foot,[0,-.033,-.158]) };
    },
  };
}

function heelSlide(t) {
  const base=bridge(0);
  return {...base,primary:'legs',secondary:'core',side(s) {
    const first=base.side(s);
    const ankle=s===1?[s*.136,.077,-.52-.251*t]:first.ankle;
    return {...first,ankle,knee:bend(first.hip,ankle,.415,.413,[0,1,0]),toe:add(ankle,[0,-.033,-.158])};
  }};
}

function hipHinge(t) {
  const angle=.06+1.02*t;
  const hip=[0,.93-.055*t,-.20*t];
  const spine=length=>add(hip,[0,length*Math.cos(angle),length*Math.sin(angle)]);
  const chest=spine(.46),neck=spine(.61);
  return {hip,chest,neck,head:spine(.75),primary:'glutes',secondary:'legs',
    side(s) {
      const shoulder=add(chest,[s*.224,0,0]), thigh=add(hip,[s*.13,0,0]), ankle=[s*.13,.10,0];
      const elbow=add(shoulder,[s*.027,-.275,.040]),wrist=add(elbow,[0,-.253,.017]);
      return { shoulder,elbow,wrist,hip:thigh,knee:bend(thigh,ankle,.418,.417,[0,0,1]),
        ankle,toe:[s*.13,.05,.17] };
    },
  };
}

function march(t, sitting) {
  const cycle=t*2*Math.PI;
  const hip=[0,sitting?.535:.915,-.04];
  const chest=add(hip,[0,.42,.025]);
  const neck=add(chest,[0,.145,0]);
  return { hip,chest,neck,head:add(neck,[0,.105,.02]),primary:'legs',
    equipment:sitting?[{center:[0,.424,-.18],size:[.53,.075,.46],material:'upholstery'},
      ...[-1,1].flatMap(s=>[-.34,.005].map(z=>({center:[s*.21,.194,z],size:[.045,.39,.045]})))]:[],
    side(s) {
      const wave=Math.sin(cycle)*s;
      const lift=Math.max(0,wave);
      const thigh=add(hip,[s*.117,0,0]);
      const ankle=[s*.117,.10+lift*(sitting?.105:.235),sitting?.40:lift*.19];
      const shoulder=add(chest,[s*.22,0,0]);
      const elbow=add(shoulder,[s*.018,-.28,sitting?.03:-wave*.15]);
      const wrist=add(elbow,[0,-.24,sitting?.05:.09-wave*.04]);
      return {shoulder,elbow,wrist,hip:thigh,knee:bend(thigh,ankle,.42,.42,[0,.12,1]),
        ankle,toe:add(ankle,[0,-.051,.161])};
    },
  };
}

function curlUp(t) {
  const base=bridge(0);
  const chest=add(base.chest,[0,.108*t,-.043*t]);
  const neck=add(base.neck,[0,.145*t,-.108*t]);
  const head=add(base.head,[0,.183*t,-.151*t]);
  return { ...base,chest,neck,head,primary:'core',secondary:null,
    side(s) {
      const leg=base.side(s), shoulder=add(chest,[s*.20,0,-.02]);
      const elbow=add(shoulder,[s*.037,-.083,-.26]);
      return {...leg,shoulder,elbow,wrist:add(elbow,[0,-.03,-.245])};
    },
  };
}

const floorDefinitions = {
  march: {model:'floor',pose:t=>march(t,false),camera:38,cyclic:true,duration:1900},
  'seated-march': {model:'chair',pose:t=>march(t,true),camera:53,cyclic:true,duration:2450},
  'curl-up': {model:'mat',pose:curlUp,camera:78,elevation:24},
  pushup: {model:'mat',pose:floorPress,camera:72},
  kneepush: {model:'mat',pose:t=>floorPress(t,{knee:true}),camera:70},
  'close-incline-push': {model:'raised-bench',pose:t=>floorPress(t,{incline:.48,narrow:true}),camera:65},
  'decline-push': {model:'raised-bench',pose:t=>floorPress(t,{decline:.30}),camera:67},
  'high-plank': {model:'mat',pose:t=>floorPress(t,{hold:true}),camera:75,timed:true,duration:10000},
  fullplank: {model:'mat',pose:t=>floorPress(t,{forearm:true,hold:true}),camera:75,timed:true,duration:10000},
  plank: {model:'mat',pose:t=>floorPress(t,{knee:true,forearm:true,hold:true}),camera:73,timed:true,duration:10000},
  bridge: {model:'mat',pose:t=>bridge(t),camera:78,elevation:19},
  'single-leg-bridge': {model:'mat',pose:t=>bridge(t,true),camera:72,elevation:19},
  'heel-slide': {model:'mat',pose:heelSlide,camera:64,elevation:28},
  'standing-hip-hinge': {model:'floor',pose:hipHinge,camera:77},
};
module.exports = { floorDefinitions };
