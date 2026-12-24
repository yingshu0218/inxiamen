// Run from the project root. The flight and terrain modules use Vite JSON imports.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode:true, ws:false, hmr: false, watch: null } });
try {
  const [motion, arrivals, { Flight, angleDifference }, nav, terrain, { gradeAirport }, models] =
    await Promise.all(['airport-flight-motion', 'airliner-arrival', 'flight', 'route', 'geography',
      'airport-layout', 'air-traffic-model'].map(name => vite.ssrLoadModule('/src/' + name + '.js')));
  const { sampleAirportMovement: sample, airportMovementWindow: windows, engageDetachedFlight: detach } = motion;
  const { AirlinerArrival, arrivalStops } = arrivals;
  const { runway, runwayFrame } = nav;
  const readGeo = name => readFileSync('public/geo/' + name);
  const bounds = JSON.parse(readGeo('manifest.json')), fine = JSON.parse(readGeo('xiamen-relief.json'));
  function field(grid, file) {
    const bytes = readGeo(file);
    const heights = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
    gradeAirport(runway, grid, heights);
    return terrain.elevationField(grid, heights, grid.metresPerUnit);
  }
  const coarseHeight = field(bounds, 'terrain.bin'), fineHeight = field(fine, fine.file);
  const covered = terrain.reliefCoverage(fine);
  const heightAt = (x,z) => Math.max(0, (covered(x,z) ? fineHeight : coarseHeight)(x,z));
  const library = models.createTrafficModels();
  const result = { traffic: {}, original787: [], manual: [] };
  const round = n => Number(n.toFixed(3));
  for (const [type, profile] of Object.entries(models.trafficTypes)) {
    result.traffic[type]={};
    const gearHeight=profile.clearance;
    assert(Number.isFinite(gearHeight));
    const movement=(kind,time,out)=>sample(kind,time,out,gearHeight,profile);
    const { body, gear } = library.create('xiamenair',type);
    const { position: vertices } = gear.geometry.attributes;
    const tyreFloor = state => {
      body.rotation.set(state.pitch, -state.heading, -state.bank, 'YXZ');
      body.position.set(state.x, state.altitude, state.z);
      body.updateMatrixWorld(true);
      const m = gear.matrixWorld.elements;
      let low = Infinity;
      for (let i = 0; i < vertices.count; i++)
        low = Math.min(low, m[1]*vertices.getX(i) + m[5]*vertices.getY(i) + m[9]*vertices.getZ(i) + m[13]);
      return low;
    };
    for (const [kind, {start,end}] of Object.entries(windows)) {
      const out = { id: 'same aircraft' }, phases = [];
      let previous, phase, maxTrackError = 0, terrainGap = Infinity, minWheel = Infinity, maxWheel = -Infinity;
      for (let t = start; t <= end; t += .125) {
        assert.equal(movement(kind,t,out), out);
        assert.equal(out.id, 'same aircraft');
        for (const key of ['x','z','altitude','pitch','heading','bank','speed','verticalSpeed','gear']) assert(Number.isFinite(out[key]), key);
        if (phase !== out.phase) {
          phase = out.phase;
          phases.push({ t, phase, speed: round(out.speed), altitude: round(out.altitude) });
        }
        const agl = out.altitude - gearHeight - heightAt(out.x,out.z);
        terrainGap = Math.min(terrainGap, agl);
        assert(agl >= -.11, kind + ' below graded terrain at ' + t);
        if (previous) {
          const dx = out.x - previous.x, dz = out.z - previous.z;
          const step = Math.hypot(dx,dz);
          assert(step <= Math.max(out.speed,previous.speed) * .125 + .16);
          if (step > .001) {
            const error = Math.abs(angleDifference(out.heading, Math.atan2(dx,-dz)));
            maxTrackError = Math.max(error, maxTrackError);
            assert(error < .035, kind + ' heading error at ' + t);
          }
        }
        if (out.grounded && ['rollout','rotation','runway'].includes(out.phase)) {
          const gap = tyreFloor(out) - runway.surfaceHeight;
          minWheel = Math.min(minWheel, gap);
          maxWheel = Math.max(maxWheel, gap);
          assert(gap >= -.01 && gap < .08, kind + ' tyre/pavement gap at ' + t + ': ' + gap);
          assert(Math.abs(runwayFrame(out.x,out.z).cross) < 1);
        }
        previous = { ...out };
      }
      assert.deepEqual(movement(kind,start - 60), movement(kind,start));
      assert.deepEqual(movement(kind,end + 60), movement(kind,end));
      const first = movement(kind,0,{});
      movement(kind,end,out);
      movement(kind,start,out);
      assert.deepEqual(movement(kind,0,{}), first);
      const event = runwayFrame(first.x,first.z);
      assert(event.along > runway.threshold05Offset && event.along < runway.length);
      assert(Math.abs(event.cross) < .01);
      result.traffic[type][kind] = { phases, eventAlong:round(event.along), eventCross:round(event.cross),
        maxTrackErrorDeg:round(maxTrackError * 180/Math.PI), minTerrainGap:round(terrainGap),
        tyreGapRange:[round(minWheel),round(maxWheel)] };
    }
  }
  library.dispose();
  assert.throws(()=>sample('toString',0), RangeError);
  assert.throws(()=>sample('arrival',NaN), RangeError);
  assert(sample('arrival',0).grounded && !sample('arrival',0).noseOnGround && sample('arrival',6).noseOnGround);
  assert(sample('arrival',7).reverseThrust > .9 && sample('arrival',7).spoilers > .9);
  assert(sample('arrival',115).arrived);
  assert(sample('departure',-2).grounded && !sample('departure',-2).noseOnGround);
  assert(!sample('departure',0).grounded && sample('departure',16).gear === 0);
  assert(sample('departure',63).bank > .1 && sample('departure',110).verticalSpeed > 10);

  // Detaching is an operation on the original instance, including when a
  // previous session left a speed multiplier or a non-default segment active.
  for (const stop of arrivalStops) {
    const tracked = new AirlinerArrival(5.36), detached = new AirlinerArrival(5.36);
    for (const f of [tracked,detached]) {
      f.spawnAt(stop.distance);
      f.playback = stop.id === '787-full' ? 4 : 1;
      f.update(.25);
    }
    assert.equal(detach(detached), detached);
    assert.deepEqual(tracked,detached);
    let touchdown = tracked.grounded ? 0 : undefined;
    while (!tracked.arrived && tracked.elapsed < 1600) {
      tracked.update(1/60);
      detached.update(1/60);
      if (touchdown === undefined && tracked.grounded) touchdown = tracked.elapsed;
      if (tracked.phase !== detached.phase) assert.fail('Phase changed after detaching');
    }
    assert(tracked.arrived && detached.arrived);
    assert.deepEqual(tracked,detached);
    assert.equal(detach(detached), detached);
    result.original787.push({ entry:stop.id, playback:tracked.playback, touchdown:round(touchdown), parked:round(tracked.elapsed) });
  }

  const neutral = { throttle:0, pitch:0, roll:0, brake:false }, wind = { x:2,z:1 };
  for (const [name, distance, offset] of [
    ['05 跑道起点', 0, 0], ['沿岛巡航偏航', 27000, 850], ['23 五边', nav.approachDistance + 1200, 0],
  ]) {
    const flight = new Flight({ bounds, heightAt }, {}, 1.33);
    flight.spawnAt(distance);
    if (flight.autopilot) flight.toggleAutopilot();
    if (offset) {
      flight.x += offset;
      flight.heading += .7;
      for (let i = 0; i < 120; i++) flight.update(1/60, { ...neutral, roll:.22, pitch:-.1 }, wind);
    }
    const pose = () => ['x','altitude','z','pitch','heading','bank','speed','elapsed'].map(key=>flight[key]);
    const before = pose();
    assert.equal(detach(flight),flight);
    assert.deepEqual(pose(),before);
    detach(flight);
    assert(flight.autopilot);
    const start = flight.elapsed;
    let contact;
    while (!flight.arrived && flight.elapsed - start < 4600) {
      flight.update(1/60, neutral, wind);
      if (flight.phase === 'rollout' && !contact) contact = { t:round(flight.elapsed-start),
        ...runwayFrame(flight.x,flight.z), heading:flight.heading };
    }
    assert(flight.arrived && contact, name);
    assert(Math.abs(contact.cross) < runway.width/2 && contact.along >= 0 && contact.along <= runway.length);
    assert(Math.abs(angleDifference(contact.heading, runway.heading + Math.PI)) < .2, name + ' touchdown heading');
    assert.equal(detach(flight),flight);
    assert(!flight.autopilot);
    result.manual.push({ entry:name, touchdown:contact.t, parked:round(flight.elapsed-start),
      touchdownAlong:round(contact.along), touchdownCross:round(contact.cross) });
  }
  console.log(JSON.stringify(result,null,2));
} finally { await vite.close(); }
