const add = (a, b) => a.map((value, index) => value + b[index]);
const sub = (a, b) => a.map((value, index) => value - b[index]);
const scale = (a, factor) => a.map(value => value * factor);
const dot = (a, b) => a.reduce((total, value, index) => total + value * b[index], 0);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = vector => scale(vector, 1 / (Math.hypot(...vector) || 1));

function limb(faces, a, b, width, endWidth, material, sides) {
  const axis = unit(sub(b, a));
  const x = unit(cross(axis, Math.abs(axis[1]) > .85 ? [0,0,1] : [0,1,0]));
  const y = cross(axis, x);
  const ring = (point, radius) => Array.from({ length: sides }, (_, index) => {
    const theta = index * Math.PI * 2 / sides;
    return add(point, add(scale(x, Math.cos(theta)*radius), scale(y, Math.sin(theta)*radius)));
  });
  const near = ring(a, width), far = ring(b, endWidth);
  faces.push({ vertices: [...near].reverse(), material }, { vertices: far, material });
  for (let index = 0; index < sides; index++) {
    const next = (index + 1) % sides;
    faces.push({ vertices: [near[index], near[next], far[next], far[index]], material });
  }
}
function box(faces, center, sizes, material, pitch = 0) {
  const [x,y,z] = sizes.map(size => size / 2);
  const vertices = [[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]]
    .map(([vx,vy,vz]) => add([vx, vy*Math.cos(pitch)-vz*Math.sin(pitch), vy*Math.sin(pitch)+vz*Math.cos(pitch)], center));
  for (const face of [[3,2,1,0],[4,5,6,7],[0,1,5,4],[3,7,6,2],[0,4,7,3],[2,6,5,1]]) {
    faces.push({ vertices: face.map(index => vertices[index]), material });
  }
}
function bend(a, b, upper, lower, direction) {
  const axis = unit(sub(b,a));
  const distance = Math.hypot(...sub(b,a));
  const span = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * Math.max(.001,distance));
  const normal = unit(sub(direction, scale(axis,dot(direction,axis))));
  return add(add(a,scale(axis,span)),scale(normal,Math.sqrt(Math.max(0,upper ** 2 - span ** 2))));
}
const materials = {
  skin: [180,195,201], top: [99,124,126], shorts: [66,80,86], shoes: [206,214,217],
  mat: [44,56,64], upholstery: [46,54,65], moving: [216,151,96], cable: [160,178,189],
  blenderSkin: [188,157,137], blenderTop: [65,105,107], blenderTights: [51,67,74], blenderShoes: [171,192,192],
  blenderFrame: [91,113,127], blenderMetal: [161,184,194], blenderRubber: [57,69,80],
  blenderPad: [76,93,109], blenderAccent: [216,114,68],
  blenderPrimary: [198,246,92], blenderSecondary: [134,215,229],
  primary: [198,246,92], secondary: [134,215,229], equipment: [89,106,115], plate: [58,75,86], floor: [47,60,65],
};
function render(pose, { yaw = 35, zoom = 1, detail = 6, overlay = false, framing = 1, target = [0,.93,0], elevation = 11.36, skinned = null, equipment = null, staticProjection = null } = {}) {
  const faces = [];
  if (!staticProjection) box(faces,[0,-.055,0],[2.4,.09,2.4],'floor');
  const draw = (a,b,r,t,material) => limb(faces,a,b,r,t,material,detail);
  const improved = pose?.rig === 'machine';
  const highlight = (region, fallback) => overlay && pose.primary === region ? 'primary' :
    overlay && pose.secondary === region ? 'secondary' : fallback;
  if (skinned) faces.push(...skinned);
  else {
  draw(pose.hip,pose.chest,.174,.234,improved && pose.primary === 'back' ? 'top' : highlight('chest','top'));
  draw(pose.hip,add(pose.hip,[0,-.11,0]),.178,.173,'shorts');
  draw(pose.chest,pose.neck,.12,.073,'top');
  draw(pose.neck,pose.head,.070,.101,'skin');
  draw(pose.head,add(pose.head,[0,.115,0]),.103,.075,'skin');
  if (improved) {
    draw(add(pose.head,[0,-.039,0]),pose.head,.074,.101,'skin');
    draw(add(pose.head,[0,.010,.081]),add(pose.head,[0,.045,.090]),.037,.028,'skin');
    if (overlay && pose.primary === 'back') {
      for (const s of [-1,1]) draw(add(pose.hip,[s*.081,.15,-.144]),add(pose.chest,[s*.122,-.05,-.139]),.038,.066,'primary');
    }
  } else box(faces,add(pose.head,[0,.004,.084]),[.075,.065,.033],'skin');
  for (const side of [-1,1]) {
    const { shoulder, elbow, wrist, hip, knee, ankle, toe, weight, hand } = pose.side(side);
    draw(shoulder,elbow,.071,.053,improved ? highlight(['triceps','shoulders'].includes(pose.primary) ? pose.primary : 'arms','skin') : overlay && ['arms','shoulders'].includes(pose.primary) ? 'primary' : overlay && pose.primary==='chest' ? 'secondary':'skin');
    draw(elbow,wrist,.055,.032,'skin');
    draw(hip,knee,.092,.062,overlay && ['legs','hamstrings','glutes'].includes(pose.primary) ? 'primary' : overlay && pose.secondary==='legs' ? 'secondary':'shorts');
    draw(knee,ankle,.065,.038,overlay && pose.primary==='calves' ? 'primary' : 'skin');
    draw(ankle,toe,.052,.045,'shoes');
    if (improved) {
      draw(add(elbow,[0,-.025,0]),add(elbow,[0,.025,0]),.043,.043,'skin');
      draw(add(knee,[0,-.033,0]),add(knee,[0,.030,0]),.058,.059,highlight('legs','skin'));
      if (hand) draw(add(hand,[-.023,0,0]),add(hand,[.023,0,0]),.038,.037,'skin');
    }
    if (weight) {
      const axis = weight.axis;
      draw(add(wrist,scale(axis,-.12)),add(wrist,scale(axis,.12)),.021,.021,'equipment');
      for(const sign of [-1,1]) {
        const end=add(wrist,scale(axis,sign*.12));
        draw(add(wrist,scale(axis,sign*.075)),end,.064,.055,'plate');
      }
    }
  }
  }
  if (skinned && !equipment) for (const sign of [-1,1]) {
    const { wrist,weight }=pose.side(sign);
    if (!weight) continue;
    const axis=weight.axis;
    draw(add(wrist,scale(axis,-.12)),add(wrist,scale(axis,.12)),.021,.021,'equipment');
    for(const side of [-1,1]) draw(add(wrist,scale(axis,side*.075)),add(wrist,scale(axis,side*.12)),.064,.055,'plate');
  }
  if (equipment) faces.push(...equipment);
  for (const item of equipment ? [] : pose.equipment || []) {
    if (item.from) draw(item.from,item.to,item.radius,item.radius,item.material);
    else box(faces,item.center,item.size,item.material || 'equipment',item.pitch);
  }
  const angle=yaw*Math.PI/180, sin=Math.sin(angle), cos=Math.cos(angle);
  const tilt=elevation*Math.PI/180;
  const camera = [sin*Math.cos(tilt),Math.sin(tilt),cos*Math.cos(tilt)];
  const right = [cos,0,-sin], up = cross(camera,right), light = unit([-2,4,3]);
  const center = target, factor=112*zoom*framing;
  const projected = faces.flatMap(({vertices,material})=>{
    const coordinates=vertices.map(point=>sub(point,center));
    const normal=unit(cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0])));
    if (material.startsWith('blender') && dot(normal,camera)<=0) return [];
    const strength=skinned ? (.59+.34*Math.max(0,dot(normal,light))) : improved ? .56+.36*Math.max(0,dot(normal,light))+.08*Math.max(0,-dot(normal,camera)) : .65+.35*Math.max(0,dot(normal,light));
    return {
      depth: (material==='floor' ? -100 : material==='mat' ? -99 : 0)+coordinates.reduce((sum,point)=>sum+dot(point,camera),0)/coordinates.length,
      points: coordinates.map(point=>`${(160+dot(point,right)*factor).toFixed(1)},${(128-dot(point,up)*factor).toFixed(1)}`).join(' '),
      fill: `rgb(${materials[material].map(value=>Math.round(value*(skinned?Math.round(strength*12)/12:strength))).join(',')})`,
    };
  });
  return (staticProjection ? projected.concat(staticProjection) : projected).sort((a,b)=>a.depth-b.depth);
}
function frameModel(model) {
  const samples = [0,.25,.5,.75,1].map(value=>model.pose(value));
  const points = samples.flatMap(pose => {
    const skeleton = [pose.hip,pose.chest,pose.neck,add(pose.head,[0,.16,0])];
    return [...skeleton,...[-1,1].flatMap(sign => {
      const side = pose.side(sign);
      return [side.elbow,side.wrist,side.knee,side.ankle,side.toe];
    }),...(pose.equipment || []).flatMap(item=>item.from ? [item.from,item.to] :
      [-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>add(item.center,item.size.map((n,i)=>n*[x,y,z][i]/2))))))];
  });
  const target = [0,1,2].map(axis => (Math.max(...points.map(p=>p[axis]))+Math.min(...points.map(p=>p[axis])))/2);
  const radius = Math.max(...points.map(point=>Math.hypot(...sub(point,target))));
  return { target, framing: Math.min(1.21, 1.00/(radius+.10)) };
}
module.exports = { add, scale, bend, render, frameModel };
