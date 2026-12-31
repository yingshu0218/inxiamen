// Inspect the actual indexed paving, including the ten previously unpaved
// ends. Using generic road-width buffers alone misses the divided street.
import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';
import {buildXiagangCourts} from '../src/xiagang-courts.js';
import {frontageSection,streetSection} from '../src/island-street-repairs.js';
import divided from '../src/island-divided-sections.json' with {type:'json'};
import {roadMouths} from '../src/xiagang-portals.js';
import {MeshBatch, ObstacleIndex, LampBatch, signedArea, inRing} from '../src/scenery-mesh.js';
import {islandScenicViews} from '../src/island-scenic-views.js';
import {xiagangStreets} from '../src/xiagang-layout.js';
import source from './data/xiagang-courts.json' with {type:'json'};
import lanes from './xiagang-lanes.json' with {type:'json'};
import survey from '../src/ordinary-surveys/xm-039-xiagang.json' with {type:'json'};

const world=await openWorld('.',false,{packed:true});
try {
  const {geo}=world;
  // One trunk was below the ramp. The other was outside the asphalt,
  // but its 5.7 m crown reached the elevated edge at mid-canopy height.
  const {clearedIslandStem}=await world.load('src/scenery-groves.js');
  for(const [x,z] of [[-4248,3689],[-4431,3839]]) {
    assert(clearedIslandStem(x,z), `Tree intersects bridge deck at ${x},${z}`);
  }
  const {drawCityVolume}=await world.load('src/city-volume-mesh.js');
  const ground=new MeshBatch(), obstacles=new ObstacleIndex(), lamps=new LampBatch();
  const plants=[], solids=[], faces=[0,0,0];
  const bounds={add(ring,top){
    assert(Math.abs(signedArea(ring))>1 && Number.isFinite(top));
    obstacles.add(ring,top);
    solids.push(ring);
  }};
  const stats=()=>[plants.length,solids.length,lamps.strength.length];
  function check(batch) {
    const n=batch.positions.length/3;
    assert(n>0 && batch.indices.length%3===0);
    assert(batch.uvs.length===2*n && batch.surfaces.length===2*n);
    for(const a of [batch.positions,batch.normals,batch.uvs,batch.surfaces]) assert(a.every(Number.isFinite));
    assert(batch.indices.every(i=>i>=0 && i<n));
  }
  ground.landmarkRegister=(key,draw)=>{
    for(const tier of [0,1,2]) {
      const part=new MeshBatch();
      part.landmarkTier=tier;
      const before=stats();
      draw(part,tier===0);
      check(part);
      if(tier)assert.deepEqual(stats(),before,'Duplicate registration '+key);
      faces[tier]+=part.indices.length/3;
    }
  };
  buildXiagangCourts(ground,geo,lamps,bounds,[],plants);
  check(ground);
  assert.equal(plants.length,source.trees.length);
  assert.equal(solids.length,4);
  assert.equal(survey.buildings.length,167);
  assert.equal(survey.retire.length,12);
  assert(ground.indices.length/3<45000);
  assert(faces[0]<faces[1] && faces[1]<faces[2]);
  for(const {end:[x,z],delta:[dx,dz]} of roadMouths){
    const heading=Math.atan2(dz,dx);
    assert(obstacles.heightAt(x,z)>geo.roadTerrainAt(x,z)+7);
    assert.equal(obstacles.heightAt(x-5*Math.cos(heading),z-5*Math.sin(heading)),0);
  }
  const connections=divided.filter(([row])=>row[1]===2 &&
    ((row[3]===-4106 && row[4]===3522) || (row.at(-2)===-4105 && row.at(-1)===3544)));
  assert.equal(connections.length,2);
  for(const [row] of connections) {
    const section=streetSection(row);
    assert(section.slip && section.lanes===1 && section.width<5);
    for(const s of [1,60,120,220,300]){
      const {width,offset}=frontageSection(section,s);
      assert(width>=4 && width<6 && offset===0);
    }
  }
  const cameras=islandScenicViews.filter(v=>['xiagang-schools','fengchaoshan','xiagang-portals'].includes(v.id));
  assert.equal(cameras.length,3);
  for(const scene of cameras)for(const {x,y,z} of [scene.view,scene.portraitView]){
    assert(y>geo.roadTerrainAt(x,z)+2 && y>obstacles.heightAt(x,z)+2);
  }
  const corners=survey.retire.filter(v=>v.keep);
  assert.equal(corners.length,3);
  for(const {keep} of corners) for(const [ring] of keep) for(const [x,z] of ring)
    for(const {width,path} of xiagangStreets) assert(path.nearest(x,z).distance>width/2+.6);
  for(const house of survey.buildings){
    if(house.roof.rise) {
      // A valid collision ring does not guarantee that the two triangular
      // hips survived clipping. Compare the upward area in both tiers.
      const ring=house.rings[0], n=ring.length;
      const x=ring.reduce((s,p)=>s+p[0],0)/n, z=ring.reduce((s,p)=>s+p[1],0)/n;
      for(const tier of ['near','mid']) {
        const batch=new MeshBatch();
        drawCityVolume(batch,{...house,base:0,x,z},geo,{add(){}},tier);
        let area=0;
        const {positions:p,indices:ix}=batch;
        for(let i=0;i<ix.length;i+=3){
          const [a,b,c]=ix.slice(i,i+3).map(j=>j*3);
          area+=Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]))/2;
        }
        assert(Math.abs(area-Math.abs(signedArea(ring)))<.01,house.id+' '+tier);
      }
    }
    for(const [x,,z] of plants) assert(!inRing(x,z,house.rings[0]),house.id);
  }

  const layers=Object.values(source.paving).flat();
  const area=layers.reduce((total,[a,...holes])=>total+Math.abs(signedArea(a))
    -holes.reduce((sum,h)=>sum+Math.abs(signedArea(h)),0),0);
  const {positions:p,indices:ix}=ground;
  const cells=new Map();
  const hash=(x,z)=>Math.floor(x/8)*10000+Math.floor(z/8);
  const point=i=>[p[3*i],p[3*i+1],p[3*i+2]];
  let measured=0, maxError=0;
  for(let i=0;i<ix.length;i+=3){
    const vertices=[point(ix[i]),point(ix[i+1]),point(ix[i+2])];
    const [[x,y,z],[u,h,v],[a,b,c]]=vertices;
    const surface=((v-z)*(a-x)-(u-x)*(c-z))/2;
    assert(surface>0);
    measured+=surface;
    const offset=y-geo.roadTerrainAt(x,z);
    const expected=geo.roadTerrainAt((x+u+a)/3,(z+v+c)/3)+offset;
    maxError=Math.max(maxError,Math.abs(expected-(y+h+b)/3));
    if(offset<.23)continue;
    const edges=vertices.map(([x,,z],j)=>{
      const [u,,v]=vertices[(j+1)%3];
      const len=Math.hypot(u-x,v-z);
      return [x,z,(v-z)/len,(x-u)/len];
    });
    for(let X=Math.min(x,u,a)-.03;X<=Math.max(x,u,a)+8.03;X+=8)
      for(let Z=Math.min(z,v,c)-.03;Z<=Math.max(z,v,c)+8.03;Z+=8) {
        const key=hash(X,Z);
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(edges);
      }
  }
  assert(Math.abs(area-measured)<area*.001);
  assert.equal(lanes.joints.length,10);
  assert(lanes.lines.length>=80);
  let samples=0, misses=0;
  for(const [key,line] of [...lanes.joints,...lanes.lines]) for(let j=1;j<line.length;j++) {
    const [x,z]=line[j-1], [u,v]=line[j];
    const count=Math.ceil(Math.hypot(u-x,v-z)/.19);
    for(let i=0;i<=count;i++) {
      const X=x+(u-x)*i/count,Z=z+(v-z)*i/count;
      const paved=cells.get(hash(X,Z))?.some(face=>face.every(([a,b,c,d])=>(X-a)*c+(Z-b)*d>=-.03));
      if(!paved && misses++<5)console.warn('missing',key,X,Z);
      samples++;
    }
  }
  console.log({faces,area:Math.round(measured),triangles:ix.length/3,maxError,samples,misses,
    joints:lanes.joints.length,segments:lanes.lines.length,plants:plants.length,lights:lamps.strength.length});
  assert.equal(misses,0);
  assert(maxError<.06,'Paving departs from the local terrain');
} finally {await world.close();}
