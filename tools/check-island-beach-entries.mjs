import assert from 'node:assert/strict';
import {Group,MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {buildHuandao} from '../src/coast/scenery.js';
import {beachEntries,wuyuanBeachWalk} from '../src/coast/beach-access.js';
import {sections} from '../src/coast/geometry.js';
import {LampBatch,ObstacleIndex} from '../src/scenery-mesh.js';
import {loadHuandaoGeography} from './load-huandao-geography.mjs';

const geo=await loadHuandaoGeography(),group=new Group();
globalThis.document={createElement:()=>({getContext:()=>({fillText(){}})})};
buildHuandao(group,geo,new MeshStandardMaterial(),new LampBatch(),new ObstacleIndex());
const paths=group.getObjectByName('白城至五缘湾 · 滨海步道与骑行线');
const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
function sample(line,width,id){
  const frames=sections(line,1.6);
  let tests=0,minimum=Infinity,lowestShore=Infinity;
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i];
    for(const t of [.10,.50,.90])for(const w of [-width*.42,0,width*.42]){
      const x=(1-t)*(a.x+w*a.nx)+t*(b.x+w*b.nx),z=(1-t)*(a.z+w*a.nz)+t*(b.z+w*b.nz);
      const dry=geo.coastDistance(x,z);
      ray.ray.origin.set(x,120,z);
      const top=ray.intersectObject(paths)[0]?.point.y;
      assert(dry>0&&Number.isFinite(top)&&top>.12,JSON.stringify({x,z,dry,top}));
      minimum=Math.min(minimum,top-geo.roadTerrainAt(x,z));
      lowestShore=Math.min(lowestShore,dry);
      tests++;
    }
  }
  assert(minimum>0,JSON.stringify({id,minimum}));
  return {tests,minClearanceMetres:+minimum.toFixed(3),minInlandMetres:+lowestShore.toFixed(2)};
}
const entries=beachEntries.map(({id,line,width})=>({id,to:line.at(-1),...sample(line,width,id)}));
const bay=sample(wuyuanBeachWalk,2.3);
const adjusted=[
  ['pearl-west',-2096.68,5516.81],['pearl-east',-1329.75,5541.55],
  ['sign-sand',4644.86,2770.78],['exhibition',5906.58,1224.58],['changwei',7081.71,-3080.02],
].map(([id,x,z])=>{
  const y=geo.roadTerrainAt(x,z), inland=geo.coastDistance(x,z);
  assert(y>.12&&inland>0,JSON.stringify({id,x,z,y,inland}));
  return {id,x,z,terrainMetres:+y.toFixed(3),inlandMetres:+inland.toFixed(2)};
});
console.log(JSON.stringify({entries,bay,adjusted},null,2));
