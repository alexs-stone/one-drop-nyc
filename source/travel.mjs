// One continuous, reversible camera path. Only physical stops become agent views.
export const stops = ['stack','slice','life','street','block','district'];
const lastStop = stops.length - 1;
const timeConstant = 0.08;
const snapDistance = 0.001;

function clamp(value, fallback = 0) {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(lastStop, value));
}

export function travel(value, scale) {
  if (!Number.isFinite(scale) || scale <= 0) return clamp(value);
  const position = clamp(value);
  return clamp(position - Math.log2(scale));
}

export function approach(position, target, dt) {
  const current = clamp(position);
  const destination = clamp(target, current);
  const error = destination - current;
  if (Math.abs(error) < snapDistance) return destination;
  if (!Number.isFinite(dt) || dt <= 0) return current;

  const weight = -Math.expm1(-dt / timeConstant);
  if (Math.abs(error * (1 - weight)) < snapDistance) return destination;
  const next = current + error * weight;
  return Math.min(Math.max(next, Math.min(current, destination)), Math.max(current, destination));
}

export function interval(value) {
  const position = clamp(value);
  const from = Math.min(Math.floor(position), lastStop - 1);
  return { from, to: from + 1, t: position - from };
}

export function anchor(mode) {
  return stops.includes(mode)?stops.indexOf(mode):stops.indexOf('life');
}

export function band(z) {
  return stops[z<.63 ? 0 : z<1.54 ? 1 : z<2.78 ? 2 : z<3.56 ? 3 : z<4.58 ? 4 : 5];
}
export function sceneMode(z) {
  const b=band(z);
  return b==='block'?'district':b;
}
export function ramp(a,b,z) {
  const t=Math.max(0,Math.min(1,(z-a)/(b-a)));
  return t*t*(3-2*t);
}
export function reveal(z) {
  return {
    street:ramp(2.34,2.74,z),
    section:1-ramp(1.12,1.96,z),
    layers:1-ramp(.32,.93,z)
  };
}

// Discard pending momentum as soon as the visitor reverses direction.
export function retarget(position,goal,scale){
  if(!Number.isFinite(scale)||scale<=0||scale===1)return goal;
  return travel((goal-position)*(scale-1)>0?position:goal,scale);
}

// Keep drag offsets in screen pixels through every change of coordinate frame.
export function offset(pose,panX,panY,px){
  const x=panX/px,y=panY/(px*Math.sin(pose.p)),c=Math.cos(pose.a),s=Math.sin(pose.a);
  pose.x-=x*c+y*s;
  pose.y+=y*c-x*s;
}
