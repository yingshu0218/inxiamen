// Verify the scene circuit against the same surface & obstacle queries used in flight.
import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';

const w = await openWorld('.', true, {packed:true});
try {
  const {scene, geo, scenery, three, load} = w;
  const {helicopterLength, helicopterPeriod, sampleHelicopter} = await load('src/helicopter-route.js');
  const {createHelicopter, helicopterViews} = await load('src/helicopter.js');
  const {FlightCamera} = await load('src/view.js');
  const {routePoint, routeLength} = await load('src/route.js');
  const {AirlinerArrival} = await load('src/airliner-arrival.js');
  const {createPublicTransport, createAirTransportProvider} = await load('src/public-transport.js');
  const heli = createHelicopter(scene);
  const transport = createPublicTransport();
  const traffic = {getActiveAircraft:()=>[], getTimetable:()=>[], getTarget:()=>null};
  transport.register('air', createAirTransportProvider(traffic, heli));
  assert.deepEqual(transport.getTimetable('air'), []);
  assert.equal(transport.getVehicles('air').length, 1);
  const target = () => transport.getTarget('air','helicopter');
  const main = heli.group.getObjectByName('主旋翼'), tail = heli.group.getObjectByName('尾桨');
  const start = target();
  assert(start.rotorcraft && start.followable && start.track.length > 200);
  assert.deepEqual(start.track[0], start.track.at(-1));
  heli.update(1/60);
  assert(main.rotation.y > .5 && tail.rotation.x > main.rotation.y * 4);
  const rotor = main.rotation.y;
  heli.update(1/60);
  assert.equal(main.rotation.y, rotor);
  assert.notEqual(target().x, start.x);
  assert.deepEqual(sampleHelicopter(0), sampleHelicopter(helicopterPeriod));
  const v = new three.Vector3();
  const camera = new three.PerspectiveCamera(50, 1, .5, 82000);
  const rig = new FlightCamera(camera, {rotorcraft:true,setCameraMode(){}}, geo, {addEventListener(){}}, scenery.obstacleHeight);
  const checks = [];
  const floor = (x,z) => Math.max(geo.heightAt(x,z), scenery.obstacleHeight(x,z));
  // Include the full rotor disk, even when a blade is between axes.
  const envelope = [[0,-1.42,0],[0,2.45,7.57],[0,0,-3.25],[0,.77,8.03]];
  for (let i=0; i<32; i++) {
    const a = i*Math.PI/16;
    envelope.push([5.46*Math.cos(a),2.05,5.46*Math.sin(a)-.18]);
  }
  for (const aspect of [16/9, 1.54, 4/3, 1, 390/844]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    for (const mode of helicopterViews) {
      let frame = 0, minEye = Infinity;
      rig.setMode(mode, start);
      for (let t = 0; t < helicopterPeriod; t += .75) {
        heli.update(t);
        const f = target();
        rig.update(f);
        camera.updateMatrixWorld();
        heli.detail(camera.position, mode === 'nose');
        assert.equal(heli.group.visible, mode !== 'nose');
        const {x,y,z} = camera.position;
        minEye = Math.min(minEye, y - floor(x,z));
        if (mode === 'nose') {
          camera.getWorldDirection(v);
          assert(v.x*Math.sin(f.heading) - v.z*Math.cos(f.heading) > .95);
        } else {
          for (const p of envelope) {
            v.set(...p).applyQuaternion(heli.group.quaternion).add(heli.group.position).project(camera);
            assert(Math.abs(v.z) < 1);
            frame = Math.max(frame,Math.abs(v.x), Math.abs(v.y));
          }
        }
      }
      assert(frame < .96 && minEye > 25, JSON.stringify({mode,aspect,frame,minEye}));
      checks.push({mode, aspect:+aspect.toFixed(2), frame:+frame.toFixed(3), minEye:+minEye.toFixed(1)});
    }
  }
  heli.detail(v.set(0,20000,0), false);
  assert(!heli.group.visible);
  heli.dispose();
  assert(!heli.group.parent);

  // Compare paths at independent phases, including each pass over the strait.
  const cells = new Map();
  const cell = x => Math.floor(x / 125);
  const key = (x,z) => x + ',' + z;
  const steps = Math.ceil(helicopterLength/1.5);
  const dt = helicopterPeriod/steps;
  let lo=Infinity, hi=0, clearance=Infinity, maxBank=0, maxClimb=0;
  let last = sampleHelicopter(-dt);
  const locations = new Set();
  for (let i=0; i<steps; i++) {
    const f = sampleHelicopter(i*dt);
    locations.add(f.place);
    const {x,z,altitude:y} = f;
    const speed = Math.hypot(x-last.x, z-last.z, y-last.altitude)/dt;
    assert(Math.abs(speed-29)<.12);
    assert(Math.cos(f.chaseYaw-last.chaseYaw)>.9999);
    assert(Math.cos(f.heading-last.heading)>.9999 && Math.abs(f.bank-last.bank)<.01);
    last = f;
    maxBank=Math.max(maxBank, Math.abs(f.bank)*180/Math.PI);
    maxClimb=Math.max(maxClimb, Math.abs(f.verticalSpeed));
    hi=Math.max(hi,y);
    lo=Math.min(lo,y);
    for(let dx=-9; dx<=9; dx+=1.5) for(let dz=-9; dz<=9; dz+=1.5)
      clearance=Math.min(clearance, y-floor(x+dx,z+dz));
    const k = key(cell(x),cell(z));
    if(!cells.has(k)) cells.set(k,[]);
    cells.get(k).push(f);
  }
  assert(lo>=75 && hi<210 && clearance>=35 && maxBank<22 && maxClimb<3.5,
    JSON.stringify({lo,hi,clearance,maxBank,maxClimb}));
  for (const place of ['鼓浪屿','鹭江','沙坡尾','演武大桥','厦大白城','曾厝垵','内厝澳']) assert(locations.has(place), place);
  function separation(x,y,z) {
    let gap=125;
    for(let i=cell(x)-1; i<=cell(x)+1; i++) for(let j=cell(z)-1; j<=cell(z)+1; j++){
      for(const p of cells.get(key(i,j)) ?? []) gap=Math.min(gap, Math.hypot(p.x-x,p.altitude-y,p.z-z));
    }
    return gap;
  }
  let closest=125;
  for(let d=0; d<routeLength; d+=3){
    const {x,y,z}=routePoint(d);
    closest=Math.min(closest,separation(x,y,z));
  }
  assert(closest>45, 'touring plane route '+closest);
  const jet=new AirlinerArrival(5);
  jet.spawnAt(0);
  while(!jet.arrived){
    assert(separation(jet.x,jet.altitude,jet.z)>=125, 'arrival track');
    jet.update(.1);
  }
  console.log(JSON.stringify({metres:helicopterLength, seconds:helicopterPeriod, lo, hi, maxBank,
    maxClimb, clearance, samples:steps*169, closest, places:[...locations], checks},null,2));
} finally {
  w.scenery.dispose();
  await w.close();
}
