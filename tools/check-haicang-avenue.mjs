// Verify the same plan through all three landmark tiers, then sample the
// integrated, streamed collision surface. A podium must not inherit a tower.
import assert from 'node:assert/strict';
import { openWorld } from './streaming-headless-world.mjs';
import court from '../src/ordinary-surveys/xm-024-haicang-avenue.json' with { type:'json' };
import plans from '../src/haicang-avenue/survey.json' with { type:'json' };

const world = await openWorld(process.cwd(), true, {packed:true});
const {geo, scenery, load} = world;
try {
  const {MeshBatch, ObstacleIndex, inRing} = await load('src/scenery-mesh.js');
  const {buildHaicangAvenue} = await load('src/haicang-avenue/scenery.js');
  const {tourStops} = await load('src/route.js');
  const {drawPorch} = await load('src/haicang-avenue/porch.js');
  const porches = court.buildings.filter(b=>b.facade?.porch);
  assert.equal(porches.length,141);
  // Clipping the transverse hip at a repeated corner used to drop a face.
  for (const b of porches) {
    const batch = new MeshBatch(), eaves = b.height-b.roof.rise;
    drawPorch(batch,b,-.65,0,eaves,'#ad7559',.5,89,9.6);
    let slopes = 0;
    for (let i=0; i<batch.indices.length; i+=3) {
      const points = batch.indices.slice(i,i+3).map(j=>batch.positions.slice(3*j,3*j+3));
      if (!points.some(p=>p[1]>eaves)) continue;
      const [[x,,z],[u,,v],[s,,t]] = points;
      assert((v-z)*(s-x)-(u-x)*(t-z)>1e-5,b.id);
      assert(points.every(([a,y,c])=>y<b.height && inRing(a,c,b.rings[0])),b.id);
      slopes++;
    }
    assert.equal(slopes,6,b.id);
  }
  const buildings = Object.values(plans).flat();
  const expected = buildings.reduce((count,b) => count + (b.steps?.length ?? 1), 0);
  const index = new ObstacleIndex();
  const triangles = [];
  const outline = new Map();
  const profile = (x,z) => x+','+z;
  // Vertices on exact corners can be excluded by the half-open ring test.
  const offsets = Array.from({length:16}, (_,i) => [.14*Math.cos(i*Math.PI/8),.14*Math.sin(i*Math.PI/8)]);
  for (let tier=0; tier<3; tier++) {
    const batch = new MeshBatch();
    batch.landmarkTier = tier;
    let count = 0;
    batch.landmarkRegister = (name,draw) => draw(batch,tier===0);
    buildHaicangAvenue(batch,geo,null,{
      add(...args) {
        count++;
        index.add(...args);
        const [ring,height] = args;
        for (const [x,z] of ring) {
          const key = profile(x,z);
          outline.set(key,Math.max(height,outline.get(key) ?? 0));
        }
      }
    });
    assert.equal(count,tier===0 ? expected : 0);
    assert(batch.positions.every(Number.isFinite) && batch.normals.every(Number.isFinite));
    assert(batch.indices.every(i => i>=0 && i*3<batch.positions.length));
    for (let k=0; k<batch.positions.length; k+=3) {
      const [x,y,z] = batch.positions.slice(k,k+3);
      // Sampling on an exact outline is ambiguous. Probe slightly inside
      // the wall, allowing the fine projecting edge of the cladding.
      if (y>geo.roadTerrainAt(x,z)+1) {
        assert(outline.get(profile(x,z))>=y-.01 || index.heightAt(x,z)>=y-.01 ||
          offsets.some(([dx,dz]) => index.heightAt(x+dx,z+dz)>=y-.01), [x,y,z].join(','));
      }
    }
    triangles.push(batch.indices.length/3);
  }
  let samples = 0, upper = 0;
  for (const b of buildings) {
    if (b.low) {
      upper++;
      assert.equal(b.steps?.at(-1)?.[0] ?? b.height,b.height);
      let last = b.low;
      for (const [height] of b.steps ?? []) {
        assert(height>last);
        last=height;
      }
    }
    const xs=b.ring.map(p=>p[0]), zs=b.ring.map(p=>p[1]);
    for (let x=Math.min(...xs)+.37; x<Math.max(...xs); x+=2)
      for (let z=Math.min(...zs)+.41; z<Math.max(...zs); z+=2) {
        if (!inRing(x,z,b.ring)) continue;
        const y = index.heightAt(x,z);
        assert(y>geo.roadTerrainAt(x,z)+1 && !geo.waterAt(x,z));
        assert(Math.abs(y-scenery.obstacleHeight(x,z))<.02, [x,z,y,scenery.obstacleHeight(x,z)].join(','));
        samples++;
      }
  }
  const stops = tourStops.filter(t => t.id.startsWith('haicang-') && t.parent==='haicang');
  assert(stops.length>=5);
  for (const {view:{x,y,z},id} of stops) assert(y>scenery.obstacleHeight(x,z)+5,id);
  console.log({porches:porches.length, groups:Object.keys(plans).length, ground:buildings.length-upper, upper,
    plates:expected, samples, triangles, stops:stops.map(t=>t.id)});
} finally {
  await world.close();
}
