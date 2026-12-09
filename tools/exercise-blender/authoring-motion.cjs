const { add, scale, bend } = require('../../src/exercises/studio/geometry');

const signs = [-1, 1];
const dumbbell = '../external/kimorel-dumbbell.glb';
const barbell = 'olympic-bar.glb';
const flat = 'flat-bench.glb';
const incline = 'incline-bench.glb';
const prop = (center,size,asset,pitch=0,yaw=0) => ({center,size,asset,pitch,yaw,material:'equipment'});
const block = (center,size,material='equipment',pitch=0) => ({center,size,material,pitch});
const rod = (from,to,radius=.02,material='equipment') => ({from,to,radius,material});
const lerp = (a,b,t) => a.map((value,i)=>value+(b[i]-value)*t);

function limb(a,b,upper,lower,pole) {
  const delta=b.map((value,i)=>value-a[i]);
  const length=Math.hypot(...delta);
  const scaleBy=Math.min(1,(upper+lower-.004)/(length||1));
  const end=add(a,scale(delta,scaleBy));
  return [bend(a,end,upper,lower,pole),end];
}

function athlete(hip,chest,neck,limbs,equipment=[],head=add(neck,[0,.106,.016])) {
  return {hip,chest,neck,head,equipment,orientTorso:true,side:limbs};
}

function standing(t,{mode='curl',implement='bar',carry=false}={}) {
  const cycle=t*2*Math.PI;
  const lift=mode==='shrug'?.079*t:mode==='calf'?.102*t:0;
  const sway=carry?.025*Math.sin(cycle):0;
  const hip=[sway,.907+(mode==='calf'?lift:0),-.038],chest=add(hip,[0,.430,.027]),neck=add(chest,[0,.147,0]);
  const center=[0,mode==='calf'?neck[1]-.045:.838+(mode==='shrug'?lift:.511*(1-(1-t)**2)),mode==='calf'?-.136:.210+.090*Math.sin(Math.PI*t)];
  const gear=[];
  const arms={};
  for(const s of signs) {
    const shoulder=add(chest,[s*.221, mode==='shrug'?lift+.024:.024,0]);
    const elbow=add(shoulder,[s*.040,-.285,.015]);
    let hand= mode==='calf'?[s*.407,center[1],center[2]]:mode==='shrug'||carry?[shoulder[0]+s*.045,shoulder[1]-.565,.105]:[s*.239,center[1],center[2]];
    const [mid,wrist]=limb(shoulder,add(hand,[0,.040,-.028]),.305,.268,[s*.68,-.67,-1]);
    hand=add(wrist,[0,-.040,.028]);
    if(['curl','reverse','hammer'].includes(mode)) {
      const angle=.10 + 2.05*t;
      const tip=add(elbow,[0,-.265*Math.cos(angle),.265*Math.sin(angle)]);
      hand=add(tip,[0,-.051*Math.cos(angle),.051*Math.sin(angle)]);
      arms[s]={shoulder,elbow,wrist:tip,hand,pronated:mode==='reverse'};
    } else arms[s]={shoulder,elbow:mid,wrist,hand};
  }
  if(implement==='bar') {
    const mid=lerp(arms[-1].hand,arms[1].hand,.5);
    gear.push(prop(mid,[1.74,.20,.20],barbell,0,mode==='reverse'?Math.PI:0));
  } else if(implement==='band') {
    for(const s of signs) gear.push(rod([s*.151,.032,.064],arms[s].hand,.012,'moving'));
  } else {
    for(const s of signs) if(implement!=='single'||s===1) gear.push(prop(arms[s].hand,[.246,.13,.13],dumbbell,0,mode==='hammer'?Math.PI/2:0));
  }
  return athlete(hip,chest,neck,s=>{
    const thigh=add(hip,[s*.112,0,0]);
    const stride=carry?s*.17*Math.cos(cycle):0;
    const ankle=[s*.133,.094+(mode==='calf'?lift:carry?Math.max(0,s*Math.sin(cycle))*.103:0),.032+stride-(mode==='calf'?t*.018:0)];
    return {...arms[s],hip:thigh,knee:bend(thigh,ankle,.433,.425,[0,.15,1]),ankle,
      toe:[s*.133,mode==='calf'?.052:ankle[1]-.043,mode==='calf'?.179:ankle[2]+.142]};
  },gear);
}

