import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Group,PerspectiveCamera} from 'three';
import catalog from '../src/streaming/terrain-base.json' with {type:'json'};
import {unpackTerrain} from '../src/streaming/terrain-base.js';
const source=unpackTerrain(gunzipSync(read('public'+catalog.url)).buffer);
const g=new Group();
source.add(g,[]);
const camera=new PerspectiveCamera(55,1920/974,.5,82000);
const original=g.children.map(({geometry:o})=>[o.index,o.index.version,Math.min(o.index.count,o.drawRange.count)]);
const report=[];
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
  assert.equal(faces,high?state.triangles:2191984);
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
