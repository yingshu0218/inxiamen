import {openWorld} from './streaming-headless-world.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
const world=await openWorld(process.cwd(),true,{packed:true});
const {scenery,three}=world;
const results=[];
try{
  const sum=values=>values.reduce((a,b)=>a+b,0);
  for(const [name,x,y,z] of [['east',14175,5200,-4331],['street',-2333,69,-608],['court',-2079,102,292],['haicang',-4523,120,-1746]]){
    const eye=new three.Vector3(x,y,z),rows={};
    const hash=createHash('sha256');
    let t;
    function part(id){const now=performance.now();(rows[id]??=[]).push(now-t);t=now;}
    const ts=18.5*3600+86400*20784;
    for(let i=0;i<241;i++){
      const now=ts+i/60;
      t=performance.now();
      scenery.update(1/60,i/60,.75,eye,(now%86400)/60,now,null,'2026-11-27',{},part);
      if(i%20===0){
        const byId=scenery.getVisibleRoadVehicles().map(({id,x,z,altitude,heading,pitch,brake})=>[id,x,z,altitude,heading,pitch,brake]);
        hash.update(JSON.stringify(byId));
        scenery.group.traverse(o=>{
          if(o.isPoints && o.material?.name==='道路车辆·方向灯光'){
            const n=o.geometry.drawRange.count;
            hash.update(String(n));
            for(const a of Object.values(o.geometry.attributes))hash.update(a.array.subarray(0,n*a.itemSize));
          }
        });
      }
    }
    const parts={};
    for(const [k,s] of Object.entries(rows)){
      const first=s.shift();
      s.sort((a,b)=>a-b);
      parts[k]={first,median:s[119],p95:s[227],max:s.at(-1),total:sum(s)};
    }
    results.push({name,parts,vehicles:scenery.getVisibleRoadVehicles().length,sha256:hash.digest('hex')});
  }
  if(process.argv[2]){
    const before=JSON.parse(read(process.argv[2]));
    for(const [i,d] of results.entries())assert.equal(d.sha256,before[i].sha256,d.name);
  }
  console.log(JSON.stringify(results,null,2));
}finally{await world.close();}