function benchExercise(t,{angle=0,exercise='press',grip='dumbbells',floor=false}={}) {
  const sitting=angle>=1.2;
  const prone=exercise==='row';
  const benchY=floor?.035:.447;
  const hip=[0,benchY+(floor?.09:.111),sitting?.01:prone?-.32:.32];
  const up=[0,Math.sin(angle),(prone?1:-1)*Math.cos(angle)];
  const chest=add(hip,add(scale(up,.39),[0,.035,0]));
  const neck=add(chest,scale(up,.151));
  const head=add(neck,scale(up,.115));
  const gear=floor?[]:sitting?[
    block([0,.055,0],[.54,.10,.71]),block([0,.248,-.014],[.165,.47,.135]),
    block([0,.450,.008],[.476,.098,.438],'upholstery'),
    block([0,.795,-.213],[.433,.625,.095],'upholstery',-.13),
  ]:[prop([0,.34,0],[.51,angle>1?.78:.68,1.23],angle>.05?incline:flat,0,prone?0:Math.PI)];
  const limbs={};
  for(const s of signs) {
    const shoulder=add(chest,[s*.216,prone?-.018:.018,0]);
    let hand;
    let pole=[s*.9,-1,0];
    if (exercise==='row') {
      hand=add(shoulder,[s*.035,-.58+.263*t,.02-.192*t]);
      pole=[s*.62,-.30,.95];
    } else if(exercise==='curl') {
      const q=.10+2.05*t;
      hand=add(shoulder,[s*.056,-.30-.285*Math.cos(q),-.10+.285*Math.sin(q)]);
    } else {
      const width=grip==='neutral'?.219:.289;
      const start=add(shoulder,[s*(width-.216),floor?.237:.175,.036+sitting*.12]);
      const end=add(shoulder,[s*.047,.537,sitting?.14:.072]);
      hand=lerp(start,end,t);
    }
    const [elbow,wrist]=limb(shoulder,add(hand,[0,-.048,.004]),.312,.275,pole);
    hand=add(wrist,[0,.048,-.004]);
    const thigh=add(hip,[s*.112,0,0]);
    const knee=add(thigh,[s*.039,sitting?-.067:.095,prone?-.285:.34]);
    const ankle=add(knee,[s*.01,-knee[1]+.076,prone?-.12:.055]);
    limbs[s]={shoulder,elbow,wrist,hand,hip:thigh,knee,ankle,toe:add(ankle,[0,-.041,.149])};
    if(grip!=='bar') gear.push(prop(hand,[.25,.13,.13],dumbbell,0,grip==='neutral'?Math.PI/2:0));
  }
  if(grip==='bar') gear.push(prop(lerp(limbs[-1].hand,limbs[1].hand,.5),[1.875,.26,.26],barbell));
  return athlete(hip,chest,neck,s=>limbs[s],gear,head);
}

function supportedRow(t) {
  const hip=[.21,.891,-.33],chest=[.18,.994,.094],neck=[.17,1.039,.245];
  const gear=[prop([-.36,.27,.17],[.46,.54,1.18],flat)];
  return athlete(hip,chest,neck,s=>{
    const thigh=add(hip,[s*.116,0,0]), shoulder=add(chest,[s*.212,0,0]);
    const grip=s<0?[-.330,.563,.316]:[.392,.485+.283*t,.19-.39*t];
    const [elbow,wrist]=limb(shoulder,add(grip,[0,.04,0]),.315,.272,[s*.62, -.24,-1]);
    const hand=add(wrist,[0,-.04,0]);
    if(s>0) gear[1]=prop(hand,[.25,.14,.14],dumbbell,0,Math.PI/2);
    const ankle=s<0?[-.36,.575,-.277]:[.365,.082,-.498];
    const knee=s<0?[-.36,.601,.057]:bend(thigh,ankle,.433,.436,[0,.18,1]);
    return {shoulder,elbow,wrist,hand,hip:thigh,knee,ankle,toe:add(ankle,[0,-.035,s<0?-.137:.147])};
  },gear);
}

