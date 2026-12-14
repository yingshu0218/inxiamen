import {createServer} from 'vite';
import {statSync} from 'node:fs';
import {cabinAnnouncement,cabinProgram} from '../src/cabin-audio.js';
import {AIRLINES} from '../src/airlines.js';
import assert from 'node:assert/strict';
const vite=await createServer({configFile:false,logLevel:'error',server:{middlewareMode:true,hmr:false,watch:null,ws:false},optimizeDeps:{noDiscovery:true}});
try{
  const {AirlinerArrival,arrivalStops}=await vite.ssrLoadModule('/src/airliner-arrival.js');
  const results=[];
  for(const {id:airline}of AIRLINES)for(const playback of [1,4]){
    const f=new AirlinerArrival(5.36);
    f.spawnAt(arrivalStops.find(v=>v.id==='787-full').distance);
    Object.assign(f,{airline,playback});
    const phases=[],cabins=[],places=[];
    let maxSpeed=0,maxBank=0,lastD=-1;
    for(let tick=0;tick<80000;tick++){
      assert([f.x,f.z,f.altitude,f.speed,f.heading,f.pitch,f.bank].every(Number.isFinite));
      assert(f.progress>=lastD && f.speed>=0);lastD=f.progress;
      maxSpeed=Math.max(maxSpeed,f.speed);maxBank=Math.max(maxBank,Math.abs(f.bank));
      if(phases.at(-1)?.name!==f.phase)phases.push({name:f.phase,t:f.elapsed,x:f.x,z:f.z,y:f.altitude});
      if(places.at(-1)!==f.place)places.push(f.place);
      if(cabins.at(-1)?.stage!==f.cabinStage){
        const music=cabinProgram(f.cabinStage,airline).music?.file;
        const pa=cabinAnnouncement(f)?.file;
        for(const file of [music,pa].filter(Boolean))assert(statSync('public/audio/'+file+'.mp3').size>1000);
        cabins.push({stage:f.cabinStage,t:f.elapsed,music,pa});
      }
      if(f.arrived)break;
      f.update(1/60);
    }
    assert(f.arrived && f.speed===0 && f.grounded && f.noseOnGround);
    assert.equal(phases.map(p=>p.name).join(','),'descent,approach,flare,rollout,taxi,parked');
    assert.equal(cabins.map(c=>c.stage).join(','),'clouds,city,harbor,landing,quiet,landed,parked');
    assert(cabins.at(-1).pa=== (airline==='xiamenair'?'pa-welcome':'pa-welcome-neutral'));
    results.push({airline,playback,s:Math.round(f.elapsed*100)/100,phases,cabins,places,maxSpeed,maxBank});
  }
  console.log(JSON.stringify(results,null,2));
}finally{await vite.close();}
