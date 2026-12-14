import { ribbon } from './measured-path.js';

export function fitWheelPlane(car,floor,front=1.38,rear=-1.37,halfTrack=.923) {
  const ux=Math.sin(car.heading), uz=-Math.cos(car.heading);
  const height=(axle,side)=>floor(car.x+axle*ux-side*uz,car.z+axle*uz+side*ux,car.lateral);
  const fl=height(front,-halfTrack),fr=height(front,halfTrack);
  const rl=height(rear,-halfTrack),rr=height(rear,halfTrack);
  if(fl===null || fr===null || rl===null || rr===null)return false;
  car.altitude=(fl+fr+rl+rr)/4;
  car.pitch=Math.atan2((fl+fr-rl-rr)/2,front-rear);
  car.roll=Math.atan2((fl+rl-fr-rr)/2,2*halfTrack);
  return true;
}

// Retain just the triangles of this carriageway for wheel contact. Separate
// indices prevent an overlapping approach or another deck winning a sample.
export function drivableRibbon(batch,...args) {
  const pos=batch.positions.length, first=batch.indices.length;
  ribbon(batch,...args);
  const surface={};
  const indices=batch.indices.slice(first).map(i=>i-pos/3);
  registerPavement(surface,batch.positions.slice(pos),indices,()=>true);
  return (x,z)=>pavementHeightAt(surface,x,z,0);
}

// Compact index into finished drivable triangles. Retain the renderer's original
// diagonal and elevations on sloping approaches and multi-level intersections.
const surfaces=new WeakMap();
const size=32;
export function registerPavement(geo,positions,indices,accept) {
  if(!surfaces.has(geo))surfaces.set(geo,new Map());
  const bins=surfaces.get(geo),local=new Map();
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    if(!accept(a/3))continue;
    const x=positions[a],z=positions[a+2],bx=positions[b],bz=positions[b+2],cx=positions[c],cz=positions[c+2];
    for(let u=Math.floor(Math.min(x,bx,cx)/size);u<=Math.floor(Math.max(x,bx,cx)/size);u++)
      for(let v=Math.floor(Math.min(z,bz,cz)/size);v<=Math.floor(Math.max(z,bz,cz)/size);v++){
        const key=u*4096+v;
        if(!local.has(key))local.set(key,[]);
        local.get(key).push(i);
      }
  }
  for(const [key,triangles] of local){
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push({positions,indices,triangles:Uint32Array.from(triangles)});
  }
}

export function pavementHeightAt(geo,x,z,estimate) {
  const groups=surfaces.get(geo)?.get(Math.floor(x/size)*4096+Math.floor(z/size));
  if(!groups)return null;
  let best=null;
  for(const {positions:p,indices,triangles} of groups)for(const i of triangles){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const dx=p[b]-p[a],dz=p[b+2]-p[a+2],ex=p[c]-p[a],ez=p[c+2]-p[a+2];
    const det=dx*ez-dz*ex;
    if(Math.abs(det)<1e-7)continue;
    const qx=x-p[a],qz=z-p[a+2],u=(qx*ez-qz*ex)/det,v=(dx*qz-dz*qx)/det;
    if(u<-.00001||v<-.00001||u+v>1.00001)continue;
    const y=p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]);
    if(best===null||Math.abs(y-estimate)<Math.abs(best-estimate))best=y;
  }
  return best;
}