function overheadExtension(t, pullover=false) {
  const hip=pullover?[0,.559,.32]:[0,.911,0];
  const chest=add(hip,pullover?[0,.045,-.42]:[0,.451,.021]);
  const neck=add(chest,pullover?[0,.012,-.15]:[0,.143,.006]);
  const gear=pullover?[prop([0,.27,0],[.5,.54,1.25],flat)]:[];
  const grip=pullover ? add(chest,[0,.551*Math.cos(t*1.06),-.551*Math.sin(t*1.06)]) :
    [0,1.882-.313*t,.03-.245*t];
  gear.push(prop(grip,[.245,.14,.14],dumbbell,0,pullover?0:Math.PI/2));
  return athlete(hip,chest,neck,s=>{
    const shoulder=add(chest,[s*.218,0,0]);
    const hand=add(grip,[s*.065,0,0]);
    const [elbow,wrist]=limb(shoulder,add(hand,[0,-.05,0]),.31,.271,[s*.63,1,.15]);
    const thigh=add(hip,[s*.114,0,0]);
    const ankle=pullover?[s*.159,.079,.794]:[s*.14,.081,.028];
    const knee=bend(thigh,ankle,.429,.420,[0,1,1]);
    return {shoulder,elbow,wrist,hand,hip:thigh,knee,ankle,toe:add(ankle,[0,-.036,.149])};
  },gear,pullover?add(neck,[0,.025,-.110]):undefined);
}

function kneeHold(t) {
  const t2=Math.min(1,t*2);
  const hip=[0,.212+.143*t2,-.037],chest=add(hip,[0,.057,.412]),neck=add(chest,[0,.047,.11]);
  return athlete(hip,chest,neck,s=>{
    const shoulder=add(chest,[s*.217,.01,0]);
    const elbow=s===1?[.264,.111,.475]:[-.18,.092,.50];
    const wrist=add(elbow,[0,-.046,.246]);
    return {shoulder,elbow,wrist,hip:add(hip,[s*.107,0,0]),knee:[s*.103,.092,-.452],
      ankle:[s*.107,.101,-.744],toe:[s*.107,.076,-.897]};
  });
}

const definitions = {
  dbrow:{pose:supportedRow,equipment:[flat,dumbbell]},
  dbpress:{pose:t=>benchExercise(t,{angle:1.38}),equipment:[dumbbell]},
  dbbench:{pose:t=>benchExercise(t),equipment:[flat,dumbbell]},
  'db-incline-press':{pose:t=>benchExercise(t,{angle:.53}),equipment:[incline,dumbbell]},
  'db-neutral-press':{pose:t=>benchExercise(t,{grip:'neutral'}),equipment:[flat,dumbbell]},
  'db-chest-supported-row':{pose:t=>benchExercise(t,{angle:.53,exercise:'row'}),equipment:[incline,dumbbell]},
  'db-incline-curl':{pose:t=>benchExercise(t,{angle:1.09,exercise:'curl'}),equipment:[incline,dumbbell]},
  'db-triceps-extension':{pose:t=>overheadExtension(t),equipment:[dumbbell]},
  'db-pullover':{pose:t=>overheadExtension(t,true),equipment:[dumbbell,flat]},
  'db-hammer-curl':{pose:t=>standing(t,{mode:'hammer',implement:'dumbbells'}),equipment:[dumbbell]},
  'db-shrug':{pose:t=>standing(t,{mode:'shrug',implement:'dumbbells'}),equipment:[dumbbell]},
  'db-suitcase-carry':{pose:t=>standing(t,{mode:'carry',implement:'single',carry:true}),equipment:[dumbbell],cyclic:true},
  'db-farmer-carry':{pose:t=>standing(t,{mode:'carry',implement:'dumbbells',carry:true}),equipment:[dumbbell],cyclic:true},
  'barbell-incline-bench':{pose:t=>benchExercise(t,{angle:.53,grip:'bar'}),equipment:[incline,barbell]},
  'barbell-floor-press':{pose:t=>benchExercise(t,{floor:true,grip:'bar'}),equipment:[barbell]},
  'barbell-curl':{pose:t=>standing(t),equipment:[barbell]},
  'barbell-reverse-curl':{pose:t=>standing(t,{mode:'reverse'}),equipment:[barbell]},
  'barbell-shrug':{pose:t=>standing(t,{mode:'shrug'}),equipment:[barbell]},
  'barbell-calf-raise':{pose:t=>standing(t,{mode:'calf'}),equipment:[barbell]},
  'band-shrug':{pose:t=>standing(t,{mode:'shrug',implement:'band'})},
  bandcurl:{pose:t=>standing(t,{implement:'band'})},
  sideplank:{pose:kneeHold,timed:true}
};

module.exports = { definitions, athlete, limb, lerp, prop, rod, block, signs };
