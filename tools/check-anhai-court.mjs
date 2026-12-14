import {openWorld} from './streaming-headless-world.mjs';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
const {buildings}=JSON.parse(read(process.argv[2]??'src/ordinary-surveys/xm-028-anhai.json'));
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,scenery,load}=world;
try{
  const {inRing}=await load('src/scenery-mesh.js');
  const reports=[];
  for(const {id,rings:[ring],height} of buildings){
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),levels=ring.map(p=>geo.heightAt(...p));
    const top=levels.sort((a,b)=>a-b)[2]+height;
    let high=0,count=0,exact=0,old=0,low=999;
    for(let x=Math.min(...xs)+.05;x<Math.max(...xs);x+=.25)for(let z=Math.min(...zs)+.05;z<Math.max(...zs);z+=.25){
      if(!inRing(x,z,ring))continue;
      count++;
      const h=scenery.obstacleHeight(x,z);
      if(h>geo.heightAt(x,z)+1.2)old++;
      if(Math.abs(h-top)<.02)exact++;
      high=Math.max(high,h); low=Math.min(low,top-geo.heightAt(x,z));
    }
    reports.push({id,count,old,exact,high,top,minRise:low});
  }
  console.log(JSON.stringify(reports,null,2));
  assert(reports.every(r=>r.minRise>3.5 && (process.argv[2]?r.old===0:r.exact===r.count)));
}finally{await world.close();}
