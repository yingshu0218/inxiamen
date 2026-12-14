import assert from 'node:assert/strict';
import { Group, MeshBasicMaterial, Vector3 } from 'three';
import { createEmergencyTraffic } from '../src/emergency-traffic.js';

const oldDocument=globalThis.document;
const lettering=[];
globalThis.document={createElement:()=>({getContext:()=>({fillText(text){lettering.push(text);}})})};
const geo={roadTerrainAt:(x,z)=>Math.sin(x*.002)+Math.cos(z*.003)};
const group=new Group(), nearby=[];
const start=53040, traffic=createEmergencyTraffic(group,geo,new MeshBasicMaterial(),{getAll:()=>nearby});
try{
  assert.deepEqual(lettering,['公安 110','消防救援 119','急救 120']);
  const previous=new Map(), events={};
  for(let t=start;t<=start+600;t+=.25){
    const viewer=new Vector3(t%2?1e6:0,150,0);
    traffic.update(t,viewer);
    const fleet=traffic.getVehicles();
    assert.equal(fleet.length,3);
    for(const vehicle of fleet){
      const before=previous.get(vehicle.id);
      if(before){
        const distance=Math.hypot(vehicle.x-before.x,vehicle.z-before.z);
        assert(distance<3,'vehicle position jump '+vehicle.id);
      }
      if(before?.phase!==vehicle.phase){
        events[vehicle.kind]??=[];
        events[vehicle.kind].push({t:t-start,phase:vehicle.phase});
      }
      assert.equal(vehicle.clockSeconds,t);
      assert.equal(traffic.getTarget(vehicle.id),vehicle);
      previous.set(vehicle.id,vehicle);
    }
  }
  const launch={police:8,fire:29,ambulance:52};
  for(const [kind,records] of Object.entries(events)){
    assert.equal(records[1].phase,'departing');
    assert.equal(records[1].t,launch[kind]);
    for(const phase of ['departing','driving','returning','parked'])
      assert(records.filter(r=>r.phase===phase).length>=2,kind+' missed '+phase);
  }
  const policeId='emergency:police-yundang';
  traffic.update(start);
  traffic.update(start+7.875);
  const police=traffic.getTarget(policeId);
  nearby.push({mode:'car',x:police.x,z:police.z,altitude:police.altitude});
  traffic.update(start+8.25);
  assert.equal(traffic.getTarget(policeId).station,0,'blocked car moved');
  nearby.length=0;
  traffic.update(start+12);
  assert(traffic.getTarget(policeId).station>0,'vehicle did not resume');
  console.log(JSON.stringify({launch,cycles:events,models:group.children.length,blockedAndResumed:true},null,2));
}finally{
  traffic.dispose();
  globalThis.document=oldDocument;
}
