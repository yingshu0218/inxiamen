// Exercise the finished mesh against the shipped terrain. Compare the
// centre lines with triangles, not with the polygons used to bake them.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {openWorld} from './streaming-headless-world.mjs';
import {MeshBatch,LampBatch,inRing,signedArea} from '../src/scenery-mesh.js';
import {registerPavement,pavementHeightAt} from '../src/road-pavement.js';
import {islandScenicViews} from '../src/island-scenic-views.js';
import {xiagangRailSeam} from '../src/parks/south/rail-layout.js';
import {buildXiagang,westWalkLevel} from '../src/xiagang-layout.js';
import {buildMinzuStreets,hillSteps} from '../src/minzu-streets.js';
import {drawCourtSurfaces} from '../src/xiagang-courts.js';
import survey from '../src/ordinary-surveys/xm-042-minzu.json' with {type:'json'};
import ground from '../src/minzu-courts.json' with {type:'json'};
import tile from '../src/minzu-tile.json' with {type:'json'};
import edge from '../src/minzu-edge.json' with {type:'json'};
import lawn from '../src/minzu-lawn.json' with {type:'json'};
import base from '../src/streaming/street-base.json' with {type:'json'};
import source from './data/minzu-courts.json' with {type:'json'};
import lanes from './minzu-lanes.json' with {type:'json'};

function checkMesh(batch) {
  const n=batch.positions.length/3;
  assert(n>0 && batch.indices.length>0 && batch.indices.length%3===0);
  assert(batch.indices.every(i=>Number.isInteger(i) && i>=0 && i<n));
  for (const values of [batch.positions,batch.normals,batch.uvs,batch.surfaces])
    assert(values.every(Number.isFinite));
}

// The mesh is quantized to centimetres. Allow 3 cm at cut points
// where several rounded paths share a boundary.
function paved(mesh,x,z) {
  if (pavementHeightAt(mesh,x,z,0)!==null) return true;
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    if (pavementHeightAt(mesh,x+.03*Math.cos(a),z+.03*Math.sin(a),0)!==null) return true;
  }
  return false;
}

