// Inspect the actual indexed paving, including the ten previously unpaved
// ends. Using generic road-width buffers alone misses the divided street.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import base from '../src/streaming/street-base.json' with {type:'json'};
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
  const {geo,three,load,read}=world;
  // Probe the shipped road mesh separately from the bridge. If we looked up
  // both surfaces at once, a short deck could hide a missing street panel.
  const {unpackStreetBase}=await load('src/streaming/street-base.js');
  const {pavementHeightAt}=await load('src/road-pavement.js');
  const {yanwuRoadNetwork}=await load('src/landmark-yanwu.js');
  const {merges}=yanwuRoadNetwork(geo);
  unpackStreetBase(gunzipSync(read('public/geo/street-stream/'+base.file)),base.core,{
    group:new three.Group(),geo,material:new three.MeshBasicMaterial(),lamps:new LampBatch(),
    vegetation:{seedCore(){}},furniture(){},
  });
  // At grade, the north frontage passes below the flyover reserve. Check
  // the elevation as well as coverage so a bridge cannot mask a gap.
  const {chenggongLayer}=await load('src/yanwu-layout.js');
  const core=JSON.parse(gunzipSync(read('public/geo/street-stream/'+base.core)));
  const groundRows=core.filter(row=>chenggongLayer(row)===0);
  assert.equal(groundRows.length,1);
  assert.equal(core.filter(row=>chenggongLayer(row)===1).length,4);
  const [, , ,...frontage]=groundRows[0];
  for(let i=2;i<frontage.length;i+=2){
    const x=frontage[i-2],z=frontage[i-1],dx=frontage[i]-x,dz=frontage[i+1]-z;
    const steps=Math.ceil(Math.hypot(dx,dz)*2);
    for(let k=0;k<=steps;k++){
      const u=x+dx*k/steps,v=z+dz*k/steps;
      const h=geo.roadTerrainAt(u,v)+.39,street=pavementHeightAt(geo,u,v,h);
      assert(street!==null && Math.abs(street-h)<.3,'Missing lower carriageway at '+[u,v]);
    }
  }
  const links=divided.filter(([, , , , ,deck])=>deck?.approach && deck.mouth.startsWith('chenggong'));
  assert.equal(links.length,4);
  let samplesOnDeck=0;
  for(const [row,width,count,,,deck] of links){
    const section=streetSection(row);
    const {detached,mainAtStart,width:w}=merges.find(m=>m.key===deck.mouth);
    const p=detached.step(mainAtStart ? 1 : 0);
    assert.equal(w,width);
    assert.equal(mainAtStart,deck.joint==='start');
    const {ux,uz}=section.axis;
    assert(Math.hypot(p.rx+uz,p.rz-ux)<.001);
    for(let i=-12;i<=12;i++){
      const [x,y,z]=detached.at(p,(width/2-.4)*i/12);
      const level=pavementHeightAt(geo,x,z,y);
      assert(level!==null && Math.abs(y-level)<.006,deck.mouth+' elevation');
    }
    const a=section.alignment;
    let length=0;
    for(let j=2;j<a.length;j+=2){
      const x=a[j-2],z=a[j-1],dx=a[j]-x,dz=a[j+1]-z;
      const span=Math.hypot(dx,dz),n=Math.ceil(span/.5);
      length+=span;
      for(let k=0;k<n;k++)for(const offset of [-1.35,0,1.35]){
        const t=(k+.5)/n;
        const u=x+t*dx-offset*dz/span,v=z+t*dz+offset*dx/span;
        const h=pavementHeightAt(geo,u,v,geo.heightAt(u,v)+5.59);
        assert(h!==null,deck.mouth+' missing pavement at '+[u,v]);
        samplesOnDeck++;
      }
    }
    assert(deck.rampAxis);
    const s=mainAtStart?length:0;
    assert(Math.abs(frontageSection(section,s).width-(count===1?4.2:8.3))<.001);
  }
  console.log('Yanwu bridge joins',links.length,'lane samples',samplesOnDeck);
  // Two trunks were below the ramps. Another was outside the asphalt,
  // but its 5.7 m crown reached the elevated edge at mid-canopy height.
  const {clearedIslandStem}=await world.load('src/scenery-groves.js');
  for(const [x,z] of [[-4248,3689],[-4431,3839],[-4478,3862]]) {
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
