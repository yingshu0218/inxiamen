// Airport loop and twin tunnel mouths. Esri World Imagery, LG02, 2025-01-19.
// XZ follows the open-air portions of urban-streets 9046, 9970 and 9971.
// Heights, louvres and retaining walls are fitted to the model's terrain.
// The BRT turnaround and the strip between the two bores stay independent.
import {MeshBatch, box, litSurface, ringRect} from './scenery-mesh.js';
import {registerPavement} from './road-pavement.js';

// The airfield grading rectangle clips the west bend. Align each end with
// the existing cross-section, including the skew at the northern joint.
export function airportBend(geo,emit) {
  const a=[1997,-7897], b=[2007.375,-7860.625];
  const tangentA=[-4/3,12], tangentB=[75/155*15.2,15.2];
  // The fixed street was cut into pieces before marking. Continue its
  // packed station values, allowing for the shorter fitted curve.
  const from=809.85022, to=848.40363, markingScale=(to-from)/38.39690514;
  let prev, last, station=from;
  for(let i=0;i<=24;i++){
    const t=i/24, s=1-t;
    const point=a.map((v,j)=>v+(b[j]-v)*t*t*(1+2*s)+3*t*s*(s*tangentA[j]-t*tangentB[j]));
    const [dx,dz]=a.map((v,j)=>2*t*s*(b[j]-v)+s*(1-3*t)*tangentA[j]+t*(3*t-2)*tangentB[j]);
    const len=Math.hypot(dx,dz);
    const row=[-5.25,-4.65,0,4.65,5.25].map(side=>{
      const x=point[0]+dz/len*side, z=point[1]-dx/len*side;
      return [x,geo.roadTerrainAt(x,z)+.39,z];
    });
    if(prev){
      const next=station+markingScale*Math.hypot(point[0]-last[0],point[1]-last[1]);
      for(let j=0;j<4;j++){
        const quad=[prev[j],prev[j+1],row[j+1],row[j]];
        const uv=[[2-j,station],[1-j,station],[1-j,next],[2-j,next]];
        emit(quad,j===1 || j===2,uv);
      }
      station=next;
    }
    prev=row;
    last=point;
  }
}

// Station zero is the end of the packed carriageway. Increasing stations
// run towards the daylight. No road or vehicle path is inferred underground.
const portals=[
  [2024,-7909,61,185,17.95,5.2],
  [2049,-7917,46,145,14.4,0],
];

function mouth(batch,geo,lamps,obstacles,[x,z,dx,dz,h,offset]) {
  // Span the service strip beside the western bore without any wall
  // or ground-level support in either of the two adjoining roadways.
  const width=16.89+offset, mid=offset*.5;
  const angle=-Math.atan2(dx,dz), c=Math.cos(angle), s=Math.sin(angle);
  const at=(u,v)=>[x+c*u-s*v,z+s*u+c*v];
  const block=(u,v,w,d,lo,hi,tone,top=tone)=>{
    box(batch,...at(u,v),w,d,lo,hi,tone,top,0,0,angle);
  };
  const concrete='#a6a79e', cap='#c0bdb1';
  // Recess the unlit end behind the solid roof. The last lit slats leave
  // both the stripe pattern and the cavity visible from a low approach.
  block(mid,-.18,width,.5,3,h+.03,'#0b1014');
  if(offset)block(8.44+mid,7.30,offset,.4,3,h,'#192021');
  block(mid,5,width,10.9,h,h+1.04,'#575d5c','#85877f');
  batch.face([[-8.44,-.4],[8.44+offset,-.4],[8.44+offset,10.4],[-8.44,10.4]].map(([u,v])=>{
    const [a,b]=at(u,v);
    return [a,h,b];
  }),'#383f40');
  for(const sign of [-1,1]){
    const side=sign>0?offset:0;
    block(side+sign*8.83,15.9,.78,32.8,3,h+.92,'#787e78',concrete);
    block(side+sign*8.83,15.9,.86,32.84,h+.92,h+1.19,concrete,cap);
    for(let i=0;i<7;i++){
      const v=11.75+3*i;
      block(side+sign*8.50,v,.15,.32,3.2,h,'#626a68');
      if(i%2===0){
        const [a,b]=at(side+sign*7.93,v);
        lamps.add(a,h-.54,b,'#ffdfa3',.83);
      }
    }
  }
  for(let i=0;i<15;i++){
    const v=10.97+i*1.455;
    block(mid,v,width,.86-.032*i,h+.23,h+.83,'#858a86',cap);
  }
  for(let j=-1;j<=1;j++)block(mid+width*.25*j,21.05,.24,21.3,h-.07,h+.23,'#686f6d',concrete);
  block(mid,32.02,width,.56,h-.05,h+.9,concrete,cap);
  obstacles.add(ringRect(...at(mid,15.9),18.52+offset,32.84,angle),h+1.19);
  // Planted slopes on the outside of the cut. Ease into the terrain
  // before reaching the airport loop or the existing trees.
  const sign=offset ? -1 : 1;
  const row=v=>{
    const t=Math.max(0,Math.min(1,v*.16,(32-v)*.15));
    const inner=9.19, outer=inner+3.5*t+.12;
    return [inner,(inner+outer)*.5,outer].map((u,k)=>{
      const [a,b]=at(u*sign,v);
      const floor=geo.roadTerrainAt(a,b);
      return [a,floor-.13+Math.max(0,h+.47-floor)*t*[1,.63,0][k],b];
    });
  };
  let edge=row(0);
  for(let v=1;v<=32;v++){
    const next=row(v);
    for(let j=0;j<2;j++){
      const q=[edge[j],next[j],next[j+1],edge[j+1]];
      batch.top(q,j?'#5a7044':'#657a49',litSurface.airportTurf,0,q.map(([a,,b])=>[a,b]));
    }
    edge=next;
  }
}

export function buildGaoqiRoad(parent,geo,material,lamps,obstacles){
  const batch=new MeshBatch();
  airportBend(geo,(quad,asphalt,uv)=>{
    if(asphalt)batch.top(quad,'#717775',litSurface.avenue,3,uv);
    else batch.top(quad,'#aeaa99');
  });
  registerPavement(geo,batch.positions,batch.indices,i=>batch.surfaces[i*2]===litSurface.avenue);
  for(const row of portals)mouth(batch,geo,lamps,obstacles,row);
  const mesh=batch.finish(parent,material,'高崎 · 环路西弯和双幅下穿口');
  mesh.castShadow=mesh.receiveShadow=true;
}
