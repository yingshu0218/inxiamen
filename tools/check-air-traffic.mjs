// Run from the project root. Load the same route JSON modules as Vite.
import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera } from 'three';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { middlewareMode:true, ws:false, hmr: false, watch: null } });
try {
  const { createAirTraffic, formatTrafficTime } = await vite.ssrLoadModule('/src/air-traffic.js');
  const { runway, runwayFrame, airportViews } = await vite.ssrLoadModule('/src/route.js');
  const scene = new Scene(), traffic = createAirTraffic(scene);
  const active = () => traffic.getActiveAircraft();
  const afternoon = 14*3600 + 44*60;
  const samples = [];
  for (const time of [afternoon, afternoon+15, afternoon+73, afternoon+115, afternoon+125, afternoon+280]) {
    traffic.update(time);
    samples.push({ time: formatTrafficTime(time), aircraft: active().map(a => ({
      id:a.id, time:a.scheduledTime, phase:a.phase, route:a.route,
      altitude:+a.altitude.toFixed(2), speed:+a.speed.toFixed(2),
      along:+runwayFrame(a.x,a.z).along.toFixed(1),
    })) });
  }

  // Exercise both a busy arrival bank and the overnight service gap.
  let minActive=Infinity, maxActive=0, maxOccupancy=0;
  const used = new Map();
  for(const centre of [afternoon,86400]) for(let t=centre-540; t<=centre+540; t+=.25) {
    traffic.update(t);
    const planes=active();
    minActive=Math.min(minActive,planes.length);
    maxActive=Math.max(maxActive,planes.length);
    assert.equal(planes.length,traffic.group.children.length);
    assert.equal(new Set(planes.map(p=>p.id)).size,planes.length);
    assert.equal(traffic.getTimetable().filter(row=>row.active).length,planes.length);
    let occupied=0;
    for(const p of planes) {
      const {along,cross}=runwayFrame(p.x,p.z);
      if(along > -22 && along < runway.length+22 && Math.abs(cross)<runway.width/2+21.5 &&
          p.altitude < runway.surfaceHeight+18) {
        occupied++;
        const offset = t - p.scheduledSeconds;
        const bounds = used.get(p.kind) ?? [Infinity,-Infinity];
        used.set(p.kind,[Math.min(bounds[0],offset),Math.max(bounds[1],offset)]);
      }
      assert.equal(traffic.getTarget(p.id),p);
    }
    maxOccupancy=Math.max(maxOccupancy,occupied);
  }
  assert.equal(maxOccupancy,1);
  assert.equal(minActive,0);
  assert(maxActive>=4);
  assert.deepEqual([...used.keys()].sort(),['arrival','departure']);
  traffic.update(86399);
  assert.equal(active().length,0);
  const nextDay=traffic.getTimetable().find(p=>p.day===1);
  assert(nextDay && nextDay.phase==='scheduled');
  traffic.update(86401);
  assert(traffic.getTimetable().some(p=>p.id===nextDay.id));
  const time=nextDay.scheduledSeconds;
  traffic.update(time-1);
  const previous=traffic.getTarget(nextDay.id);
  assert(previous);
  traffic.update(time+1);
  assert.equal(traffic.getTarget(nextDay.id),previous);
  const sample = () => active().map(p=>[p.id,p.x,p.altitude,p.z,p.phase]);
  const frozen = sample();
  traffic.update(time+1);
  assert.deepEqual(sample(),frozen);
  traffic.update(time+1-86400);
  assert.equal(traffic.getTarget(nextDay.id),null);
  assert(active().some(p=>p.flightNumber===nextDay.flightNumber && p.day===0));
  traffic.update(time+1);
  assert.deepEqual(sample(),frozen);

  const cameraSite=airportViews.find(s=>s.id==='gaoqi-runway');
  const camera = new PerspectiveCamera(cameraSite.fov,16/9,.55,82000);
  camera.position.set(cameraSite.view.x,cameraSite.view.y,cameraSite.view.z);
  camera.lookAt(cameraSite.x,cameraSite.focusHeight,cameraSite.z);
  camera.updateMatrixWorld();
  const projected=[];
  for(const offset of [15,20]){
    traffic.update(afternoon+offset);
    const arrival=active().find(p=>p.kind==='arrival' && p.phase==='rollout');
    assert(arrival);
    const mesh=scene.getObjectByName(arrival.id);
    const p=mesh.position.clone().project(camera);
    assert.ok(Math.abs(p.x)<1 && Math.abs(p.y)<1 && Math.abs(p.z)<1);
    projected.push([p.x,p.y].map(x=>+x.toFixed(4)));
  }
  assert.notDeepEqual(...projected);

  // Cover both type-specific fuselages and verify reuse after they leave.
  const pool=traffic.group.children.map(body=>{
    const {airlineId,type}=traffic.getTarget(body.name);
    const gear=body.children[0];
    const bodyTriangles=body.geometry.index.count/3,gearTriangles=gear.geometry.index.count/3;
    assert(bodyTriangles>0 && bodyTriangles<={B738:668,A21N:688}[type]);
    assert(gearTriangles>0 && gearTriangles<=564);
    return {body,gear,airlineId,type,bodyTriangles,gearTriangles};
  });
  assert.deepEqual(new Set(pool.map(p=>p.type)),new Set(['B738','A21N']));
  traffic.update(afternoon+3600);
  for(const {body} of pool)assert.equal(traffic.getTarget(body.name),null);
  traffic.update(afternoon+20);
  for(const {body,gear,airlineId,type} of pool){
    const next=active().find(p=>p.airlineId===airlineId && p.type===type);
    const reused=scene.getObjectByName(next.id);
    assert.notEqual(reused,body);
    assert.equal(reused.geometry,body.geometry);
    assert.equal(reused.children[0].geometry,gear.geometry);
  }
  const budgets=pool.map(({type,bodyTriangles,gearTriangles})=>({type,bodyTriangles,gearTriangles}));
  traffic.dispose();
  assert.equal(scene.children.length,0);
  console.log(JSON.stringify({ samples, minActive,maxActive,maxOccupancy,
    runwayIntervals:Object.fromEntries(used), projected, budgets },null,2));
} finally {
  await vite.close();
}
