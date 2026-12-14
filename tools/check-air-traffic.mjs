// Run from the project root. Load the same route JSON modules as Vite.
import assert from 'node:assert/strict';
import { Scene, PerspectiveCamera } from 'three';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null } });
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

  // Each cycle has identical runway movement. Traverse all six route pairs,
  // including the night boundary. Conservatively reserve the wing span too.
  let minActive=Infinity, maxActive=0, maxOccupancy=0;
  const used = new Map();
  for(let t=86400-540; t<=86400+540; t+=.25) {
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
  assert.ok(minActive>=2);
  traffic.update(86399);
  const nightId=active().find(p=>p.day===0).id, previous=traffic.getTarget(nightId);
  traffic.update(86401);
  assert.equal(traffic.getTarget(nightId),previous);
  const sample = () => active().map(p=>[p.id,p.x,p.altitude,p.z,p.phase]);
  const frozen = sample();
  traffic.update(86401);
  assert.deepEqual(sample(),frozen);
  traffic.update(1);
  assert.equal(traffic.getTarget(nightId),null);
  traffic.update(86401);
  assert.deepEqual(sample(),frozen);

  const cameraSite=airportViews.find(s=>s.id==='gaoqi-runway');
  const camera = new PerspectiveCamera(cameraSite.fov,16/9,.55,82000);
  camera.position.set(cameraSite.view.x,cameraSite.view.y,cameraSite.view.z);
  camera.lookAt(cameraSite.x,cameraSite.focusHeight,cameraSite.z);
  camera.updateMatrixWorld();
  const projected=[];
  for(const offset of [15,20]){
    traffic.update(afternoon+offset);
    const mesh=scene.getObjectByName('traffic/0/MF6589');
    const p=mesh.position.clone().project(camera);
    assert.ok(Math.abs(p.x)<1 && Math.abs(p.y)<1 && Math.abs(p.z)<1);
    projected.push([p.x,p.y].map(x=>+x.toFixed(4)));
  }
  assert.notDeepEqual(...projected);

  const body=traffic.group.children[0], gear=body.children[0];
  const bodyTriangles=body.geometry.index.count/3, gearTriangles=gear.geometry.index.count/3;
  assert.ok(bodyTriangles+gearTriangles<1200);
  const airline = traffic.getTarget(body.name).airlineId, previousGeometry=body.geometry;
  traffic.update(afternoon + 1080 + 20);
  const next=active().find(p=>p.airlineId===airline);
  assert.equal(scene.getObjectByName(next.id).geometry,previousGeometry);
  traffic.dispose();
  assert.equal(scene.children.length,0);
  console.log(JSON.stringify({ samples, minActive,maxActive,maxOccupancy,
    runwayIntervals:Object.fromEntries(used), projected, bodyTriangles,gearTriangles },null,2));
} finally {
  await vite.close();
}
