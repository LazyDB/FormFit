const { add, bend } = require('../../src/exercises/studio/geometry');
const { athlete, limb, rod, block, signs } = require('./authoring-motion.cjs');
const pad=(center,size)=>block(center,size,'upholstery');
const base=z=>[block([0,.055,z],[.68,.106,1.49]),
 ...signs.flatMap(s=>[block([s*.295,.056,z],[.093,.11,1.55]),block([0,.071,z+s*.599],[.82,.121,.092])])];

function elliptical(t){
  const hip=[.016*Math.sin(t*2*Math.PI),1.122,-.244],chest=add(hip,[0,.43,.114]),neck=add(chest,[0,.137,.019]);
  const e=[...base(.014),rod([-.179,.385,.471],[.179,.385,.471],.318,'plate'),
    rod([0,.31,.425],[0,1.284,.276],.044),block([0,1.25,.298],[.275,.127,.099]),...signs.map(s=>rod([s*.187,1.207,.269],[s*.187,1.207,.453],.026))];
  const sides={};
  for(const s of signs){
    const a=2*Math.PI*t+(s>0?Math.PI:0);
    const foot=[s*.192,.344+.085*Math.sin(a),-.206+.234*Math.cos(a)];
    const ankle=add(foot,[0,.082,-.066]);
    const thigh=add(hip,[s*.113,0,0]);
    const shoulder=add(chest,[s*.216,.019,0]);
    const hand=[s*.269,1.464,.264-.12*Math.cos(a)];
    const [elbow,wrist]=limb(shoulder,add(hand,[0,.017,-.045]),.32,.271,[s*.39,-1,-.1]);
    e.push(rod([s*.189,.457,.471],foot,.035)); e.push(pad(foot,[.152,.071,.366]));
    e.push(rod([s*.291,.777,.348],hand,.024,'moving'));
    sides[s]={hip:thigh,knee:bend(thigh,ankle,.431,.426,[0,.15,1]),ankle,toe:add(ankle,[0,-.049,.151]),shoulder,elbow,wrist,hand};
  }
  return athlete(hip,chest,neck,s=>sides[s],e);
}
function recumbent(t){
  const hip=[0,.706,-.445],chest=[0,1.079,-.594],neck=[0,1.208,-.645];
  const e=[...base(-.021),pad([0,.566,-.43],[.496,.089,.422]),block([0,.322,-.439],[.154,.59,.171]),
    block([0,.355,.462],[.353,.354,.491],'plate'),{...pad([0,.897,-.646],[.456,.643,.101]),pitch:-.23},
    rod([0,.443,.631],[0,1.128,.489],.041),block([0,1.128,.489],[.265,.116,.116])];
  const sides={};
  for(const s of signs){
    const a=2*Math.PI*t+(s>0?Math.PI:0);
    const pedal=[s*.181,.431+.164*Math.sin(a),.295+.159*Math.cos(a)];
    const ankle=add(pedal,[0,.087,-.058]),thigh=add(hip,[s*.108,0,0]),hand=[s*.293,.687,-.303];
    const shoulder=add(chest,[s*.219,.029,0]);
    const [elbow,wrist]=limb(shoulder,add(hand,[0,.036,-.027]),.32,.27,[s*.9,-1,-.37]);
    e.push(rod([s*.184,.431,.295],pedal,.023,'moving'),pad(pedal,[.145,.069,.172]),
      rod([s*.292,.686,-.493],[s*.29,.686,-.251],.026));
    sides[s]={hip:thigh,knee:bend(thigh,ankle,.427,.423,[0,1,-.15]),ankle,toe:add(ankle,[0,-.046,.139]),
      shoulder,elbow,wrist,hand};
  }
  return athlete(hip,chest,neck,s=>sides[s],e);
}
function stairmill(t){
  const hip=[.019*Math.sin(2*Math.PI*t),1.347,-.075],chest=add(hip,[0,.428,.083]),neck=add(chest,[0,.142,.014]);
  const e=[...base(-.123),block([0,.336,.096],[.669,.663,.49],'plate'),
    ...signs.flatMap(s=>[rod([s*.388,.331,.526],[s*.388,1.557,.43],.035),
      rod([s*.388,1.555,.43],[s*.362,1.379,-.415],.030),
      rod([s*.361,.127,-.477],[s*.362,1.379,-.415],.031)]),
    block([0,1.620,.478],[.413,.113,.15])];
  const belt=((t*2)%1);
  for(let step=0;step<6;step++){
    const phase=step-belt;
    e.push(block([0,.122+phase*.166,-.535+phase*.208],[.596,.063,.209],'moving'));
  }
  const sides={};
  for(const s of signs){
    const phase=(t+(s>0?.5:0))%1;
    const support=phase<.65;
    const a=support?phase/.65:(phase-.65)/.35;
    const d=support?1-a:a;
    const z=-.20+.27*d;
    const ankle=[s*.130,.49+.224*d+(support?0:.125*Math.sin(Math.PI*a)),z];
    const thigh=add(hip,[s*.113,0,0]);
    const shoulder=add(chest,[s*.21,.015,0]);
    const elbow=add(shoulder,[s*.031,-.291,.062*Math.sin(2*Math.PI*phase)]);
    const wrist=add(elbow,[0,-.229,.096]);
    sides[s]={hip:thigh,knee:bend(thigh,ankle,.43,.427,[0,.17,1]),ankle,toe:add(ankle,[0,-.041,.153]),shoulder,elbow,wrist};
  }
  return athlete(hip,chest,neck,s=>sides[s],e);
}

module.exports = {definitions:{
 elliptical:{pose:t=>elliptical(t>=1?0:t),cyclic:true},
 'recumbent-bike':{pose:t=>recumbent(t>=1?0:t),cyclic:true},
 stairmill:{pose:t=>stairmill(t>=1?0:t),cyclic:true},
}};
