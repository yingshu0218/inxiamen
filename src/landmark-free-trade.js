import { BoxGeometry, Color, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { litSurface, MeshBatch, prism, ringRect, inRing, signedArea } from './scenery-mesh.js';
import { paveFootprint } from './landmark-forms.js';
import { cargoShed } from './coast/terminal-surfaces.js';
import { buildXiangyuGates } from './coast/xiangyu-gates.js';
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
  // Lay the grids out from a surveyed edge, not the centroid, which
  // can lie in the courtyard of a U-shaped or L-shaped warehouse.
  const side=signedArea(ring)>0?1:-1;
  if(kind==='office'){
    for(let u=-length*.36;u<length*.37;u+=18){
      const x=centre[0]+c*u,z=centre[1]+s*u;
      if(ringRect(x,z,8,5,angle).every(p=>inRing(...p,ring)))
        details.push({x,z,y:y+.85,w:7,d:4,h:1.7,angle,color:'#b6b5ad'});
    }
  } else {
    const panelled=b.modules==='dark';
    const rack=kind==='factory' || panelled;
    const bounds=ring.map(([x,z])=>[(x-a[0])*c+(z-a[1])*s,((z-a[1])*c-(x-a[0])*s)*side]);
    const [us,vs]=[0,1].map(i=>bounds.map(p=>p[i]));
    const pitch=rack?8.4:12;
    const w=rack?10.4:11,d=rack?6.55:2.8;
    for(let v=Math.min(...vs)+pitch*.95;v<Math.max(...vs);v+=pitch){
      for(let u=Math.min(...us)+9;u<Math.max(...us);u+=13.6){
        const x=a[0]+c*u-s*v*side,z=a[1]+s*u+c*v*side;
        if(!ringRect(x,z,w+3,d+2.6,angle).every(p=>inRing(...p,ring)) || !inRing(x,z,ring)) continue;
        if(rack){
          const color=panelled?'#495b67':'#77868a';
          for(const row of [-1,1]){
            const offset=row*1.77;
            details.push({x:x-s*offset,z:z+c*offset,y:y+.26,w,d:3.11,h:.52,angle,color});
          }
        } else {
          details.push({x,z,y:y+.32,w,d,h:.64,angle,color:'#92a7ac'});
          details.push({x,z,y:y+.78,w:10.8,d:1.82,h:.28,angle,color:'#cfdbd6'});
        }
      }
    }
  }
  if (kind==='shed' && length>45) {
    const outward=side;
    for (let along=12;along<length-8;along+=18) {
      const x=a[0]+c*along+s*outward*.15,z=a[1]+s*along-c*outward*.15;
      const floor=y-b.height;
      details.push({x,z,y:floor+2.35,w:4.5,d:.3,h:4.7,angle,color:'#535f62'});
      for(const offset of [-2.65,2.65]){
        details.push({x:x+c*offset,z:z+s*offset,y:floor+1,w:.42,d:.76,h:2,angle,color:'#daa043'});
      }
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

export function buildFreeTrade(parent,geo,material,obstacles) {
  const box=new BoxGeometry(), roofMaterial=new MeshStandardMaterial({roughness:.87});
  for (const site of tradeSites) {
    const batch=new MeshBatch(), details=[];
    const name=site.id==='haicang'?'海沧港综保区北片':'象屿港贸街区';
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
    if (site.inspectionRoof) buildXiangyuGates(batch,geo,site,obstacles);
    for (const b of site.buildings) {
      if (b.kind==='portal') continue;
      const levels=b.ring.map(p=>geo.roadTerrainAt(...p));
      const base=Math.max(...levels)+.18, y=base+b.height;
      const office=b.kind==='office'||b.kind==='shipping';
      const wall=office?'#94a6ad':b.kind==='factory'?'#d1caba':'#c4c9c7';
      const style=office?litSurface.office:b.kind==='shed'?cargoShed:b.kind==='factory'?1:3;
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
