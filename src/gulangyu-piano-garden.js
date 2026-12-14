import plan from './gulangyu-piano-garden.json' with {type:'json'};
import { ObstacleIndex } from './scenery-mesh.js';

export const pianoGardenCrowns=plan.crowns;
const finishes={galleryStep:'#b1a490',gallery:'#c5baa5',shoreStep:'#b5a68e',
  branchStep:'#b7aa94',forecourt:'#c4b8a4',path:'#b8ae98',soil:'#697455'};

const galleryFloors=new WeakMap();
function registerGalleryFloor(geo,floor){
  if(!galleryFloors.has(geo)){
    const previous=geo.resolveFreeCameraStep;
    geo.resolveFreeCameraStep=(from,to)=>moveOnGallery(geo,from,to)??previous?.(from,to);
  }
  galleryFloors.set(geo,floor);
}

function moveOnGallery(geo,from,to){
  if(from.y!==to.y || from.z<4268 || from.z>4292 || from.x < -6105 || from.x > -6097)return;
  // The axis runs 0.28 m east over 12.12 m south. Sideways flight uses
  // ordinary controls, including when it crosses a tread at eye level.
  const dx=to.x-from.x,dz=to.z-from.z;
  const along=.28*dx+12.12*dz,across=12.12*dx-.28*dz;
  if(Math.abs(along)<=2*Math.abs(across))return;
  const floor=galleryFloors.get(geo),next=floor.heightAt(to.x,to.z);
  if(!next)return;
  let base=floor.heightAt(from.x,from.z);
  if(!base){
    // Entry from the lower path must pass through the foot of the stairs.
    const station=.28*(from.x+6103.62)+12.12*(from.z-4273.02);
    if(station>=0 || along<=-station)return;
    const t=-station/along, entryX=from.x+dx*t,entryZ=from.z+dz*t;
    if(!floor.heightAt(entryX+.00023,entryZ+.01))return;
    base=geo.heightAt(from.x,from.z)+.39;
  }
  const clearance=from.y-base;
  if(clearance<0 || clearance>2.2)return;
  return {x:to.x,y:Math.max(next,geo.heightAt(to.x,to.z))+Math.max(.45,clearance),z:to.z};
}

// The west landing of Hall II shares its elevation with the existing building
// foundation. The narrow outer stair reaches it from the lower garden path.
export function buildPianoGarden(batch,geo,obstacles) {
  const floor=(x,z)=>geo.heightAt(x,z);
  const galleryFloor=new ObstacleIndex();
  const gallery=Math.max(floor(-6087,4278)+.5,
    ...[-6102.9,-6071.1].flatMap(x=>[4269.6,4286.4].map(z=>floor(x,z)-.55)));
  const street=floor(-6103.62,4273.02)+.48;
  const stairTop=t=>street+(gallery-street)*t;
  for(const [kind,params,indices] of plan.surfaces){
    const steps=kind.endsWith('Step');
    const [t,end]=params;
    let level=kind==='gallery'?gallery:kind==='galleryStep'?stairTop(t):
      steps?floor(...end)+.4:undefined;
    if(kind==='shoreStep'){
      // On the inside of the switchback the bank rises across the tread.
      // Allow for the island mesh interpolating between terrain samples.
      for(const i of indices)level=Math.max(level,floor(...plan.vertices[i])+.07);
    }
    const vertices=new Map(),edges=new Map();
    const at=i=>{
      if(!vertices.has(i)){
        const [x,z]=plan.vertices[i];
        vertices.set(i,[x,level??floor(x,z)+(kind==='soil'?.085:.39),z]);
      }
      return vertices.get(i);
    };
    for(let i=0;i<indices.length;i+=3){
      const ids=indices.slice(i,i+3),triangle=ids.map(at);
      batch.top(triangle,finishes[kind],kind==='soil'?2:13);
      if(!steps && kind!=='gallery')continue;
      const footprint=triangle.map(([x,,z])=>[x,z]);
      obstacles.add(footprint,level);
      if(kind==='galleryStep'||kind==='gallery')galleryFloor.add(footprint,level);
      for(let j=0;j<3;j++){
        const a=ids[j],b=ids[(j+1)%3],key=Math.min(a,b)+','+Math.max(a,b);
        if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
      }
    }
    for(const [a,b] of edges.values()){
      const p=at(a),q=at(b);
      const base=v=>[v[0],Math.min(v[1]-.23,floor(v[0],v[2])-.11),v[2]];
      batch.face([p,q,base(q),base(p)],'#9e937e',13);
    }
  }

  registerGalleryFloor(geo,galleryFloor);

  function retainingWall(points,topAt,width,inside=false){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i],len=Math.hypot(u-x,v-z);
      const nx=(z-v)*width/(2*len),nz=(u-x)*width/(2*len),n=Math.ceil(len/1.5);
      const section=t=>{
        const a=x+t*(u-x),b=z+t*(v-z),y=topAt(a,b);
        return inside ? [[a,y,b],[a-2*nx,y,b-2*nz]] : [[a+nx,y,b+nz],[a-nx,y,b-nz]];
      };
      for(let j=0;j<n;j++){
        const [l,r]=section(j/n),[ll,rr]=section((j+1)/n),top=[l,r,rr,ll];
        batch.top(top,'#b5ac98',13);
        for(const [a,b] of [[l,ll],[rr,r]])
          batch.face([a,b,[b[0],floor(b[0],b[2])-.2,b[2]],[a[0],floor(a[0],a[2])-.2,a[2]]],'#a59985',13);
        obstacles.add(top.map(([x,,z])=>[x,z]),Math.max(l[1],ll[1]));
      }
    }
  }
  retainingWall(plan.terraceWall,(_x,z)=>stairTop(Math.min(1,Math.max(0,(z-4273.02)/12.12)))+.15,.20,true);
  retainingWall(plan.boundaryWall,(x,z)=>floor(x,z)+1.02,.37);

  for(const [index,ring] of plan.rocks.entries()){
    const x=ring.reduce((s,p)=>s+p[0],0)/ring.length,z=ring.reduce((s,p)=>s+p[1],0)/ring.length;
    const peak=Math.max(index===1?.79:1.55,geo.rawHeightAt(x,z)+(index===1?.8:1.5));
    const toe=ring.map(([a,b])=>[a,Math.min(.10,geo.rawHeightAt(a,b)-.12),b]);
    const shell=(scale,y)=>ring.map(([a,b])=>[x+scale*(a-x),y(a,b),z+scale*(b-z)]);
    const damp=shell(.92,()=>.38),crown=shell(.68,(a,b)=>Math.max(.49,Math.min(peak-.08,geo.rawHeightAt(a,b)+.72)));
    for(let j=0;j<ring.length;j++){
      const k=(j+1)%ring.length;
      batch.top([toe[j],toe[k],damp[k],damp[j]],'#827969',13);
      batch.top([damp[j],damp[k],crown[k],crown[j]],'#b5a58b',13);
      batch.top([crown[j],crown[k],[x,peak,z]],'#c4b399',13);
    }
    obstacles.add(ring,peak);
  }
}
