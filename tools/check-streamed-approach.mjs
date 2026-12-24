// Replay the real 787 flight and its camera without competing with the browser GPU acceptance.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openWorld } from './streaming-headless-world.mjs';

const root = resolve(process.argv[2] || '.');
// The fixed-step run needs no historical capture. Preserve the recorded CLI.
const recorded = process.argv[5] === 'recorded';
if (!process.argv[3] || (process.argv[5] && !recorded) || process.argv.length>6)
  throw Error('Expected root report.json or root capture.json report.json [recorded]');
const reportPath = resolve(process.argv[4] ?? process.argv[3]);
if (existsSync(reportPath)) throw Error('Choose a new report path, refusing to overwrite '+reportPath);
const {load, geo, scenery, three, close} = await openWorld(root);
const round = n => Number(n.toFixed(3));
const distribution = values => {
  const sorted = values.slice().sort((a,b) => a-b);
  return {median: round(sorted[Math.floor(sorted.length/2)]), p95: round(sorted[Math.floor(sorted.length*.95)]), max: round(sorted.at(-1))};
};
try {
  const [{AirlinerArrival, arrivalStops}, {FlightCamera}] = await Promise.all(
    ['airliner-arrival', 'view'].map(name => load('src/' + name + '.js')));
  // Exact Dreamliner camera transform and wheel clearance; skip rendering the GLB.
  const aircraft = {group: new three.Group(), windowAnchor: new three.Vector3(2.89,1.05,17.7), chaseScale: 5.8, setCameraMode(){}};
  const camera = new three.PerspectiveCamera(55,960/540,.55,65000);
  const rig = new FlightCamera(camera, aircraft, geo, {addEventListener(){}}, scenery.obstacleHeight);
  const flight = new AirlinerArrival(5.36);
  flight.spawnAt(arrivalStops.find(stop => stop.id === '787-final').distance);
  const requests = [], frames = [], samples = [];
  const read = globalThis.fetch;
  globalThis.fetch = (url, opts) => {
    requests.push({flightSeconds:round(flight.elapsed), url:String(url)});
    return read(url, opts);
  };
  const deltas = [];
  // Captures can omit frames. Subdivide observed flight-clock differences at the normal 130 ms clamp.
  if (recorded) {
    const source = JSON.parse(readFileSync(resolve(process.argv[3]), 'utf8')).cameras.right;
    const trace = [source.origin, source.before, ...source.stats.frames, source.end];
    let previous = 0;
    for (const event of trace) {
      let remainder = event.flightSeconds - previous;
      if (remainder < -1e-6) throw Error('Out-of-order trace');
      while (remainder > 1e-7) {
        const dt = Math.min(.13,remainder);
        deltas.push(dt);
        remainder -= dt;
      }
      previous = event.flightSeconds;
    }
  }
  let i = 0, milestone = 0;
  while (flight.elapsed < 32) {
    const dt = deltas[i++] ?? 1/60, start = performance.now();
    if (rig.mode !== 'rightWindow' && flight.elapsed >= .26) rig.setMode('rightWindow', flight);
    const n = Math.ceil(dt/(1/60));
    for (let j=0; j<n; j++) flight.update(dt/n);
    aircraft.group.position.set(flight.x,flight.altitude,flight.z);
    aircraft.group.rotation.set(flight.pitch,-flight.heading,-flight.bank,'YXZ');
    rig.update(flight);
    const local = 884*60 + 3*flight.elapsed;
    const sceneStart = performance.now();
    scenery.update(dt,flight.elapsed,0,aircraft.group.position,local/60,local,null,'2026-11-27');
    const viewStart = performance.now();
    scenery.updateView(dt,camera,540);
    const viewEnd = performance.now();
    await new Promise(resolve => setImmediate(resolve));
    const end = performance.now(), stats = scenery.streaming.stats();
    frames.push({time:flight.elapsed,total:end-start,flight:sceneStart-start,traffic:viewStart-sceneStart,view:viewEnd-viewStart,async:end-viewEnd});
    if (flight.elapsed + .00001 >= milestone) {
      samples.push({t:round(flight.elapsed), x:round(flight.x),z:round(flight.z), altitude:round(flight.altitude),
        progress:round(flight.progress),phase:flight.phase,levels:stats.levels,started:stats.started,attached:stats.attached,
        evicted:stats.evicted,pending:stats.pending,ready:stats.ready,queued:stats.queued,bytes:stats.bytes});
      milestone += 1;
    }
  }
  const metrics = rows => Object.fromEntries(['total','flight','traffic','view','async'].map(key => [key,distribution(rows.map(frame=>frame[key]))]));
  const window = frames.filter(frame => frame.time >= 23 && frame.time <= 25);
  const worst = window.slice().sort((a,b) => b.total-a.total).slice(0,3);
  const result = {mode:recorded?'captured flight-clock intervals then 60 Hz':'fixed 60 Hz', resolution:[960,540],
    frames:frames.length,intervalsFromCapture:deltas.length,flightSeconds:round(flight.elapsed),flightAdvanced:samples.every((row,i)=>!i || row.progress>samples[i-1].progress),
    cpuWallMs:metrics(frames),seconds23to25:{frames:window.length,cpuWallMs:metrics(window),mostExpensive:worst,
      requests:requests.filter(r=>r.flightSeconds>=23&&r.flightSeconds<=25)},samples,requests:requests.length,
    renderer:'no WebGL, textures, atmosphere, aircraft mesh animations, or GPU uploads; actual flight, view rig, city scenery, local traffic and streaming'};
  assert.equal(scenery.streaming.stats().errors,0);
  assert.equal(rig.mode,'rightWindow');
  assert(result.flightAdvanced && result.flightSeconds>=32 && frames.every(f=>Number.isFinite(f.total)));
  writeFileSync(reportPath,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({mode:result.mode,frames:result.frames,time:result.flightSeconds,window:result.seconds23to25.cpuWallMs,requests:result.seconds23to25.requests.length}));
} finally {
  scenery.dispose();
  await close();
}
