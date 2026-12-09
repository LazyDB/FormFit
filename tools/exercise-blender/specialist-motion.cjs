const { add, bend, scale } = require('../../src/exercises/studio/geometry');
const { athlete, limb, lerp, prop, rod, block, signs } = require('./authoring-motion.cjs');
const dumbbell='../external/kimorel-dumbbell.glb',barbell='olympic-bar.glb';
const pad=(center,size,pitch=0)=>block(center,size,'upholstery',pitch);
const wall=(z=.62)=>block([0,.89,z],[1.02,1.78,.072]);
const platform=(center,size)=>block(center,size,'plate');
const chair=(z=-.24)=>[
  pad([0,.469,z],[.492,.083,.435]),pad([0,.803,z-.218],[.46,.49,.065]),
  ...signs.flatMap(s=>[-.185,.185].map(d=>block([s*.192,.211,z+d],[.066,.422,.069]))),
];
function arm(s,shoulder,hand,pole=[1,-1,-.2],offset=[0,0,-.042]){
  const [elbow,wrist]=limb(shoulder,add(hand,offset),.309,.273,[s*pole[0],pole[1],pole[2]]);
  return {shoulder,elbow,wrist,hand:add(wrist,scale(offset,-1))};
}
function body(hip,chest,neck,sides,equipment,head) {
  return athlete(hip,chest,neck,s=>sides[s],equipment,head);
}
function supportedSit(t){
  const hip=[0,.571+.357*t,-.257+.121*t],chest=add(hip,[0,.418,.15*(1-t)]),neck=add(chest,[0,.142,.045*(1-t)]);
  const s={};
  for(const sign of signs){
    const thigh=add(hip,[sign*.117,0,0]),ankle=[sign*.141,.088,.245];
    s[sign]={...arm(sign,add(chest,[sign*.216,.032,0]),[sign*.295,.945,.449],[1,-.8,-.3]),hip:thigh,
      knee:bend(thigh,ankle,.432,.426,[sign*.22,.11,1]),ankle,toe:add(ankle,[0,-.045,.15])};
  }
  return body(hip,chest,neck,s,[...chair(-.28),wall(-.56),platform([0,.93,.56],[1.04,.08,.25]),
    ...signs.map(sign=>block([sign*.445,.458,.61],[.091,.916,.085]))]);
}
function tap(t){
  const pulse=Math.sin(2*Math.PI*t), hip=[.033*pulse,.385,-.304],chest=add(hip,[.022*pulse,.117,.438]),neck=add(chest,[0,.033,.151]);
  const s={};
  for(const sign of signs){
    const active=Math.max(0,pulse*sign);
    const shoulder=add(chest,[sign*.208,0,0]);
    const hand=lerp([sign*.243,.045,.337],[-sign*.171,.486,.216],active);
    s[sign]={...arm(sign,shoulder,hand,[.48,-.76,-1],[0,.032,-.04]),
      hip:add(hip,[sign*.116,0,0]),knee:[sign*.177,.246,-.686],ankle:[sign*.215,.090,-1.072],toe:[sign*.215,.045,-.971]};
  }
  return body(hip,chest,neck,s,[]);
}
function proneT(t){
  const hip=[0,.146,-.227],chest=[0,.177,.195],neck=[0,.189,.326],s={};
  for(const sign of signs){
    const shoulder=add(chest,[sign*.214,.013,0]),elbow=add(shoulder,[sign*.282,-.048+.131*t,.014]);
    s[sign]={shoulder,elbow,wrist:add(elbow,[sign*.256,-.064+.107*t,.012]),hip:add(hip,[sign*.112,0,0]),
      knee:[sign*.115,.111,-.623],ankle:[sign*.115,.081,-1.019],toe:[sign*.118,.045,-1.166]};
  }
  return body(hip,chest,neck,s,[pad([0,.026,.454],[.231,.048,.227])],[0,.193,.449]);
}
function lyingAdduct(t){
  const hip=[0,.168,-.155],chest=[0,.17,.287],neck=[0,.167,.449];
  const s={
    '-1':{shoulder:[-.014,.099,.328],elbow:[.205,.056,.493],wrist:[.355,.046,.349],
      hip:[0,.103,-.121],knee:[-.025,.095+.076*t,-.518],ankle:[-.053,.074+.16*t,-.913],toe:[.059,.071+.16*t,-.98]},
    '1':{shoulder:[0,.289,.282],elbow:[.168,.194,.201],wrist:[.331,.05,.166],
      hip:[0,.226,-.11],knee:[.26,.471,-.177],ankle:[.382,.086,-.242],toe:[.391,.043,-.081]},
  };
  return body(hip,chest,neck,s,[pad([0,.044,.51],[.24,.083,.229])],[0,.161,.583]);
}
function singleCalf(t){
  const hip=[.107,.927+.089*t,-.107],chest=add(hip,[0,.421,.024]),neck=add(chest,[0,.149,.015]);
  const s={};
  for(const sign of signs){
    const thigh=add(hip,[sign*.114,0,0]);
    const ankle=sign>0?[.193,.095+.086*t,-.092-.024*t]:[-.037,.338+.088*t,-.33];
    s[sign]={...arm(sign,add(chest,[sign*.216,.023,0]),sign>0?[.372,1.127,.247]:[-.198,.842+.089*t,-.004],[.65,-1,-.7]),
      hip:thigh,knee:bend(thigh,ankle,.425,.424,[0,.05,1]),ankle,toe:sign>0?[.195,.046,.058]:add(ankle,[0,-.054,.127])};
  }
  return body(hip,chest,neck,s,[rod([.441,1.127,.243],[-.21,1.127,.243],.028),
    rod([.421,.05,.243],[.421,1.127,.243],.028),rod([-.235,.05,.243],[-.235,1.127,.243],.028)]);
}
function halfKneel(t){
  const hip=[0,.561-.048*t,-.265+.183*t],chest=add(hip,[0,.431,-.018+.038*t]),neck=add(chest,[0,.144,.014]),s={};
  for(const sign of signs){
    const thigh=add(hip,[sign*.112,0,0]);
    s[sign]={...arm(sign,add(chest,[sign*.215,.018,0]),[sign*.174,.614-.016*t,.091+.142*t],[.8,-.59,-1]),
      hip:thigh,knee:sign>0?[.152,.512,.197+.076*t]:[-.128,.102,-.274],
      ankle:sign>0?[.163,.086,.248]:[-.137,.084,-.696],toe:sign>0?[.171,.046,.391]:[-.142,.055,-.792]};
  }
  return body(hip,chest,neck,s,[pad([-.133,.018,-.304],[.35,.036,.331])]);
}
function adductorRock(t){
  const hip=[0,.511,-.343-.241*t],chest=add(hip,[0,-.042,.418]),neck=add(chest,[0,.043,.132]),s={};
  for(const sign of signs){
    const thigh=add(hip,[sign*.119,0,0]);
    s[sign]={...arm(sign,add(chest,[sign*.208,0,0]),[sign*.245,.047,.208],[.56,-.65,-1],[0,.034,-.046]),
      hip:thigh,knee:sign>0?[.48,.281,-.367]:[-.128,.074,-.414],
      ankle:sign>0?[.816,.088,-.389]:[-.136,.082,-.828],toe:sign>0?[.841,.05,-.248]:[-.141,.048,-.956]};
  }
  return body(hip,chest,neck,s,[]);
}
function upperMobility(t,mode){
  const seated=mode==='chair';
  const hip=[0,seated?.574:.925,-.222];
  const shift=mode==='scapula'?.066*t:mode==='wrist'?.166*t:mode==='calf'?.139*t:0;
  const chest=add(hip,[0,.438,seated?.061-.162*t:.089+shift]);
  const neck=add(chest,[0,.143,seated?.025-.045*t:.034+shift*.18]);
  const s={};
  for(const sign of signs){
    const shoulder=add(chest,[sign*.205,.019,0]),thigh=add(hip,[sign*.118,0,0]);
    const wristTarget=mode==='scapula'?[sign*.259,1.427,.491]:
      mode==='chair'?add(neck,[sign*.116,.077,-.053]):
      mode==='wrist'?[sign*.233,.895,.226]:[sign*.253,1.144,.523];
    const ankle=mode==='calf'?[sign*.133,.085,sign>0?.121:-.621]:
      seated?[sign*.147,.082,.273]:[sign*.14,.081,-.255];
    s[sign]={...arm(sign,shoulder,wristTarget,[.65,-.56,-.80],[0,.031,-.036]),
      hip:thigh,knee:bend(thigh,ankle,.432,.42,[0,.1,1]),ankle,toe:add(ankle,[0,-.041,.148])};
  }
  return body(hip,chest,neck,s,mode==='chair'?chair(-.29):mode==='wrist'?
    [platform([0,.863,.305],[.74,.064,.56]),...signs.flatMap(sign=>[-.14,.19].map(d=>block([sign*.306,.426,.31+d],[.071,.85,.070])))]:
    [wall(mode==='scapula'?.564:.594)]);
}
function flow(t){
  const phase=(t>=1?0:t)*3;
  if(phase>=2) {
    const alternate=(phase-2)*2;
    const a=alternate%1;
    const strength=Math.sin(Math.PI*a)**2;
    const from=flow(1/3);
    const to=upperMobility(.76,'calf');
    const s={};
    for(const sign of signs){
      const reference=from.side(sign), target=to.side(alternate>=1?-sign:sign);
      s[sign]=Object.fromEntries(Object.entries(reference).map(([name,position])=>
        [name,Array.isArray(target[name])?lerp(position,target[name],strength):position]));
    }
    return body(lerp(from.hip,to.hip,strength),lerp(from.chest,to.chest,strength),
      lerp(from.neck,to.neck,strength),s,[wall(.594)]);
  }
  const hinge=phase>=1;
  const a=phase%1;
  const n=(1-Math.cos(a*2*Math.PI))/2;
  const hip=[0,.916-(hinge?.071*n:0),-.16-(hinge?.16*n:0)];
  const angle=hinge?.73*n:.03;
  const chest=add(hip,[0,.434*Math.cos(angle),.434*Math.sin(angle)]);
  const neck=add(chest,[0,.145*Math.cos(angle),.145*Math.sin(angle)]);
  const s={};
  for(const sign of signs){
    const shoulder=add(chest,[sign*.218,.025,0]),thigh=add(hip,[sign*.116,0,0]),ankle=[sign*.134,.085,-.142];
    const armOffset=hinge?[sign*.046,-.53,.09]:
      [sign*.13*n,-.55+.17*n,.14*Math.sin(a*2*Math.PI)];
    s[sign]={...arm(sign,shoulder,add(shoulder,armOffset)),hip:thigh,knee:bend(thigh,ankle,.434,.421,[0,0,1]),
      ankle,toe:add(ankle,[0,-.039,.148])};
  }
  return body(hip,chest,neck,s,[wall(.594)]);
}
function sumo(t){
  const hip=[0,.584+.361*t,-.197+.143*t], chest=add(hip,[0,.422-.059*(1-t),.23-.19*t]),neck=add(chest,[0,.139,.052-.040*t]);
  const bar=[0,.237+.583*t,.135];
  const s={};
  for(const sign of signs){
    const thigh=add(hip,[sign*.128,0,0]),ankle=[sign*.292,.092,.049];
    s[sign]={...arm(sign,add(chest,[sign*.214,0,0]),[sign*.140,bar[1],bar[2]],[.34,-1,-.1]),
      hip:thigh,knee:bend(thigh,ankle,.421,.422,[sign*.83,.03,1]),ankle,toe:add(ankle,[sign*.073,-.048,.137])};
  }
  return body(hip,chest,neck,s,[prop(bar,[1.88,.452,.452],barbell)]);
}
function bandPull(t, seated){
  const hip=[0,.602,-.297],chest=add(hip,[0,.445,.035]),neck=add(chest,[0,.147,.03]);
  const e=seated?chair(-.32):[pad([0,.023,-.24],[.67,.044,.664])],s={};
  const anchor=[0,seated?1.075:1.855,.651];
  e.push(wall(.705),rod([-.099,anchor[1],anchor[2]],[.099,anchor[1],anchor[2]],.028));
  for(const sign of signs){
    const shoulder=add(chest,[sign*.215,0,0]),thigh=add(hip,[sign*.114,0,0]);
    const hand=seated?[sign*.156,1.052-.068*t,.343-.43*t]:[sign*.231,1.555-.575*t,.189-.037*t];
    const a=arm(sign,shoulder,hand,[.8,-1,-.8]);
    e.push(rod(anchor,a.hand,.012,'moving'));
    const ankle=seated?[sign*.151,.082,.223]:[sign*.145,.093,-.635];
    const knee=seated?[sign*.14,.553,.119]:[sign*.135,.102,-.045];
    s[sign]={...a,hip:thigh,knee,ankle,toe:add(ankle,[0,-.043,seated?.15:-.135])};
  }
  return body(hip,chest,neck,s,e);
}
function bandWalk(t){
  const lateral=.25*Math.sin(2*Math.PI*t);
  const hip=[lateral*.58,.812,-.109],chest=add(hip,[0,.435,.108]),neck=add(chest,[0,.144,.03]);
  const e=[],s={};
  for(const sign of signs){
    const thigh=add(hip,[sign*.116,0,0]),ankle=[sign*.173+lateral*(sign*lateral>0?1:.25),.084+Math.abs(lateral)*(sign*lateral>0?.32:.08),.038];
    s[sign]={...arm(sign,add(chest,[sign*.213,0,0]),[hip[0]+sign*.125,1.138,.193]),
      hip:thigh,knee:bend(thigh,ankle,.429,.422,[0,.1,1]),ankle,toe:add(ankle,[0,-.042,.149])};
  }
  const bands=signs.flatMap(sign=>[-1,1].map(end=>{
    const edge=lerp(s[sign].hip,s[sign].knee,.71);
    return add(edge,[sign*.084,0,end*.087]);
  }));
  e.push(...[[0,1],[1,3],[3,2],[2,0]].map(([a,b])=>rod(bands[a],bands[b],.013,'moving')));
  return body(hip,chest,neck,s,e);
}

const definitions={
 'counter-sit-to-stand':{pose:supportedSit},'plank-shoulder-tap':{pose:tap,cyclic:true},
 'prone-t':{pose:proneT},'side-lying-adduction':{pose:lyingAdduct},'single-leg-calf':{pose:singleCalf},
 'hip-flexor-rock':{pose:halfKneel},'adductor-rock':{pose:adductorRock},
 'scapular-wall-push':{pose:t=>upperMobility(t,'scapula')},
 'supported-calf-stretch':{pose:t=>upperMobility(t,'calf')},
 'thoracic-chair-extension':{pose:t=>upperMobility(t,'chair')},
 'wrist-rock':{pose:t=>upperMobility(t,'wrist')},
 stretch:{pose:flow,cyclic:true},'barbell-sumo-deadlift':{pose:sumo,equipment:[barbell]},
 'band-lat-pulldown':{pose:t=>bandPull(t,false)},'band-seated-row':{pose:t=>bandPull(t,true)},
 'band-lateral-walk':{pose:bandWalk,cyclic:true},
};
module.exports={definitions};
