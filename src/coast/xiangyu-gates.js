import {prism,signedArea} from '../scenery-mesh.js';
import {localFrame,rect,paveFootprint,up} from '../landmark-forms.js';

// The white rectangles west of the shipping centre span the access lanes.
// Model open frames and an underside so a camera below can see the soffit.
function deck(batch,ring,bottom,top,tint='#dedbcf'){
  prism(batch,ring,bottom,top,'#b3b6b5',tint);
  batch.face((signedArea(ring)<0?ring.toReversed():ring).map(p=>up(p,bottom)),'#989893');
}

function support(batch,geo,axis,u,v,top){
  const ring=rect(axis,u,v,1.12,1.12);
  const ground=geo.roadTerrainAt(...axis(u,v));
  prism(batch,ring,ground-.65,top,'#aeb1ac',null);
  prism(batch,rect(axis,u,v,1.46,1.46),ground-.22,ground+1.14,'#e5af42','#caa04b');
  prism(batch,rect(axis,u,v,1.5,1.5),ground+.77,ground+.98,'#34393c',null);
}

function roadPaint(batch,geo,axis,u,v,w,d,color='#e3dfce'){
  // Sample the length of each stripe. A straight chord over the 110 m
  // parking row otherwise lifts its middle above the turning court.
  const n=Math.ceil(Math.max(w,d)/2.8);
  for(let i=0;i<n;i++){
    const t=(i+.5)/n-.5;
    const patch=w>d?rect(axis,u+w*t,v,w/n,d):rect(axis,u,v+d*t,w,d/n);
    batch.top(patch.map(p=>up(p,geo.roadTerrainAt(...p)+.39)),color);
  }
}

export function buildXiangyuGates(batch,geo,site,obstacles){
  const roof=site.inspectionRoof;
  const gate=localFrame([-4028.375,-3783.625],.194);
  const y=Math.max(...roof.map(p=>geo.roadTerrainAt(...p)))+8.7;
  deck(batch,roof,y,y+.86,'#e7e0ce');
  obstacles.add(roof,y+1.05);
  for(const u of [-9.5,0,9.5])
    prism(batch,rect(gate,u,0,.31,90),y+.85,y+1.05,'#bfbfb5','#cdcabd');
  // The two mapped directions pass near v = -9.5 and +5.7 metres.
  for(const v of [-42,-28,-16,-2,13,27,42]){
    for(const u of [-8,8])support(batch,geo,gate,u,v,y-.69);
    deck(batch,rect(gate,0,v,21.8,1.14),y-.7,y,'#adafa9');
    const base=geo.roadTerrainAt(...gate(0,v));
    prism(batch,rect(gate,0,v,5.3,1.7),base-.52,base+2.79,'#bbae90','#d2d0c3');
    prism(batch,rect(gate,0,v,5.42,1.78),base+1.53,base+2.5,'#465862',null);
  }

  // Use the actual through streets over the turning court. The perimeter
  // stops before the adjacent warehouse and the west-side service lane.
  const court=[[-78,-33],[-70,-41],[18,-41],[23,-18],[80,-18],[80,-12],
    [154,-12],[154,37],[96,41],[17,45],[-67,42],[-78,33]];
  const first=batch.normals.length;
  paveFootprint(batch,court.map(p=>gate(...p)),(x,z)=>geo.roadTerrainAt(x,z)+.24,'#747779',4,0);
  // The slab follows the surveyed slope. Use one normal for its finish
  // to avoid streaks from the thin triangles beside the traffic islands.
  for(let i=first;i<batch.normals.length;i+=3){
    batch.normals[i]=0;
    batch.normals[i+1]=1;
    batch.normals[i+2]=0;
  }
  for(const [start,count,v] of [[-68,14,28],[-66,11,-26],[23,38,26]]){
    for(const dv of [-9,0,9]){
      roadPaint(batch,geo,gate,start+count*1.45,v+dv,2.9*count,.15);
    }
    for(let j=0;j<=count;j++)roadPaint(batch,geo,gate,start+j*2.9,v,.15,18);
  }
  for(const v of [-16,-2,13]){
    for(const sign of [-1,1])for(let j=0;j<6;j++){
      const u=(15+1.8*j)*sign;
      batch.top([[u,v],[u+sign*.47,v],[u+sign*3,v+2.4],[u+sign*2.53,v+2.4]]
        .map(([a,b])=>{const p=gate(a,b);return up(p,geo.roadTerrainAt(...p)+.39);}),'#dec882');
    }
  }

  // The north entrance has an open centre and piers outside the road.
  const portal=site.buildings.find(b=>b.kind==='portal');
  const north=localFrame([-3946.85,-3885.675],.2374);
  const lintel=Math.max(...portal.ring.map(p=>geo.roadTerrainAt(...p)))+portal.height;
  for(const sign of [-1,1]){
    for(const v of [-10,10])support(batch,geo,north,sign*14.7,v,lintel);
    deck(batch,rect(north,sign*14.7,0,3.4,26.6),lintel,lintel+1.15);
    deck(batch,rect(north,0,sign*11.6,26,3.4),lintel,lintel+1.15);
    for(const x of [4,8])for(let v=18;v<77;v+=7)
      roadPaint(batch,geo,north,sign*x,v,.22,3.5);
    roadPaint(batch,geo,north,sign*.54,46,.21,66,'#ebc470');
  }
  for(let x=-11.5;x<=11.5;x+=1.3)roadPaint(batch,geo,north,x,82,.62,5.8);
  obstacles.add(portal.ring,lintel+1.15);
}
