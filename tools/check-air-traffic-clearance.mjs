import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createServer } from 'vite';

const vite = await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true, ws:false, hmr:false,watch:null}});
try {
  const {createAirTraffic,formatTrafficTime} = await vite.ssrLoadModule('/src/air-traffic.js');
  const {Flight} = await vite.ssrLoadModule('/src/flight.js');
  const {AirlinerArrival,arrivalStops} = await vite.ssrLoadModule('/src/airliner-arrival.js');
  const {runway,runwayFrame,stations} = await vite.ssrLoadModule('/src/route.js');
  const traffic=createAirTraffic(new Scene());
  const local=14*3600+44*60;
  const light=new Flight({heightAt:()=>runway.surfaceHeight},{},1.2);
  const update=(offset,primary,rate=3)=>traffic.update(local+offset,primary,rate);
  const board=num=>traffic.getTimetable().find(row=>row.flightNumber===num);
  const evidence={};
  update(73,light);
  assert.equal(board('MF6590').phase,'holding');
  const id=board('MF6590').id;
  assert.equal(traffic.getTarget(id),null);
  evidence.parkedLight={time:formatTrafficTime(local+73),id,status:board('MF6590').status};
  update(84,light);
  assert.equal(board('MF6590').phase,'holding');
  light.spawnAt(stations.find(s=>s.id==='wuyuan').distance);
  update(84,light);
  assert.equal(traffic.getTarget(id).speed,0);
  update(126,light);
  assert.equal(traffic.getTarget(id).phase,'climb');
  evidence.briefHold={id,planned:board('MF6590').scheduledTime,
    effective:formatTrafficTime(board('MF6590').effectiveSeconds),status:board('MF6590').status};
  traffic.resetClearances();
  light.reset();
  update(73,light);update(124,light);
  assert.equal(board('MF6590').phase,'cancelled');
  assert.equal(traffic.getTarget(id),null);
  // The host may hold the sunlight clock even as the primary flight moves.
  traffic.resetClearances();
  light.spawnAt(stations.find(s=>s.id==='wuyuan').distance);
  update(73,light,0);
  assert.ok(traffic.getTarget(id));
  light.reset();update(73,light,0);
  assert.equal(traffic.getTarget(id),null);

  const jet=new AirlinerArrival(5.36);
  jet.spawnAt(arrivalStops.find(stop => stop.id === '787-short').distance);
  traffic.resetClearances();
  const seen=new Set();
  let runwayConflicts=0,minParkedSeparation=Infinity,previous;
  function onStrip(p) {
    const {along,cross}=runwayFrame(p.x,p.z);
    return along >= -22 && along <= runway.length+22 && Math.abs(cross)<=44 &&
      p.altitude < runway.surfaceHeight+18;
  }
  for(let tick=0; tick<=60*410; tick++) {
    if(tick) jet.update(1/60);
    const offset=tick/20;
    update(offset,jet);
    const active=traffic.getActiveAircraft();
    if(onStrip(jet)) runwayConflicts+=active.filter(onStrip).length;
    if(jet.arrived) for(const p of active)
      minParkedSeparation=Math.min(minParkedSeparation,Math.hypot(p.x-jet.x,p.z-jet.z,p.altitude-jet.altitude));
    if(tick===294*20) {
      const diverted=traffic.getTimetable().find(row=>row.kind==='arrival' && row.phase==='diverted');
      assert(diverted,'conflicting arrival diverts for the primary 787');
      assert.equal(traffic.getTarget(diverted.id),null);
      evidence.primary787={time:formatTrafficTime(local+offset),primaryPhase:jet.phase,
        primaryOnStrip:onStrip(jet),flight:diverted.flightNumber,status:diverted.status};
    }
    const p=active.find(p=>p.flightNumber==='CZ6597');
    if(p) {seen.add(p.phase);previous={time:formatTrafficTime(local+offset),
      cross:+runwayFrame(p.x,p.z).cross.toFixed(1),primaryPhase:jet.phase};}
    if (tick===15*20 || tick===115*20) {
      const num=tick===15*20?'MF6589':'MF6590';
      assert.equal(board(num).phase,tick===15*20?'rollout':'climb');
    }
  }
  assert.equal(runwayConflicts,0);
  assert.equal(evidence.primary787.primaryOnStrip,true);
  assert.ok(Number.isFinite(minParkedSeparation) && minParkedSeparation>120);
  assert.ok(seen.has('taxi')&&!seen.has('parked'));
  evidence.CZ6597LastSeen=previous;
  evidence.minParkedSeparationMetres=+minParkedSeparation.toFixed(1);
  evidence.combinedRunwayConflicts=runwayConflicts;
  // Catch up along the common path outside the runway occupancy window,
  // including the original conflict on the connector after exit.
  for (const [entry, minute, rate] of [['787', 884, 12], ['787-full', 1130, 3]]) {
    traffic.resetClearances();
    jet.spawnAt(arrivalStops.find(stop => stop.id === entry).distance);
    let minimum = Infinity;
    for (let i = 0; !jet.arrived && i <= 9000; i++) {
      traffic.update(minute*60 + i/10 * rate, jet, rate);
      for (const p of traffic.getActiveAircraft()) {
        assert(!(onStrip(jet) && onStrip(p)));
        minimum = Math.min(minimum, Math.hypot(p.x-jet.x, p.z-jet.z, p.altitude-jet.altitude));
      }
      for (let j = 0; j < 6; j++) jet.update(1/60);
    }
    assert(jet.arrived && minimum >= 135 && Number.isFinite(minimum), entry + ' ' + minimum);
    evidence[entry] = { minute, rate, minimum };
  }
  traffic.dispose();
  console.log(JSON.stringify(evidence,null,2));
} finally { await vite.close(); }
