// Offline acceptance. Run from the repo root; the app and this check build the
// same directed circuits and use the same local-second traffic clock.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { Group, MeshBasicMaterial } from 'three';
import { roadCircuits } from '../src/road-traffic-routes.js';
import { createRoadModel } from '../src/road-traffic-model.js';
import { createRoadTraffic } from '../src/road-traffic.js';
import { createPublicTransport } from '../src/public-transport.js';

const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
let geo;
try {
  const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  geo=loadMainlandRoadGeography();
} finally {await vite.close();}
const roads=roadCircuits(geo),model=createRoadModel(roads);
const registry=createPublicTransport();
for(const mode of ['bus','taxi'])registry.register(mode,model[mode]);
const start=14*3600+44*60, duration=2100, step=.25;
model.update(start);
assert.equal(registry.getVehicles('bus').length,6);
assert.equal(registry.getVehicles('taxi').length,6);
assert.equal(registry.getTimetable('taxi').length,0);
assert.equal(registry.getTimetable('bus').length,6);
assert.equal(model.getAll().length,144);
assert.equal(new Set(model.getAll().map(v=>v.id)).size,144);
assert.equal(registry.getTarget('taxi','bus:29:01'),null);
const previous=new Map(),travel=new Map(),dwells=new Map(),phases=new Set();
const witnesses=['bus:29:01','bus:30:01','bus:58:01','taxi:hubin:01'];
const samples=Object.fromEntries(witnesses.map(id=>[id,[]]));
const junctionEntries={},signalHolds={};
let maximumStep=0,clearanceTests=0;
// Separating-axis test of the two actual vehicle footprints in the XZ plane.
function intersects(a,b) {
  const dx=a.x-b.x,dz=a.z-b.z;
  if(Math.abs(dx)>12 || Math.abs(dz)>12 || Math.abs(a.altitude-b.altitude)>3.5)return false;
  clearanceTests++;
  for(const h of [a.heading,b.heading,a.heading+Math.PI/2,b.heading+Math.PI/2]) {
    const extent=v=>(v.mode==='bus'?5.47:2.28)*Math.abs(Math.cos(h-v.heading))+
      (v.mode==='bus'?1.31:.92)*Math.abs(Math.sin(h-v.heading));
    if(Math.abs(dx*Math.sin(h)-dz*Math.cos(h))>extent(a)+extent(b)) return false;
  }
  return true;
}
for(let now=start;now<=start+duration;now+=step) {
  model.update(now);
  const rows=model.getAll(), junctions=new Set();
  for(const [i,v] of rows.entries()) {
    assert([v.x,v.z,v.altitude,v.speed,v.heading,v.pitch].every(Number.isFinite),v.id);
    const p=previous.get(v.id);
    if(v.junction) {
      assert(!junctions.has(v.junction),'conflicting grant '+v.junction);
      junctions.add(v.junction);
      if(p?.junction!==v.junction)junctionEntries[v.junction]=(junctionEntries[v.junction]??0)+1;
    }
    if(v.phase==='signal' && p?.phase!=='signal')signalHolds[v.corridor]=(signalHolds[v.corridor]??0)+1;
    if(p) {
      const moved=Math.hypot(v.x-p.x,v.z-p.z);
      assert(moved<14.6*step,'position jump '+v.id);
      maximumStep=Math.max(maximumStep,moved);
      travel.set(v.id,(travel.get(v.id)??0)+moved);
      if(p.phase!==v.phase && (p.phase==='dwell' || v.phase==='dwell')) {
        if(v.phase==='dwell'){
          if(!dwells.has(v.id))dwells.set(v.id,[]);
          dwells.get(v.id).push(v.nextStop);
        }
        if(samples[v.id]?.length<6)samples[v.id].push({
          elapsed:now-start,phase:v.phase==='dwell'?'arrival':'departure',
          stop:v.phase==='dwell'?v.nextStop:p.nextStop,x:+v.x.toFixed(1),z:+v.z.toFixed(1)
        });
      }
    }
    for(let j=i+1;j<rows.length;j++)assert(!intersects(v,rows[j]),'overlap '+v.id+' / '+rows[j].id+' @'+now);
    phases.add(v.phase);
    previous.set(v.id,v);
  }
}
assert(Math.min(...travel.values())>1500,'blocked vehicle');
for(const id of witnesses)assert(dwells.get(id)?.length>=4,'missing stops '+id);
assert.deepEqual(dwells.get('bus:29:01').slice(0,5),['珍珠湾','小白鹭艺术中心','曾厝垵','曾山','溪头下']);
assert.deepEqual(dwells.get('bus:30:01').slice(0,3),['龙山桥','卧龙西路口','卧龙晓城']);
assert.deepEqual(dwells.get('bus:58:01').slice(0,2),['广电中心','南湖公园东门']);
assert(dwells.get('taxi:hubin:01').some(s=>s.includes('上客')));
assert(dwells.get('taxi:hubin:01').some(s=>s.includes('落客')));
for(const phase of ['following','signal','dwell','approach'])assert(phases.has(phase));
// Each neighbouring departure phase traverses both Wenxing reversals many
// times. Check every physics tick, including entry and departure tangents.
const wenxing=roads.find(r=>r.key==='east');
const adjacentTrips=[];
for(const initial of [start-60,start+60]) {
  const run=createRoadModel([wenxing]), completed=new Map(), last=new Map();
  // The revised centreline has two additional tight bends on the return
  // leg. Check every actual reservation, including the two original U-turns.
  assert(wenxing.singleVehicleTurns.length >= 2);
  const counters=wenxing.singleVehicleTurns.map(()=>0);
  for(let t=initial;t<=initial+duration;t+=.125) {
    run.update(t);
    const cars=run.getAll();
    for(const [i,car] of cars.entries()) {
      for(let j=i+1;j<cars.length;j++)
        assert(!intersects(car,cars[j]),'Wenxing overlap '+car.id+' / '+cars[j].id+' @'+t);
      const from=last.get(car.id);
      if(from!==undefined){
        for(const [j,zone] of wenxing.singleVehicleTurns.entries()){
          const exit=(zone.entry+zone.length)%wenxing.path.length;
          const delta=(car.station-from+wenxing.path.length)%wenxing.path.length;
          const ahead=(exit-from+wenxing.path.length)%wenxing.path.length;
          if(ahead>0 && ahead<=delta) counters[j]++;
        }
        if(car.station<from)completed.set(car.id,(completed.get(car.id)??0)+1);
      }
      last.set(car.id,car.station);
    }
    for(const zone of wenxing.singleVehicleTurns) {
      const inside=cars.filter(car=>(car.station-zone.entry+wenxing.path.length)%wenxing.path.length<zone.length);
      assert(inside.length<=1,'Wenxing turn occupied twice @'+t);
    }
  }
  assert.equal(completed.size,17,'Wenxing car stranded');
  assert(counters.every(count=>count>=completed.size),'missing turn exits');
  adjacentTrips.push({initial,duration,step:.125,turnExits:counters,minLaps:Math.min(...completed.values())});
}
const slower=createRoadModel(roads),faster=createRoadModel(roads);
slower.update(start);faster.update(start);
for(let i=1;i<=120;i++)slower.update(start+i/2);
for(let i=1;i<=1800;i++)faster.update(start+i/30);
assert.deepEqual(slower.getAll(),faster.getAll(),'camera frame rate changed the traffic');
const group=new Group(),render=createRoadTraffic(group,geo,new MeshBasicMaterial());
render.update(start);
const pools=group.children.filter(m=>m.isInstancedMesh);
assert.equal(pools.length,5);
assert.equal(pools.reduce((sum,m)=>sum+m.count,0),144);
render.update(start,{x:1e6,z:1e6});
assert(pools.every(m=>m.count===0));
assert.deepEqual(render.bus.getTarget('bus:29:01'),render.getTarget('bus:29:01'));
render.update(86399);
const before=render.getTarget('taxi:hubin:01');
render.update(86401);
const after=render.getTarget(before.id);
assert(Math.hypot(after.x-before.x,after.z-before.z)<27);
console.log(JSON.stringify({start,duration,step,vehicles:model.getAll().length,
  circuits:roads.map(r=>({road:r.street,lengthMetres:Math.round(r.path.length),vehicles:model.getAll().filter(v=>v.corridor===r.key).length,
    platforms:r.stops.length})),
  adjacentTrips,junctionEntries,signalHolds,conflictingGrants:0,clearanceTests,overlaps:0,maxStepMetres:+maximumStep.toFixed(2),minTravelMetres:Math.round(Math.min(...travel.values())),
  phases:[...phases],samples},null,2));
