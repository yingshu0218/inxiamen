import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Group,PerspectiveCamera,Raycaster,Vector3} from 'three';
import {refineShoreTerrain} from '../src/shore-grading.js';
import relief from '../public/geo/xiamen-relief.json' with {type:'json'};

// The parent mesh drops whole cells. Even the small, independent shore
// patches must end on the grid or a stripe of sky can show through.
for(const {grid} of refineShoreTerrain([],()=>100,()=>5,()=>()=>5)){
  for(const x of [grid.xmin,grid.xmax])assert.equal(Math.abs(x-relief.xmin)%relief.spacingX,0);
  for(const z of [grid.zmin,grid.zmax])assert.equal(Math.abs(z-relief.zmin)%relief.spacingZ,0);
}
import catalog from '../src/streaming/terrain-base.json' with {type:'json'};
import {unpackTerrain} from '../src/streaming/terrain-base.js';
const source=unpackTerrain(gunzipSync(read('public'+catalog.url)).buffer);
const g=new Group();
source.add(g,[]);
const camera=new PerspectiveCamera(55,1920/974,.5,82000);
const original=g.children.map(({geometry:o})=>[o.index,o.index.version,Math.min(o.index.count,o.drawRange.count)]);
const report=[];
const checked=new Set();
function checkYard(high){
  if(checked.has(high))return;
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,120);
  for(let x=-4107.75;x<-4100;x+=5)for(let z=-4848.25;z<-4000;z+=5){
    ray.ray.origin.set(x,100,z);
    const hits=ray.intersectObjects(g.children,false);
    assert.equal(hits.length,1,`Xiangyu ground at ${x},${z}, distant=${high}`);
  }
  checked.add(high);
}
function check(y,fov,px,enabled,high){
  camera.position.y=y;camera.fov=fov;camera.updateProjectionMatrix();
  source.selectTerrain(camera,px,enabled);
  const state=source.terrainStats();
  assert.equal(state.distant,high);
  let faces=0,changed=0;
  for(const [i,{geometry:t}] of g.children.entries()){
    const [index,version,near]=original[i];
    assert.equal(t.index,index);
    assert.equal(t.index.version,version);
    const start=t.drawRange.start,count=Math.min(t.drawRange.count,t.index.count);
    assert(start+count<=t.index.count && count>0 && count%3===0);
    faces+=count/3;
    if(start){
      changed++;
      assert.equal(start,near);
      assert.equal(start+count,t.index.count);
    }else assert.equal(count,near);
  }
  assert.equal(changed,high?state.meshes:0);
  // The previous 2,192,664 faces included the 850 m cargo yard.
  // Seven quay sections now use shore patches in place of the coarse DEM.
  // Each of the 16,641 forest cells replaces its diagonal with a fan.
  assert.equal(faces,high?state.triangles:2_192_664+315_150+2*16_641);
  checkYard(high);
  if(report.length<10)report.push({y,fov,px,enabled,high,faces,changed});
}
for(const px of [540,844,1212,1948]){
  check(500,55,px,true,false);
  check(5200,46.26,px,true,true);
  check(5200,5,px,true,false);
  check(5200,55,px,false,false);
  check(5200,55,px,true,true);
  check(1900,55,px,true,false);
}
for(let i=0;i<60;i++){
  check(2400,55,844,true,true);
  check(2200,55,844,true,true);
  check(1800,55,844,true,false);
  check(2200,55,844,true,false);
}
console.log(JSON.stringify({stats:source.terrainStats(),checks:264,examples:report},null,2));
