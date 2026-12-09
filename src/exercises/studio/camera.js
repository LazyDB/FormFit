const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const orbit = (camera, dx, dy) => ({
  ...camera, yaw: ((camera.yaw + dx*.65)%360+360)%360,
  elevation: clamp(camera.elevation - dy*.46, -12, 66),
});
function pivot(touches) {
  const [a,b] = touches;
  if (!a) return null;
  return b ? { count:2, x:(a.pageX+b.pageX)/2, y:(a.pageY+b.pageY)/2, gap:Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY) } :
    { count:1, x:a.pageX, y:a.pageY, gap:0 };
}
function adjust(camera, from, to) {
  if (!from || !to || from.count !== to.count) return camera;
  const dx=to.x-from.x, dy=to.y-from.y;
  if (to.count === 1) return orbit(camera,dx,dy);
  return { ...camera, zoom:clamp(camera.zoom * (from.gap > 4 ? to.gap/from.gap : 1),.68,2.25),
    x:clamp(camera.x+dx*.75,-90,90), y:clamp(camera.y+dy*.75,-76,76) };
}
function doubleTap(a,b) {
  return !!a && b.time-a.time <= 300 && Math.hypot(b.x-a.x,b.y-a.y)<=28;
}
function blend(from,to,t) {
  const yawDelta = ((to.yaw-from.yaw+540)%360)-180;
  return { yaw: ((from.yaw+yawDelta*t)%360+360)%360,
    elevation:from.elevation+(to.elevation-from.elevation)*t,
    zoom:from.zoom+(to.zoom-from.zoom)*t, x:from.x+(to.x-from.x)*t, y:from.y+(to.y-from.y)*t };
}
module.exports = { clamp, orbit, pivot, adjust, doubleTap, blend };
