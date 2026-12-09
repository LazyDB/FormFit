const topology = require('./blender/body.json');
const clips = require('./blender/clips');
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const materials = ['blenderSkin','blenderTop','blenderTights','blenderShoes'];
const equipmentMaterials = ['blenderFrame','blenderMetal','blenderRubber','blenderPad','blenderAccent'];

function decodeBytes(text) {
  const bytes = new Uint8Array(Math.floor(text.length*3/4)-(text.endsWith('==')?2:text.endsWith('=')?1:0));
  for(let read=0,write=0;read<text.length;read+=4) {
    const value=(alphabet.indexOf(text[read])<<18)|(alphabet.indexOf(text[read+1])<<12)|
      (Math.max(0,alphabet.indexOf(text[read+2]))<<6)|Math.max(0,alphabet.indexOf(text[read+3]));
    bytes[write++]=value>>16;
    if(write<bytes.length) bytes[write++]=value>>8;
    if(write<bytes.length) bytes[write++]=value;
  }
  return bytes;
}

function decodeSamples(bytes) {
  const view=new DataView(bytes.buffer);
  return Int16Array.from({length:bytes.length/2},(_,index)=>view.getInt16(index*2,true));
}

function decodeFrameDeltas(bytes,stride,frames) {
  const coordinates = new Int16Array(stride*frames);
  let start = 0;
  for (let i=0;i<coordinates.length;i++) {
    let value = 0, shift = 0, byte;
    do {
      if (start>=bytes.length || shift>14) throw Error('Invalid packed vertex stream');
      byte=bytes[start++];
      value|=(byte&127)<<shift;
      shift+=7;
    } while (byte&128);
    const delta=(value>>>1)^-(value&1);
    const sample=(i>=stride?coordinates[i-stride]:0)+delta;
    if (sample< -32768 || sample>32767) throw Error('Packed vertex sample outside 16-bit range');
    coordinates[i]=sample;
  }
  if (start!==bytes.length) throw Error('Unexpected packed vertex data');
  return coordinates;
}

function openClip(id) {
  if (!Object.hasOwn(clips,id)) return null;
  const clip=clips[id]();
  const stride=topology.vertices*3;
  if (!Number.isInteger(clip.frameCount) || clip.frameCount<2 || clip.frameCount>120) {
    throw Error('Invalid Blender frame count');
  }
  const bytes=decodeBytes(clip.data);
  const coordinates=clip.codec==='vertex-deltas-v1'
    ? decodeFrameDeltas(bytes,stride,clip.frameCount) : decodeSamples(bytes);
  if(coordinates.length!==stride*clip.frameCount) throw Error('Invalid Blender clip length');
  const decoded = { coordinates,stride,frames:clip.frameCount };
  if (!clip.checkpoint && !clip.bakedEquipment) return decoded;
  if (!Array.isArray(clip.equipment) || clip.regions?.length !== topology.faces.length) {
    throw Error('Invalid baked equipment mesh data');
  }
  decoded.checkpoint = true;
  decoded.regions = clip.regions;
  decoded.equipment = clip.equipment.map(item => {
    const vertices = item.vertices.map(vertex => vertex.map(value => value / 1000));
    return {
      ...item, vertices,
      staticFaces: item.transforms ? null : meshFaces(vertices,item.faces,equipmentMaterials),
    };
  });
  return decoded;
}

function frameSample(clip,time) {
  const amount=Math.max(0,Math.min(1,time))*(clip.frames-1);
  const left=Math.floor(amount),right=Math.min(clip.frames-1,left+1);
  return [left,right,amount-left];
}

function meshFaces(vertices,faces,colors) {
  return faces.map(([a,b,c,material])=>({vertices:[vertices[a],vertices[b],vertices[c]],material:colors[material]}));
}

function bodyFaces(clip,time,highlight = false) {
  const [left,right,mix]=frameSample(clip,time);
  const vertices=Array.from({length:topology.vertices},(_,index)=>[0,1,2].map(axis=>{
    const start=clip.coordinates[left*clip.stride+index*3+axis];
    const end=clip.coordinates[right*clip.stride+index*3+axis];
    return (start+(end-start)*mix)/1000;
  }));
  const faces = meshFaces(vertices,topology.faces,materials);
  if (highlight && clip.regions) faces.forEach((face,index)=>{
    if (clip.regions[index] === 1) face.material = 'blenderPrimary';
    if (clip.regions[index] === 2) face.material = 'blenderSecondary';
  });
  return faces;
}

function equipmentFaces(clip,time,filter = 'all') {
  const [left,right,mix]=frameSample(clip,time);
  return clip.equipment.flatMap(({ vertices, faces, transforms, staticFaces })=>{
    if (staticFaces) return filter === 'animated' ? [] : staticFaces;
    if (filter === 'static') return [];
    const start=transforms[left], end=transforms[right];
    const matrix=start.map((value,index)=>value+(end[index]-value)*mix);
    const transformed=vertices.map(([x,y,z])=>[0,4,8].map(i=>
      matrix[i]*x+matrix[i+1]*y+matrix[i+2]*z+matrix[i+3]));
    return meshFaces(transformed,faces,equipmentMaterials);
  });
}

function checkpointFrame(clip) {
  const low = [Infinity,Infinity,Infinity], high = [-Infinity,-Infinity,-Infinity];
  function measure(value,axis) {
    low[axis]=Math.min(value,low[axis]);
    high[axis]=Math.max(value,high[axis]);
  }
  clip.coordinates.forEach((value,index)=>measure(value/1000,index%3));
  for (let i=0;i<=8;i++) for (const face of equipmentFaces(clip,i/8)) {
    for (const vertex of face.vertices) vertex.forEach(measure);
  }
  return { target:high.map((value,axis)=>(value+low[axis])/2),
    framing:Math.min(1.21, .96/(Math.hypot(...high.map((value,axis)=>value-low[axis]))*.5+.10)) };
}

module.exports={openClip,bodyFaces,equipmentFaces,checkpointFrame};
