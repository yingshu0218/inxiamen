import { BoxGeometry, Color, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { litSurface, MeshBatch, prism, ringRect, inRing, signedArea } from './scenery-mesh.js';
import { paveFootprint } from './landmark-forms.js';
import { tradeSites } from './free-trade-layout.js';

function surfaceStrip(batch, geo, a, b, width) {
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  if (length<.2) return;
  const point=(t,offset) => {
    const x=a[0]+dx*t-dz/length*offset, z=a[1]+dz*t+dx/length*offset;
    return [x,geo.roadTerrainAt(x,z)+.31,z];
  };
  const steps=Math.ceil(length/12);
  for (let i=0;i<steps;i++) {
    const start=i/steps, end=(i+1)/steps;
    batch.top([point(start,-width/2),point(start,width/2),point(end,width/2),point(end,-width/2)],'#787b78',litSurface.streetAsphalt);
  }
}

function buildRoof(batch, obstacles, details, b, y) {
  const {ring,kind,roof}=b;
  // The shipping centre has two long wings and a lower crosspiece.
  if (kind==='shipping') {
    for (const [indices,height] of [[[0,1,10,11],21],[[4,5,6,7],30]]) {
      const wing=indices.map(i=>ring[i]);
      prism(batch,wing,y,y+height,'#939ea3','#d7d2bf',litSurface.office);
      obstacles.add(wing,y+height);
      buildRoof(batch,obstacles,details,{ring:wing,kind:'office',roof:'#d7d2bf'},y+height);
    }
    return;
  }
  if (kind==='service') return;
  const edges=ring.map((a,i)=>{
    const b=ring[(i+1)%ring.length];
    return {a,b,length:Math.hypot(a[0]-b[0],a[1]-b[1])};
  });
  const {a,b:end,length}=edges.reduce((best,e)=>e.length>best.length?e:best);
  const angle=Math.atan2(end[1]-a[1],end[0]-a[0]);
  const c=Math.cos(angle),s=Math.sin(angle);
  const centre=ring.reduce(([x,z],p)=>[x+p[0]/ring.length,z+p[1]/ring.length],[0,0]);
  // Fit roof lights/plant to the actual footprint, including the L-shaped hall.
  for (let u=-length*.36;u<=length*.37;u+=18) {
    const x=centre[0]+c*u,z=centre[1]+s*u;
    const w=kind==='office'?7:11, d=kind==='office'?4:2.6;
    if (ringRect(x,z,w,d,angle).every(p=>inRing(...p,ring))) {
      const h=kind==='office'?1.7:kind==='factory'?1.1:.48;
      details.push({x,z,y:y+h/2,w,d,h,angle,color:kind==='office'?'#b6b5ad':'#97aaad'});
    }
  }
  if (kind==='shed' && length>45) {
    const outward=signedArea(ring)>0?1:-1;
    for (let along=12;along<length-8;along+=18) {
      const x=a[0]+c*along+s*outward*.15,z=a[1]+s*along-c*outward*.15;
      const floor=y-b.height;
      details.push({x,z,y:floor+2.35,w:4.5,d:.3,h:4.7,angle,color:'#677575'});
      details.push({x:x+s*outward*1.7,z:z-c*outward*1.7,y:floor+5.1,w:7,d:3.8,h:.34,angle,color:'#aebdbd'});
    }
  }
  if (kind==='office' || kind==='factory') {
    for (const {a,b,length} of edges) {
      const r=ringRect((a[0]+b[0])/2,(a[1]+b[1])/2,length,.56,Math.atan2(b[1]-a[1],b[0]-a[0]));
      prism(batch,r,y-.12,y+.82,'#b0b3ad',roof);
    }
  }
}

// Landward cargo transfer rows between the quay work lane and the warehouse frontage.
// Line ends are traced in map metres. Individual unit colours and occupancy are illustrative.
function receivingRows(geo, details, obstacles) {
  const rows=[
    [[-4442,-3545],[-4402,-3693]], [[-4430,-3542],[-4390,-3690]],
    [[-4380,-3750],[-4342,-3894]], [[-4368,-3747],[-4330,-3891]],
    [[-4305,-4020],[-4268,-4160]], [[-4292,-4017],[-4255,-4157]],
    [[-4202,-4345],[-4140,-4570]], [[-4187,-4341],[-4125,-4566]],
    [[-4142,-4310],[-4085,-4518]],
    // North yard. Keep transverse truck aisles between the three banks.
    [[-4090,-4320],[-4018,-4581]], [[-4075,-4316],[-4004,-4578]],
    [[-4036,-4282],[-3974,-4499]], [[-4254,-4280],[-4228,-4374]],
    [[-4237,-4276],[-4211,-4370]], [[-4219,-4271],[-4193,-4365]],
  ];
  const palette=['#8c6258','#9aada9','#a6694f','#637d8b','#c5bfae'];
  rows.forEach(([a,b],row)=>{
    const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz), angle=Math.atan2(dz,dx);
    for (let u=6.2,i=0;u<length-6;u+=13.6,i++) {
      if ((i+row)%9===0) continue;
      const x=a[0]+dx*u/length, z=a[1]+dz*u/length;
      const h=2.6*(1+(i+2*row)%3), y=geo.roadTerrainAt(x,z)+.13;
      details.push({x,z,y:y+h/2,w:12.2,d:4.96,h,angle,color:palette[(i*3+row)%palette.length]});
      obstacles.add(ringRect(x,z,12.2,4.96,angle),y+h);
    }
  });
}

