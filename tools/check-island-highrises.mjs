// Verify the real, rounded records. A higher roof can be visible while the
// collision map still has the old low slab, particularly along a trimmed road.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {MeshBatch, inRing} from '../src/scenery-mesh.js';
import {drawIslandHighrise} from '../src/island-highrises.js';
import {islandScenicViews} from '../src/island-scenic-views.js';

const read=path=>JSON.parse(readFileSync(path));
const records=level=>JSON.parse(gunzipSync(readFileSync('public'+level.url))).records;
const root='src/ordinary-surveys/';
const plans=readdirSync(root).filter(f=>f.startsWith('xm-043-') && f.endsWith('.json')).map(f=>read(root+f));
const targets=new Map(plans.flatMap(plan=>plan.buildings.map(row=>[row.id,row])));
const retired=new Set(plans.flatMap(plan=>plan.retire.map(row=>JSON.stringify(row.rings))));
for(const b of targets.values()) retired.delete(JSON.stringify(b.rings));
assert.equal(targets.size,56);
assert.equal(retired.size,14);

function covered(x,z,ring) {
  if (inRing(x,z,ring)) return true;
  // Also accept facade vertices exactly on a wall.
  return ring.some(([a,b],i)=>{
    const [c,d]=ring[(i+1)%ring.length], u=c-a, v=d-b;
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)));
    return Math.hypot(x-a-u*t,z-b-v*t)<1e-5;
  });
}

function checkFacade(b,level) {
  const mesh=new MeshBatch();
  drawIslandHighrise(mesh,b,-.65,0,b.height,level,.37);
  for (const data of [mesh.positions,mesh.normals,mesh.surfaces,mesh.uvs]) assert(data.every(Number.isFinite));
  const unique=new Set();
  let maxY=-Infinity;
  for(let i=0;i<mesh.positions.length;i+=3) {
    const x=mesh.positions[i], z=mesh.positions[i+2];
    maxY=Math.max(maxY,mesh.positions[i+1]);
    const key=x+','+z;
    if(unique.has(key)) continue;
    unique.add(key);
    assert(covered(x,z,b.rings[0]),'outside wall '+key);
  }
  assert.equal(maxY,b.height);
  return mesh.indices.length/3;
}

const manifest=read('public/geo/city-blocks/manifest.json');
const seen=new Set();
let terraces=0, nearFaces=0, midFaces=0, recessed=0;
for(const tile of manifest.tiles) {
  const near=records(tile.near);
  for (const b of near) assert(!retired.has(JSON.stringify(b.rings)),tile.id);
  if(!near.some(b=>b.roof && b.terrace && b.height>=50)) continue;
  const mid=records(tile.mid), far=records(tile.far);
  const obstacles=records(tile.collision);
  const surfaces=new Map(obstacles.map(row=>[JSON.stringify(row.rings),row.height]));
  for (const [i,b] of near.entries()) {
    if(!b.roof || !b.terrace || b.height<50) continue;
    const id=b.id;
    if(targets.has(id)) {
      assert(!seen.has(id),id);
      seen.add(id);
      const plan=targets.get(id);
      assert.equal(b.height,plan.height);
      assert.deepEqual(b.rings,plan.rings);
      assert(!b.mappedHeight);
    }
    assert.deepEqual(b.terrace,mid[i].terrace,id);
    assert.deepEqual(b.roofCore,mid[i].roofCore,id);
    for(const row of [mid[i],far[i]]) {
      assert.deepEqual(row.rings,b.rings,id);
      assert(Math.abs(row.height-b.height)<.006,id);
    }
    const [ring]=b.rings;
    assert(b.terrace.every(([x,z])=>inRing(x,z,ring)),id);
    assert(b.roofCore.every(([x,z])=>inRing(x,z,b.terrace)),id);
    const top=(b.datum??mid[i].ground[1])+b.height;
    for(const [rings,drop] of [[[b.roofCore],0],[[ring,b.terrace],2.37],[b.rings,2.85]]) {
      assert(Math.abs(surfaces.get(JSON.stringify(rings))-(top-drop))<.011,id);
    }
    const close=checkFacade(b,'near'), distant=checkFacade(mid[i],'mid');
    assert(close>=distant && distant>0,id);
    if(close>distant)recessed++;
    nearFaces+=close;
    midFaces+=distant;
    terraces++;
  }
}
assert.deepEqual(seen,new Set(targets.keys()));
assert(terraces>=174 && recessed>=160 && midFaces<nearFaces/3);

for(const id of ['gaolin-towers','yuandang-towers','jiahe-towers','lianhua-towers','gaoqi-homes','wutong-towers']) {
  const scenes=islandScenicViews.filter(v=>v.id===id);
  assert.equal(scenes.length,1,id);
  const {view,portraitView,focusHeight}=scenes[0];
  assert(view.y>focusHeight && portraitView.y>=view.y,id);
}
console.log({terraces,recessed,nearFaces,midFaces,newTowers:seen.size});
