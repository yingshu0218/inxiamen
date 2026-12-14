import {openWorld} from './streaming-headless-world.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const checks=process.argv[2]?process.argv[2]+'/checks.json':new URL('./data/outer-roads/checks.json',import.meta.url);
const samples=JSON.parse(readFileSync(checks));
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,load,scenery}=world;
try{
  const {pavementHeightAt}=await load('src/road-pavement.js');
  const {tourStops}=await load('src/route.js');
  const views=['outer-civic','outer-garden','lehai-blocks','jimei-blocks','outer-expo','outer-bay'];
  const meshes=[];
  scenery.group.traverse(o=>{if(o.isMesh && o.name.startsWith('外缘街区'))meshes.push(o.name);});
  const result={meshes,areas:{},stops:views.filter(id=>tourStops.some(s=>s.id===id))};
  for(const [name,points] of Object.entries(samples)){
    const row=result.areas[name]={n:points.length,miss:0,water:0,blocked:0,worst:0,examples:[]};
    for(const [x,z] of points){
      const g=geo.roadTerrainAt(x,z),y=pavementHeightAt(geo,x,z,g+.16);
      const wet=geo.coastDistance(x,z)<0 || geo.waterAt(x,z);
      const top=scenery.obstacleHeight(x,z);
      const bad=y===null || Math.abs(y-g-.16)>.01;
      if(y!==null)row.worst=Math.max(row.worst,Math.abs(y-g-.16));
      if(bad)row.miss++;
      if(wet)row.water++;
      if(top>g+1.76)row.blocked++;
      if((bad||wet||top>g+1.76)&&row.examples.length<4)row.examples.push({x,z,g,y,top,wet});
    }
  }
  console.log(JSON.stringify(result,null,2));
  assert.equal(meshes.length,6);
  assert.equal(result.stops.length,6);
  for(const row of Object.values(result.areas))assert.equal(row.miss+row.water+row.blocked,0);
}finally{await world.close();}
