import {Group,MeshStandardMaterial} from 'three';
import {addMaritimeTraffic} from '../src/maritime-traffic.js';
import {maritimeRoutes,maritimeEvents,sampleMaritimeVessel} from '../src/maritime-routes.js';
import {createPublicTransport} from '../src/public-transport.js';
import assert from 'node:assert/strict';
const group=new Group(),material=new MeshStandardMaterial(),transport=createPublicTransport();
const dark={value:.94};
const vessel=addMaritimeTraffic(group,material,dark);
transport.register('vessel',vessel);
const schedule=transport.getTimetable('vessel');
assert.equal(schedule.length,0);
const route=maritimeRoutes.find(r=>r.berth);
let pairs=0,steps=0,following=0;
const examples=[];
for(const now of [-90,0,53040,53088,53110,53165,53208,86365,86400,144000]){
  vessel(now,1.14,{x:2,z:3});
  const events=transport.getTimetable('vessel');
  assert.equal(events.length,8);
  assert(events.every((e,i)=>e.scheduledSeconds>=now && e.followable===false && (!i||e.scheduledSeconds>=events[i-1].scheduledSeconds)));
  if(now===53040||now===86365)examples.push({now,events});
  for(const event of events){
    const ship=maritimeRoutes.find(r=>event.id.startsWith(r.id+'/'));
    const before=sampleMaritimeVessel(ship,event.scheduledSeconds-.01);
    const after=sampleMaritimeVessel(ship,event.scheduledSeconds+.01);
    if(event.status.endsWith('靠妥'))assert(before.status==='approaching' && after.status==='moored');
    else if(event.status.endsWith('离泊'))assert(before.status==='moored' && after.status==='departing');
    else if(event.status.endsWith('驶离'))assert(before && !after);
    else assert(!before && after);
    assert.equal(event.status.startsWith('次日'),Math.floor(event.scheduledSeconds/86400)>Math.floor(now/86400));
    pairs++;
  }
}
for(const multiplier of [1,3,12,60]){
  for(const origin of [53040,86310]){
    for(let i=0;i<600;i++){
      const now=origin+i*multiplier/2;
      dark.value=now%86400>65000?.92:0;
      vessel(now,1.14,{x:2,z:3});
      const target=transport.getTarget('vessel',route.id);
      const ref=sampleMaritimeVessel(route,now);
      steps++;
      if(!ref){assert.equal(target,null);continue;}
      following++;
      assert(target && target.length>140 && target.berth===route.berth.name);
      const model=group.getObjectByName(route.id);
      assert(Math.abs(target.x-model.position.x)<1e-8 && Math.abs(target.z-model.position.z)<1e-8);
      assert.equal(model.children.find(c=>c.isPoints).visible,dark.value>0);
      assert.equal(target.speed,ref.speed);
      assert.deepEqual(transport.getTimetable('vessel'),maritimeEvents(now).map(r=>({...r,mode:'vessel'})));
    }
  }
}
console.log(JSON.stringify({pairs,steps,following,examples},null,2));
