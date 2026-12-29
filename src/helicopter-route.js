import {Curve, Vector3} from 'three';

// Fictional sightseeing circuit. East along the seaward side of Yanwu,
// past Baicheng to Zengcuo'an, back offshore, clockwise around Gulangyu.
// Control points are [east, south, height] in the game's metre grid.
const knots = [
  [-4940,5010,158], [-4420,5210,148], [-3930,5200,133], [-3470,5210,164],
  [-3040,5200,193], [-2630,5350,194], [-2230,5590,179], [-1620,5590,148],
  [-1080,5710,138], [-560,6030,145], [-390,6390,144], [-710,6830,128],
  [-1330,6820,109], [-2200,6440,92], [-3120,6050,84], [-4060,5890,88],
  [-5010,5530,94], [-5720,5060,96], [-6440,4920,83], [-7240,4460,105],
  [-7720,3770,137], [-7790,3090,122], [-7410,2430,116], [-6790,2070,116],
  [-6200,2100,132], [-5870,2650,145], [-5490,3280,140], [-5190,3770,126],
  [-5240,4430,141],
];

// Periodic cubic B-spline, including continuous curvature across the seam.
// Arc length, not control point spacing, sets the airspeed.
class Circuit extends Curve {
  getPoint(t, out = new Vector3()) {
    const n=knots.length, u=t*n, i=Math.floor(u), a=u-i, b=1-a;
    const p=knots[(i+n-1)%n], q=knots[i%n], r=knots[(i+1)%n], s=knots[(i+2)%n];
    const f=b*b*b, g=4-6*a*a+3*a*a*a, h=4-6*b*b+3*b*b*b, k=a*a*a;
    const coord=j=>(f*p[j]+g*q[j]+h*r[j]+k*s[j])/6;
    return out.set(coord(0),coord(2),coord(1));
  }
}

const path = new Circuit();
path.arcLengthDivisions = 4096;
export const helicopterLength = path.getLength();
const cruise = 29;
export const helicopterPeriod = helicopterLength / cruise;
const wrap = u => u - Math.floor(u);
const line = Array.from({length:241},(_,i)=>{
  const p=path.getPointAt(i/240);
  return [p.x,p.z];
});
export const helicopterId = 'helicopter';
const places = [
  [-4180,4710,'演武大桥'], [-2820,5020,'厦大白城'], [-1670,5510,'珍珠湾'],
  [-660,5760,'曾厝垵'], [-6340,4250,'鼓浪屿'], [-7239,3427,'内厝澳'],
  [-6900,2550,'鼓浪屿北侧'], [-5770,2490,'鹭江道'],
  [-5160,3870,'鹭江'], [-4760,4650,'沙坡尾'],
];
function nearest(x,z) {
  let d=Infinity, name;
  for(const [east,south,label] of places){
    const gap=(x-east)**2+(z-south)**2;
    if(gap<d){ d=gap; name=label; }
  }
  return d>1060**2 ? '厦门南部近海' : name;
}

// Move the chase camera across the nose when turning offshore and behind
// the tail north of Gulangyu. Keep the shore in frame on both long legs.
function shoreView(u) {
  const side = 1.32;
  const ease = (a,b) => {
    const t = Math.min(1, Math.max(0, (u-a)/(b-a)));
    return t*t*(3-2*t);
  };
  return -side - 2*(Math.PI-side)*ease(.193,.326) - 2*side*ease(.79,.90);
}

const prev=new Vector3(), here=new Vector3(), next=new Vector3();
export function sampleHelicopter(seconds, out={}) {
  const u=wrap(seconds/helicopterPeriod), step=14/helicopterLength;
  path.getPointAt(wrap(u-step),prev);
  path.getPointAt(u,here);
  path.getPointAt(wrap(u+step),next);
  const dx=next.x-prev.x, dz=next.z-prev.z;
  const heading=Math.atan2(dx,-dz);
  const entry=Math.atan2(here.x-prev.x,prev.z-here.z);
  const exit=Math.atan2(next.x-here.x,here.z-next.z);
  const turn=Math.atan2(Math.sin(exit-entry),Math.cos(exit-entry));
  const slope=Math.atan2(next.y-prev.y,Math.hypot(dx,dz));
  out.x=here.x;
  out.z=here.z;
  out.altitude=here.y;
  out.heading=heading;
  out.speed=cruise*Math.cos(slope);
  out.verticalSpeed=cruise*Math.sin(slope);
  out.pitch=-.055+.6*slope;
  out.bank=Math.atan(out.speed*cruise*turn/(9.81*14));
  out.place=nearest(here.x,here.z);
  out.chaseYaw=shoreView(u);
  return out;
}

export function helicopterTarget() {
  return sampleHelicopter(0, {
    id:helicopterId, rotorcraft:true, label:'鹭岛 01 · 观光直升机', route:'鼓浪屿 · 演武大桥 · 白城',
    active:true, followable:true, grounded:false, phase:'cruise', status:'低空巡游', track:line,
  });
}
