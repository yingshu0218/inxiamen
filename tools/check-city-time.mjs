import {Group,MeshStandardMaterial} from 'three';
import assert from 'node:assert/strict';
import {addRailwayTrains} from '../src/railway-traffic.js';
import {oldTownWalkers} from '../src/old-town-walkers.js';
import {addMaritimeTraffic} from '../src/maritime-traffic.js';
import {createPublicTransport,createAirTransportProvider} from '../src/public-transport.js';
import {astronomyDay,advanceCelestialClock} from '../src/celestial-clock.js';
import {createCommuteModel} from '../src/commute-model.js';
const group=new Group(),material=new MeshStandardMaterial(),transport=createPublicTransport();
const geo={heightAt:()=>5,roadTerrainAt:()=>5};
const train=addRailwayTrains(group,geo,material),walk=oldTownWalkers(group,geo);
const vessel=addMaritimeTraffic(group,material,{value:.84});
for(const [k,v] of Object.entries({walk,train,vessel}))transport.register(k,v);
const parked={id:'apron',active:true,phase:'parked',x:0,z:0,heading:0,altitude:4};
transport.register('air',createAirTransportProvider({getActiveAircraft:()=>[parked],getTarget:()=>parked,getTimetable:()=>[]}));
assert.equal(transport.getTarget('air','apron'),null);
assert.equal(transport.getVehicles('air').length,0);
const viewer={x:8500,z:-9500};
function sample(t){
  train(t,viewer);walk(t,viewer);vessel(t);
  const items=transport.getVehicles();
  assert.equal(items.filter(item=>item.mode==='walk').length,4);
  for(const item of items){
    const target=transport.getTarget(item.mode,item.id);
    assert(target && Number.isFinite(target.speed));
    assert.equal(target.x,item.x);
  }
  return items;
}
const a=sample(86399),b=sample(86400);
for(const item of a){
  const next=b.find(v=>v.id===item.id);
  if(next)assert(Math.hypot(item.x-next.x,item.z-next.z)<65);
}
assert.deepEqual(a,sample(86399));
const trainStates=new Set(),vessels=new Set();
let first;
for(let t=0;t<=170;t++){
  const rows=sample(t);
  for(const v of rows)if(v.mode==='train'){first??=v;trainStates.add(v.status);}
  else if(v.mode==='vessel')vessels.add(v.label);
}
assert.equal(transport.getTarget('train',first.id),null);
assert.equal(trainStates.size,3);
const clock={day:astronomyDay(new Date('2026-11-27T23:59:59+08:00')),minute:1439.99,rate:1};
advanceCelestialClock(clock,1);
assert.equal(clock.day.localDate,'2026-11-28');
clock.rate=60;
advanceCelestialClock(clock,2);
assert(Math.abs(clock.minute-2-1/150)<.001);
const lane={sample:s=>({x:s,y:0,z:0})};
const model=createCommuteModel([{id:'haicang-out',label:'测试直道',direction:'out',length:2600,bottleneck:1800,lanes:[0,1,2].map(i=>({...lane,i,cap:1800+(i-1)*13,cruise:15.1}))}]);
function get(date){
  model.update(66600,date);
  const {queued,vehicles,arrivalsPerMinute}=model.getSections()[0];
  return {date,queued,vehicles,arrivalsPerMinute};
}
const friday=get('2026-11-27'),saturday=get('2026-11-28');
assert(friday.arrivalsPerMinute>saturday.arrivalsPerMinute && friday.queued>saturday.queued && saturday.vehicles>0);
assert.deepEqual(get('2026-11-27'),friday);
console.log(JSON.stringify({trainStates:[...trainStates],vessels:[...vessels],before:a,after:b,friday,saturday,clock},null,2));
