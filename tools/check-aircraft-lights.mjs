import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { createServer } from 'vite';
import {
  aircraftLightPhase, aircraftLightProfiles as profiles, aircraftLightPulse,
  aircraftLightSector, aircraftLightState, createAircraftLights,
} from '../src/aircraft-lights.js';

const states = {
  descent: { phase: 'descent', grounded: false },
  approach: { phase: 'approach', grounded: false },
  runway: { phase: 'runway', grounded: true },
  rotation: { phase: 'rotation', grounded: true },
  rollout: { phase: 'rollout', grounded: true },
  taxi: { phase: 'taxi', grounded: true },
  parked: { phase: 'parked', grounded: true, arrived: true },
};
const switches = Object.fromEntries(Object.entries(states).map(([phase, flight]) => [phase, aircraftLightState(flight)]));
for (const [phase, state] of Object.entries(switches)) {
  assert.equal(state.position, phase !== 'parked');
  assert.equal(state.beacon, phase !== 'parked');
  assert.equal(state.strobe, !['taxi', 'parked'].includes(phase));
}
const touringStopped = aircraftLightState(states.parked, profiles.touring);
assert.deepEqual(touringStopped, { position: true, beacon: false, strobe: false });
const sectors = Object.fromEntries([
  ['nose', new Vector3(0, 0, -1)], ['port', new Vector3(-1, 0, 0)],
  ['starboard', new Vector3(1, 0, 0)], ['aft', new Vector3(0, 0, 1)],
].map(([name, ray]) => [name, ['port', 'starboard', 'aft'].map(lamp => aircraftLightSector(lamp, ray))]));
assert.deepEqual(sectors.port, [1, 0, 0]);
assert.deepEqual(sectors.starboard, [0, 1, 0]);
assert.deepEqual(sectors.aft, [0, 0, 1]);
assert(sectors.nose[0] > 0 && sectors.nose[1] > 0);

function risingEdges(profile, channel, id) {
  const phase = aircraftLightPhase(id);
  const edges = [];
  let on = false;
  for (let i = 0; i < 60 * 120; i++) {
    const lit = aircraftLightPulse(channel, profile, i / 120, phase) > .4;
    if (lit && !on) edges.push(+(i / 120).toFixed(3));
    on = lit;
  }
  return edges;
}
const timings = {};
for (const [name, profile] of Object.entries(profiles)) {
  timings[name] = {};
  for (const channel of ['beacon', 'strobe']) {
    const edges = risingEdges(profile, channel, 'traffic/0/MF6001');
    assert(edges.length >= 40 && edges.length <= 100);
    assert(edges.slice(2).every((t, i) => Math.abs(t - edges[i + 1] - profile.period[channel]) < .009));
    assert.notEqual(edges[1], risingEdges(profile, channel, 'traffic/0/CZ6003')[1]);
    timings[name][channel] = { sampledPulsesPerMinute: edges.length, firstSeconds: edges.slice(0, 5) };
  }
}

const scene = new Scene(), plane = new Group(), camera = new PerspectiveCamera(50, 16 / 9, .55, 82000);
scene.add(plane);
const batch = createAircraftLights(scene);
const dots = scene.getObjectByName('飞机 · 航行灯与防撞灯');
assert.equal(dots.material.depthTest, true);
assert.equal(dots.material.depthWrite, false);
const phase = aircraftLightPhase('B-7838');
const strobe = (2 - phase - .37) * profiles.dreamliner.period.strobe + .04;
const dark = strobe + .3;
function sample(eye, clock, flight = states.approach, flex = 0, profile = profiles.dreamliner) {
  camera.position.fromArray(eye);
  batch.begin(camera, 900, clock, 1, 1);
  batch.add(plane, profile, flight, phase, flex);
  batch.finish();
  const { position, tint, optics } = dots.geometry.attributes;
  const points = [];
  for (let i = 0; i < dots.geometry.drawRange.count; i++) {
    const row = attr => [attr.getX(i), attr.getY(i), attr.getZ(i)].map(n => +n.toFixed(4));
    points.push({ position: row(position), tint: row(tint), optics: row(optics) });
  }
  return points;
}
const near = sample([-80, 14, -45], strobe);
const far = sample([-5000, 800, -3200], strobe);
assert(near.length > 2 && far.length > 0);
assert.equal(sample([-16500, 50, 0], strobe).length, 0);
assert.equal(sample([-80, 14, -45], strobe, states.parked).length, 0);
assert(!sample([-80, 14, -45], strobe, states.taxi).some(l => l.optics[2] > 3));
const straight = sample([-80, 14, -45], dark).find(l => l.tint[0] === 1);
const bent = sample([-80, 14, -45], dark, states.approach, 1).find(l => l.tint[0] === 1);
assert(Math.abs(bent.position[1] - straight.position[1] - 1.79) < .001);
plane.rotation.set(.12, Math.PI / 2, -.1, 'YXZ');
plane.position.set(16, 45, 75);
const orbit = new Vector3(-80, 14, -45).applyEuler(plane.rotation).add(plane.position);
const rotated = sample(orbit.toArray(), dark).find(l => l.tint[0] === 1);
assert(new Vector3(...rotated.position).distanceTo(new Vector3(...straight.position)
  .applyEuler(plane.rotation).add(plane.position)) < .001);

// Exercise the real dynamic-aircraft renderer against the schedule at normal and accelerated world rates.
const vite = await createServer({ configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode:true, ws:false, hmr: false, watch: null } });
let trafficClock;
try {
  const { createAirTraffic } = await vite.ssrLoadModule('/src/air-traffic.js');
  const { trafficTypes } = await vite.ssrLoadModule('/src/air-traffic-model.js');
  const { runway } = await vite.ssrLoadModule('/src/route.js');
  const traffic = createAirTraffic(scene);
  const base = 22 * 3600 + 135 - 50;
  trafficClock = [1, 60].map(rate => {
    const samples = [];
    for (let i = 0; i < 120; i++) {
      const wall = 1 + i / 60;
      traffic.update(base + i / 60 * rate, null, rate);
      const current = [];
      traffic.addLights({ add(body, profile, state, offset) {
        assert(Number.isFinite(body.position.x));
        assert.equal(profile.span, trafficTypes[state.type].span);
        assert.equal(profile.span, 35.8);
        current.push({ id: state.id, phase: state.phase, offset,
          simulatedSeconds: +state.elapsed.toFixed(4),
          beacon: +aircraftLightPulse('beacon', profile, wall, offset).toFixed(3),
          strobe: +aircraftLightPulse('strobe', profile, wall, offset).toFixed(3) });
      } });
      assert.equal(current.length, traffic.activeCount);
      assert(runway.heading > 0);
      samples.push(current);
    }
    return samples;
  });
  let matched = 0;
  for (const [i, rows] of trafficClock[0].entries()) {
    for (const row of rows) {
      const accelerated = trafficClock[1][i].find(other => other.id === row.id);
      if (!accelerated) continue;
      assert.equal(accelerated.strobe, row.strobe);
      assert.equal(accelerated.beacon, row.beacon);
      matched++;
    }
  }
  assert(matched > 100);
  traffic.dispose();
  trafficClock = { matchedAircraftSamplesAt1And60: matched };
} finally { await vite.close(); }

console.log(JSON.stringify({ switches, touringStopped, sectors, timings, nightNearLampCount: near.length,
  nightFarLampCount: far.length, depthTestEnabled: dots.material.depthTest, trafficClock }, null, 2));