const world=await openWorld('.',false,{packed:true});
try {
  const {geo,three,load,read}=world;
  const {unpackStreetBase}=await load('src/streaming/street-base.js');
  const {pavementHeightAt:street}=await load('src/road-pavement.js');
  unpackStreetBase(gunzipSync(read('public/geo/street-stream/'+base.file)),base.core,{
    group:new three.Group(),geo,material:new three.MeshBasicMaterial(),lamps:new LampBatch(),
    vegetation:{seedCore(){}},furniture(){},
  });
  // The waterfront has three separate low pockets behind the seawall.
  for (const [x,z] of [[-4828,3700],[-4783,3783],[-4732,3882]]) {
    assert(geo.heightAt(x,z)>2 && geo.roadTerrainAt(x,z)>2 && !geo.waterAt(x,z));
  }
  for (const id of ['minzu-coast','shoushan-rail','hongshan-street']) {
    const scene=islandScenicViews.find(v=>v.id===id);
    for (const {x,y,z} of [scene.view,scene.portraitView]) assert(y>geo.heightAt(x,z)+12,id);
  }
  // Keep the park below both carriageways at the crossing.
  for (const s of [412.55,422.28]) {
    const {x,z}=xiagangRailSeam.approach.sample(s);
    const y=westWalkLevel(geo,x,z,s), above=street(geo,x,z,y);
    assert(above!==null && above>y+.06 && above<y+.17,'Siming South crossing '+s);
  }

  const lamps=new LampBatch(), plants=[], batch=new MeshBatch(), faces=[];
  batch.landmarkRegister=(_name,draw)=>{
    for (const tier of [0,1,2]) {
      const part=new MeshBatch();
      part.landmarkTier=tier;
      draw(part,tier===0);
      checkMesh(part);
      assert.equal(lamps.strength.length,63);
      faces.push(part.indices.length/3);
    }
  };
  buildMinzuStreets(batch,geo,lamps,null,null,plants);
  checkMesh(batch);
  assert(faces[0]<faces[1] && faces[1]<faces[2]);
  assert.deepEqual(source.trees,ground.trees);
  assert.deepEqual(source.fixtures,ground.fixtures);
  assert.equal(plants.length,273);
  const oldBeds=[];
  buildXiagang(new MeshBatch(),geo,null,null,null,oldBeds);
  for (const [x,y,z] of [...plants,...oldBeds]) {
    assert.equal(street(geo,x,z,y),null,'Tree on public road '+[x,z]);
    assert(!survey.buildings.some(b=>inRing(x,z,b.rings[0])));
  }

  const paths={};
  let triangles=0,area=0;
  for (const [key,packet] of Object.entries({...ground.paving,lawn,tile,edge})) {
    const layer=new MeshBatch();
    drawCourtSurfaces(layer,geo,{[key]:packet},{deltaIndices:true});
    checkMesh(layer);
    const {positions:p,indices:ix}=layer;
    if (key==='median') {
      for (let i=0;i<p.length;i+=3)
        assert(p[i+1]-geo.roadTerrainAt(p[i],p[i+2])>.007,'Separator below terrain');
    }
    const expected=source.paving[key].reduce((sum,[outer,...holes])=>
      sum+Math.abs(signedArea(outer))-holes.reduce((s,h)=>s+Math.abs(signedArea(h)),0),0);
    let actual=0;
    for (let i=0;i<ix.length;i+=3) {
      const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
      const twice=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);
      assert(twice>0,key);
      actual+=twice/2;
    }
    assert(Math.abs(actual-expected)<.003*expected,key+' area');
    area+=actual;
    triangles+=ix.length/3;
    if (['drive','walk','side'].includes(key)) registerPavement(paths,p,ix,()=>true);
  }
  assert.equal(lanes.lines.length,142);
  let samples=0;
  for (const [kind,line] of lanes.lines) for (let i=1;i<line.length;i++) {
    const [x,z]=line[i-1], [u,v]=line[i];
    const count=Math.ceil(Math.hypot(u-x,v-z)/.2);
    for (let j=0;j<=count;j++) {
      const a=x+(u-x)*j/count,b=z+(v-z)*j/count;
      assert(paved(paths,a,b),kind+' gap at '+[a,b]);
      samples++;
    }
  }
  for (const [x,,z] of plants) assert(!paved(paths,x,z));
  const stairs=new MeshBatch();
  hillSteps(stairs,geo);
  checkMesh(stairs);
  assert.equal(ground.stairs.length,22);
  assert.equal(ground.stairs.reduce((s,f)=>s+f[3],0),308);
  for (let i=0;i<stairs.positions.length;i+=3)
    assert(paved(paths,stairs.positions[i],stairs.positions[i+2]),'Step outside footpath');

  const {drawCityVolume}=await load('src/city-volume-mesh.js');
  assert.equal(survey.buildings.length,118);
  assert.equal(survey.retire.length,24);
  for (const house of survey.buildings) {
    const ring=house.rings[0],n=ring.length;
    const x=ring.reduce((s,p)=>s+p[0]/n,0),z=ring.reduce((s,p)=>s+p[1]/n,0);
    for (const level of ['near','mid','far']) {
      const walls=new MeshBatch();
      drawCityVolume(walls,{...house,x,z,base:0},geo,{add(){}},level);
      checkMesh(walls);
      // This long block previously floated at the dip between its corners.
      if (house.id==='xm-042-shoushan-008') {
        const floor=Math.min(...walls.positions.filter((_,i)=>i%3===1));
        for (let i=0;i<n;i++) {
          const [a,b]=ring[i],[c,d]=ring[(i+1)%n];
          for (let t=0;t<=100;t++)
            assert(floor<=geo.heightAt(a+(c-a)*t/100,b+(d-b)*t/100),level+' floating wall');
        }
      }
    }
  }
  console.log({triangles,area:Math.round(area),faces,samples,trees:plants.length,lamps:lamps.strength.length});
} finally {await world.close();}
