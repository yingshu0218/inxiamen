import {openWorld} from './streaming-headless-world.mjs';
import {readFileSync as read,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const root='src/ordinary-surveys/';
const documents=readdirSync(root).filter(n=>n.startsWith('xm-028-outer-')).sort().map(n=>JSON.parse(read(root+n)));
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,scenery,load}=world;
try{
  const {inRing}=await load('src/scenery-mesh.js');
  const {pavementHeightAt}=await load('src/road-pavement.js');
  const {tourStops}=await load('src/route.js');
  const report={sites:[],count:0,clearance:[],probes:0};
  for(const s of documents){
    const row={label:s.label,bodies:s.buildings.length,retired:s.retire.length,blocked:0,water:0,road:0,probes:0,peakError:0,minHeight:Infinity};
    for(const {rings:[ring],height}of s.buildings){
      const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),levels=ring.map(p=>geo.heightAt(...p));
      const top=levels.sort((a,b)=>a-b)[levels.length>>1]+height;
      report.count++;
      for(let x=Math.min(...xs)+.11;x<Math.max(...xs);x+=.5)for(let z=Math.min(...zs)+.11;z<Math.max(...zs);z+=.5){
        if(!inRing(x,z,ring))continue;
        report.probes++;row.probes++;
        const h=scenery.obstacleHeight(x,z),g=geo.roadTerrainAt(x,z);
        const err=Math.abs(h-top);
        if(err>.02)row.blocked++;
        row.peakError=Math.max(row.peakError,err);
        if(geo.waterAt(x,z)||geo.coastDistance(x,z)<0)row.water++;
        if(pavementHeightAt(geo,x,z,g)!==null)row.road++;
        row.minHeight=Math.min(row.minHeight,h-g);
      }
    }
    report.sites.push(row);
  }
  for(const {id,view} of tourStops.filter(s=>s.id.startsWith('outer-'))){
    const {x,y,z}=view;
    report.clearance.push({id,m:y-Math.max(scenery.obstacleHeight(x,z),geo.heightAt(x,z))});
  }
  console.log(JSON.stringify(report,null,2));
  assert.equal(report.count,56);
  assert(report.sites.every(r=>!r.water && !r.blocked && !r.road && r.minHeight>5));
  assert(report.clearance.every(r=>r.m>5));
}finally{await world.close();}
