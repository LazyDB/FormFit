const { deflateSync, crc32 } = require('node:zlib');

const size = 96;
function encode(pixels, width = size, height = size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const rows = Buffer.alloc(height*(width*3+1));
  for (let row = 0; row < height; row++) pixels.copy(rows, row*(width*3+1)+1, row*width*3, (row+1)*width*3);
  function chunk(name, data) {
    const block = Buffer.alloc(data.length+12);
    block.writeUInt32BE(data.length,0);
    block.write(name,4);
    data.copy(block,8);
    block.writeUInt32BE(crc32(block.subarray(4,-4)),block.length-4);
    return block;
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
function canvas(width = size, height = size) {
  const pixels = Buffer.alloc(width*height*3);
  for (let index = 0; index < pixels.length; index += 3) {
    pixels[index] = 24;
    pixels[index+1] = 32;
    pixels[index+2] = 35;
  }
  function pixel(x,y,color) {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const offset = (y*width+x)*3;
    pixels[offset] = color[0];
    pixels[offset+1] = color[1];
    pixels[offset+2] = color[2];
  }
  function polygon(points,color) {
    for (let y = Math.max(0, Math.ceil(Math.min(...points.map(p=>p[1])))); y < Math.min(height, Math.ceil(Math.max(...points.map(p=>p[1])))); y++) {
      const crossings = [];
      for (let index = 0; index < points.length; index++) {
        const [a,b] = [points[index],points[(index+1)%points.length]];
        if ((a[1]>y) !== (b[1]>y)) crossings.push(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]));
      }
      crossings.sort((a,b)=>a-b);
      for (let side = 0; side+1 < crossings.length; side+=2) {
        for (let x = Math.ceil(crossings[side]); x <= crossings[side+1]; x++) pixel(x,y,color);
      }
    }
  }
  function line(a,b,radius,color) {
    const steps = Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])));
    for (let index=0;index<=steps;index++) {
      const x=Math.round(a[0]+(b[0]-a[0])*index/steps), y=Math.round(a[1]+(b[1]-a[1])*index/steps);
      for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++)
        if(dx*dx+dy*dy<=radius*radius)pixel(x+dx,y+dy,color);
    }
  }
  return { polygon, line, pixels, toPNG: () => encode(pixels,width,height) };
}
const parse = points => points.split(' ').map(point=>point.split(',').map(Number));
function modelPreview(faces) {
  const image = canvas();
  for (const { points, fill } of faces) {
    const color = fill.match(/\d+/g).map(Number);
    image.polygon(parse(points).map(([x,y])=>[48+(x-160)*.354,48+(y-128)*.354]),color);
  }
  return image.toPNG();
}
function illustrationPreview(illustration) {
  const image = canvas(), pose=illustration.poses[1];
  const adjust=([x,y])=>[48+(x-125)*.36,48+(y-83)*.47];
  const aqua=[134,215,229], volt=[198,246,92];
  for(const [value,color,radius] of [[illustration.surface,[118,135,142],1],
    ...(illustration.equipment || []).map(points=>[points,[118,135,142],1]),
    ...(pose.equipment || []).map(points=>[points,[216,151,96],2]),[pose.body,volt,2],[pose.arms,aqua,2],[pose.legs,aqua,2]]){
    const points=parse(value).map(adjust);
    points.slice(1).forEach((point,index)=>image.line(points[index],point,radius,color));
  }
  const head=adjust(pose.head);
  image.line(head,head,4,volt);
  return image.toPNG();
}
function contactSheet(frames) {
  const image=canvas(640,768);
  frames.forEach((faces,index)=>{
    const xShift=(index%2)*320,yShift=Math.floor(index/2)*256;
    for(const {points,fill} of faces) {
      const vertices=parse(points).map(([x,y])=>[xShift+32+x*.8,yShift+26+y*.8]);
      image.polygon(vertices,fill.match(/\d+/g).map(Number));
    }
  });
  return image.toPNG();
}
module.exports = { modelPreview, illustrationPreview, contactSheet };
