import { gulangyuBeaches, gulangyuParks } from './gulangyu-coastal-ground.js';
import { monolith, stairFlight } from './landmark-gulangyu.js';
import { pathTube } from './landmark-haicang.js';
import { cylinder, groundY, litSurface } from './scenery-mesh.js';
import { measuredPath, ribbon } from './measured-path.js';

const harbor=gulangyuBeaches.access.gangzaihou;
const harborRoad=gulangyuParks.paths.find(path=>path.osm===harbor.shoreWay);
const harborJoin=harborRoad.points.findIndex(([x,z])=>x===harbor.join[0]&&z===harbor.join[1]);
const harborTurn=harborRoad.points.findIndex(([x,z])=>x===harbor.points[0][0]&&z===harbor.points[0][1]);

// Reuse the mapped shore approach for the route from the shared node.
// The beach renderer starts only where the existing street paving ends.
export const beachAccess = {
  gangzaihou: { ...harbor, points:[...harborRoad.points.slice(harborJoin,harborTurn),harbor.streetBend.points[1],...harbor.points.slice(1)] },
  dadeji: { ...gulangyuBeaches.access.dadeji, first: 2, width: 2.2 },
};

function rockEnclosure(batch, geo, obstacles, plantings) {
  const { center, radius } = gulangyuBeaches.gulangshi;
  const [x,z] = center;
  const tops = [[0,0,3.8,2.4,2.85],[-2.2,1.3,1.8,1.9,1.55],[2.5,-1.7,1.9,1.4,1.42]];
  for(const [i,[dx,dz,rx,rz,rise]] of tops.entries()) {
    const p=[x+dx,z+dz];
    const base=groundY(geo,...p);
    monolith(batch,geo,p,rx,rz,.49+i*.28,base+rise,2.1+i,'#a49e8c',obstacles);
  }
  const stone='#c6c1af';
  const number=22;
  const posts=Array.from({length:number},(_,i)=>{
    const a=2*Math.PI*i/number;
    const px=x+radius*Math.cos(a),pz=z+radius*Math.sin(a);
    const y=groundY(geo,px,pz);
    cylinder(batch,px,pz,y-.12,y+1.01,.16,.12,stone,6);
    return [px,y+.77,pz];
  });
  for(let i=0;i<posts.length;i++) {
    const a=posts[i],b=posts[(i+1)%posts.length];
    pathTube(batch,[a,b],.087,stone,4);
    pathTube(batch,[[a[0],a[1]-.31,a[2]],[b[0],b[1]-.31,b[2]]],.056,stone,4);
  }
  plantings?.push([x+.15,groundY(geo,x,z)+2.64,z-.15,2.85,9,.57]);
}

function beachSteps(batch, obstacles, ground, points, width) {
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i],first=batch.indices.length;
    stairFlight(batch,a,ground(...a)+(i===1?.39:.18),b,ground(...b)+.18,
      width,.71,'#a9a092',false,ground,null);
    // The usual stair obstacle spans several metres. On this steep pitch it
    // puts a camera above the lower treads, so index the drawn treads instead.
    for(let j=first;j<batch.indices.length;j+=3) {
      const offsets=batch.indices.slice(j,j+3).map(index=>index*3);
      if(batch.normals[offsets[0]+1]<.99) continue;
      const ring=offsets.map(k=>[batch.positions[k],batch.positions[k+2]]);
      obstacles.add(ring,batch.positions[offsets[0]+1]);
    }
  }
}

function harborRamp(batch, ground) {
  const {points:[a,b,c],width}=harbor.streetBend;
  const [before,after]=[[b,a],[b,c]].map(([start,end])=>{
    const pieces=Math.ceil(Math.hypot(end[0]-start[0],end[1]-start[1])/7.5);
    return start.map((value,i)=>value+(end[i]-value)/pieces);
  });
  // Match the sea-side edge of the three neighbouring baked street sections.
  const edge=(point,from,to)=>{
    const dx=to[0]-from[0],dz=to[1]-from[1],offset=width/(2*Math.hypot(dx,dz));
    const x=point[0]+dz*offset,z=point[1]-dx*offset;
    return [x,ground(x,z)+.39,z];
  };
  const bend=[edge(before,a,b),edge(b,before,after),edge(after,b,c)];
  const path=measuredPath([b,...harbor.points.slice(1)]);
  const {ux,uz}=path.sample(0);
  const half=1.4;
  const meet=(left,right,offset)=>{
    const x=b[0]-uz*offset,z=b[1]+ux*offset;
    const proportion=((left[0]-x)*uz-(left[2]-z)*ux)/((right[2]-left[2])*ux-(right[0]-left[0])*uz);
    return left.map((value,i)=>value+(right[i]-value)*proportion);
  };
  const takeoff=path.sample(4);
  const approach=measuredPath([[takeoff.x,takeoff.z],...harbor.points.slice(1)]).sections(.85);
  const [first]=approach;
  const corner=offset=>{
    const x=first.x+offset*first.rx,z=first.z+offset*first.rz;
    return [x,ground(x,z)+.39,z];
  };
  const tone='#b9ab93',style=litSurface.graniteMall;
  batch.top([meet(bend[0],bend[1],-half),bend[1],meet(bend[1],bend[2],half),corner(half),corner(-half)],tone,style,.31);
  ribbon(batch,approach,-half,half,(x,z,s)=>ground(x,z)+.39-.35*s/approach.at(-1).s,tone,style,.31);
}

export function buildGulangyuBeaches(batch, geo, obstacles, plantings) {
  const ground=(x,z)=>groundY(geo,x,z);
  for(const rows of Object.values(gulangyuBeaches.rocks))for(const [i,[x,z,rx,rz,angle,rise]] of rows.entries()) {
    const peak=Math.max(.31,geo.rawHeightAt(x,z)+rise);
    monolith(batch,geo,[x,z],rx,rz,angle,peak,1.64+i*.79,i%2?'#a69986':'#918d7e',obstacles);
  }
  for(const positions of Object.values(gulangyuBeaches.plants))for(const [x,z,h,form] of positions) {
    plantings?.push([x,ground(x,z)-.08,z,h,form,.52]);
  }
  rockEnclosure(batch,geo,obstacles,plantings);

  harborRamp(batch,ground);

  const stairs=beachAccess.dadeji;
  const mapped=measuredPath(stairs.points.slice(0,stairs.first+1));
  // The baked vector stroke tapers just before the mapped endpoint.
  const {x,z}=mapped.sample(mapped.length-1.15);
  const points=[[x,z],...stairs.points.slice(stairs.first+1)];
  beachSteps(batch,obstacles,ground,points,stairs.width);
}
