// Verify the shipped ground mesh, the active landmark tiers, and the
// small but easy-to-lose connections at both ends of the harbour.
import assert from 'node:assert/strict';
import { openWorld } from './streaming-headless-world.mjs';
import { shapoweiPlots, yardXY } from '../src/shapowei-houses.js';
import { buildShapoweiArtWest } from '../src/shapowei-art-west.js';
import { buildShapoweiBank } from '../src/shapowei-bank.js';
import { MeshBatch, ObstacleIndex, LampBatch, inRing, signedArea } from '../src/scenery-mesh.js';
import { xiagangPavingLevel } from '../src/xiagang-layout.js';
import plan from '../src/shapowei-plan.json' with {type:'json'};
import ground from '../src/shapowei-ground.json' with {type:'json'};
import { islandScenicViews } from '../src/island-scenic-views.js';
import port from '../src/xiagang-plan.json' with {type:'json'};

const world=await openWorld('.',false,{packed:true});
try {
  const {geo}=world, plots=shapoweiPlots();
  const solids=[],lights=new LampBatch(),signs=[],trees=[],index=new ObstacleIndex();
  const obstacles={add(ring,top) {
    assert(Number.isFinite(top) && Math.abs(signedArea(ring))>.02);
    solids.push({ring,top});
    index.add(ring,top);
  }};
  const count=()=>[solids.length,lights.strength.length,signs.length,trees.length];
  const faces=[0,0,0];
  function inspect(mesh) {
    assert(mesh.positions.length>0 && mesh.indices.length%3===0);
    for(const attr of [mesh.positions,mesh.normals,mesh.uvs,mesh.surfaces]) assert(attr.every(Number.isFinite));
    const n=mesh.positions.length/3;
    assert.equal(n*2,mesh.surfaces.length);
    assert.equal(n*2,mesh.uvs.length);
    assert(mesh.indices.every(i=>i>=0 && i<n));
  }
  const base=new MeshBatch();
  base.landmarkRegister=(name,draw)=>{
    for(const tier of [0,1,2]) {
      const batch=new MeshBatch();
      batch.landmarkTier=tier;
      const before=count();
      draw(batch,tier===0);
      inspect(batch);
      faces[tier]+=batch.indices.length/3;
      if(tier) assert.deepEqual(count(),before,'Duplicate registration at '+name);
    }
  };
  buildShapoweiArtWest(base,geo,lights,obstacles,signs,trees);
  inspect(base);
  assert.equal(plots.length,97);
  assert.equal(plots.filter(p=>p.key==='quay').length,35);
  for(const {key,i,frame,ring} of plots) {
    const wall=solids.filter(s=>s.ring.length===4 && s.ring.every(([x,z],j)=>
      Math.hypot(x-ring[j][0],z-ring[j][1])<.001));
    assert.equal(wall.length,1,key+i);
    assert.equal(index.heightAt(...frame(0,0)),wall[0].top);
    for(const p of ring) {
      assert(!inRing(...p,port.basin) && geo.coastDistance(...p)>0,key+i);
      assert(geo.heightAt(...p)>2,key+i);
    }
  }
  for(const [x,,z] of trees) {
    assert(!inRing(x,z,port.basin));
    assert.equal(index.heightAt(x,z),0,'Tree through building');
  }
  assert.equal(trees.length,ground.trees.length);
  assert.equal(signs.filter(s=>s.label==='艺术西区').length,1);
  for(let u=-3;u<=3;u+=.25) {
    assert.equal(index.heightAt(-4273.5+u*Math.cos(.72),4426.2-u*Math.sin(.72)),0);
  }
  const boats=solids.filter(v=>v.top<2);
  const localViews=islandScenicViews.filter(v=>v.id.startsWith('shapowei'));
  assert.equal(localViews.length,4);
  for(const view of localViews) for(const {x,y,z} of [view.view,view.portraitView])
    assert(y>Math.max(index.heightAt(x,z),geo.heightAt(x,z))+2,view.id);
  assert.equal(boats.length,11);
  assert(boats.every(b=>b.ring.every(p=>inRing(...p,port.basin))));
  assert.equal(solids.length,plots.length+boats.length+2);
  assert(faces[0]<faces[1] && faces[1]<faces[2]);
  buildShapoweiBank(base,geo,lights,obstacles);
  // A correct paving export retains cutouts inside the alley mouth.
  const area=rings=>rings.reduce((a,r,i)=>a+Math.abs(signedArea(r))*(i?-1:1),0);
  assert.equal(plan.aprons.length,27);
  assert.equal(plan.aprons.flat().length,30);
  const expected=[...Object.values(ground.paving).flat(),...plan.aprons];
  // The first layers are cut along every axis and diagonal of the DEM.
  // Their projected area must survive triangulation without flipped faces.
  const {positions:p,indices:ix}=base;
  const visible=[];
  let total=0;
  for(let j=0;j<ix.length;j+=3) {
    const xyz=ix.slice(j,j+3).map(i=>p.slice(i*3,i*3+3));
    const [[x,,z],[u,,v],[r,,t]]=xyz;
    const a=((v-z)*(r-x)-(u-x)*(t-z))/2;
    assert(a>0);
    const h=xyz[0][1]-geo.roadTerrainAt(x,z);
    if(Math.abs(h-.12)>.001 && Math.abs(h-.245)>.001) continue;
    const cx=(x+u+r)/3,cz=(z+v+t)/3,cy=xyz.reduce((s,q)=>s+q[1],0)/3;
    assert(Math.abs(cy-geo.roadTerrainAt(cx,cz)-h)<.001);
    total+=a;
    if(Math.abs(h-.245)<.001) visible.push(a);
  }
  assert(Math.abs(total-expected.reduce((sum,r)=>sum+area(r),0))<1);
  assert(Math.abs(visible.reduce((a,b)=>a+b,0)-100.12)<.35);
  for(const d of [-120,-65,-35,0]) {
    const y=geo.heightAt(...yardXY(95,d));
    assert(y>2.4 && y<2.9,'Low point at south quay');
  }
  const [x,z]=port.streets.find(([name])=>name==='大学路')[2].at(-1);
  assert(Math.abs(xiagangPavingLevel(geo,x,z)-geo.roadTerrainAt(x,z)-.39)<.005);
  console.log({plots:plots.length,trees:trees.length,boats:boats.length,areas:Math.round(total),faces,ground:ix.length/3});
} finally { await world.close(); }