export function buildFreeTrade(parent,geo,material,obstacles) {
  const box=new BoxGeometry(), roofMaterial=new MeshStandardMaterial({roughness:.87});
  for (const site of tradeSites) {
    const batch=new MeshBatch(), details=[];
    const name=site.id==='haicang'?'海沧港综保区北片':'象屿港贸街区';
    if (site.id==='xiangyu') receivingRows(geo,details,obstacles);
    for (const ring of site.backlot ?? []) {
      // The north panel carries surveyed cargo lanes in the terrain.
      // Clip the old solid slab where it meets the transverse service aisle.
      const slab=site.id==='xiangyu' ? ring.flatMap(([x,z],i)=>{
        const [tx,tz]=ring[(i+1)%ring.length], edge=-4260;
        const keep=z>=edge ? [[x,z]] : [];
        if((z>=edge)!==(tz>=edge))keep.push([x+(tx-x)*(edge-z)/(tz-z),edge]);
        return keep;
      }) : ring;
      if(slab.length>2)paveFootprint(batch,slab,(x,z)=>geo.roadTerrainAt(x,z)+.09,'#a9a69a',4);
    }
    for (const ring of site.lots) {
      paveFootprint(batch,ring,(x,z)=>geo.roadTerrainAt(x,z)+.16,'#b4b4a8',3);
    }
    for (const {points,width} of site.roads) {
      for (let i=1;i<points.length;i++) surfaceStrip(batch,geo,points[i-1],points[i],width);
    }
    for (const b of site.buildings) {
      const levels=b.ring.map(p=>geo.roadTerrainAt(...p));
      const base=Math.max(...levels)+.18, y=base+b.height;
      const office=b.kind==='office'||b.kind==='shipping';
      const wall=office?'#94a6ad':b.kind==='factory'?'#d1caba':'#c4c9c7';
      const style=office?litSurface.office:b.kind==='factory'?1:3;
      prism(batch,b.ring,Math.min(...levels)-.7,y,wall,b.roof,style,0,0,b.kind==='shed'?21:22);
      obstacles.add(b.ring,y);
      buildRoof(batch,obstacles,details,b,y);
    }
    const mesh=batch.finish(parent,material,name);
    mesh.castShadow=mesh.receiveShadow=true;
    const fixtures=new InstancedMesh(box,roofMaterial,details.length);
    const transform=new Object3D();
    details.forEach(({x,y,z,w,h,d,angle,color},i)=>{
      transform.position.set(x,y,z);
      transform.rotation.y=-angle;
      transform.scale.set(w,h,d);
      transform.updateMatrix();
      fixtures.setMatrixAt(i,transform.matrix);
      fixtures.setColorAt(i,new Color(color));
    });
    fixtures.name=name+'重复构件';
    fixtures.computeBoundingSphere();
    parent.add(fixtures);
  }
}
