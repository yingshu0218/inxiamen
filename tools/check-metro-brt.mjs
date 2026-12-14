// Run from the repo root. Exercises both registered modes without opening a GPU window.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { Group, MeshBasicMaterial, Vector3 } from 'three';
import { createPublicTransport } from '../src/public-transport.js';
import { createMetroProvider, metroOneService, metroMapCoverage } from '../src/metro-one.js';
import { metroBridgeAlignment, buildGaoji } from '../src/landmark-north-crossings.js';
import { brtService, addBrtTraffic } from '../src/brt-traffic.js';
import { brtVehicleFactory } from '../src/brt-vehicle.js';
import { brtLinks, brtRoadHeight, brtStops } from '../src/brt-layout.js';
import { MeshBatch, LampBatch, ObstacleIndex } from '../src/scenery-mesh.js';

const vite = await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,watch:null}});
let geo;
try {
  const { loadMainlandRoadGeography } = await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  geo = loadMainlandRoadGeography();
} finally { await vite.close(); }
geo.bounds = JSON.parse(readFileSync('public/geo/manifest.json'));
const crossing = metroBridgeAlignment(geo), metro = metroOneService(geo,crossing);
const brt = brtService(geo,brtLinks.qianpu);
const round = n => Math.round(n*1000)/1000;
const report = {};
for (const [mode,line,expected] of [['metro',metro,24],['brt',brt,14]]) {
  const positions = new Set(), phases = new Set(), state = {};
  let previous = 0, frames = 0;
  for (let t=0; t<line.period; t+=.25) {
    line.at(t,state);
    assert.ok(Number.isFinite(state.s) && state.s>=previous-.000001);
    assert.ok(state.nextStop && state.speed>=-.00001 && state.secondsToDeparture>=-.000001);
    assert.ok(state.opening>=0 && state.opening<=1);
    if (state.opening>0) assert.equal(state.speed,0);
    if (state.station) positions.add(state.station);
    phases.add(state.phase);
    previous=state.s; frames++;
  }
  assert.equal(positions.size,expected);
  assert.equal(phases.size,6);
  report[mode] = {stops:[...positions],phases:[...phases],sampledFrames:frames,period:line.period,fleet:line.fleet};
}
const geometry = new MeshBatch(), lamps = new LampBatch();
buildGaoji(geometry,geo,lamps,new ObstacleIndex());
for (const values of [geometry.positions,geometry.normals,geometry.uvs,geometry.surfaces]) assert(values.every(Number.isFinite));
report.crossingVertices = geometry.positions.length/3;

const material = new MeshBasicMaterial(), trains = new Group(), buses = new Group();
const trainProvider = createMetroProvider(trains,geo,crossing,material);
// Canvas is needed only to paint the destination sign; the bus bodies and moving
// leaves below are the production Three.js meshes.
globalThis.document = {createElement:() => ({getContext:()=>({fillRect(){},fillText(){}})})};
const factory = brtVehicleFactory(material);
const busProvider = addBrtTraffic(buses,geo,factory);
const registry = createPublicTransport();
registry.register('metro',trainProvider);
registry.register('brt',busProvider);
const atStop = metro.stops[13].s, station = metro.sample(atStop,1);
const arrival = metro.departures.get('集美学村');
const before = registry.getVehicles('metro');
assert.equal(before.length,0);
const verifyDoors = (at, opening) => {
  trainProvider.update(at,station);
  const target = registry.getTarget('metro','metro-1-1');
  const train = trains.children.find(g=>g.visible && g.name===target.id);
  assert.equal(train.children.length,6);
  for (const car of train.children) {
    assert(car.visible);
    const [closed,opened] = car.children;
    assert.equal(opened.visible,opening>.001);
    assert.equal(closed.visible,!opened.visible);
    assert(Math.abs(opened.children[1].position.x+.62*opening)<1e-7);
    assert(Math.abs(opened.children[2].position.x-.62*opening)<1e-7);
  }
  return target;
};
const jimei = verifyDoors(arrival+2,1);
assert.equal(jimei.station,'集美学村');
assert.equal(jimei.nextStop,'园博苑');
verifyDoors(arrival+21.64,.5);
assert(verifyDoors(arrival+24,0).speed>0);
const gaot = metro.departures.get('高崎')+2, underground = metro.sample(metro.stops[12].s,1);
trainProvider.update(gaot,underground);
const gaoqi = registry.getTarget('metro','metro-1-1');
assert.equal(gaoqi.underground,true);
assert(gaoqi.altitude+3.86<geo.heightAt(gaoqi.x,gaoqi.z));
assert(!trains.children.some(g=>g.visible && g.name===gaoqi.id));
trainProvider.update(metro.departures.get('岩内')+2,station);
assert.equal(registry.getTarget('metro','metro-1-1'),null);
assert(registry.getTimetable('metro').some(r=>r.id==='metro-1-1' && r.station==='岩内'));

const probe = new Vector3();
const stationErrors = [];
for (const dwell of brt.stops) {
  const stop = brtStops.find(s=>s.id===dwell.station), link=stop.link;
  const side = link.oneWay || dwell.s < brt.returnAt ? 1 : -1;
  const platform = stop.boarding.find(p=>p.side===side);
  brt.sample(dwell.s,probe);
  const onRoad = link.path.nearest(probe.x,probe.z);
  const error = Math.abs(probe.y-brtRoadHeight(geo,link,platform.centre)-.035);
  assert(error<.002);
  const gap = platform.inner-Math.abs(onRoad.side)-1.282;
  assert(gap>=0 && gap<.7,stop.id+' bus-platform gap '+gap);
  stationErrors.push({station:stop.name,side,gap:round(gap),heightError:round(error)});
}
report.brtPlatformMeasurements = stationErrors;
const wenzao=brtStops.find(s=>s.id==='wenzao').link.path.sample(brtStops.find(s=>s.id==='wenzao').s);
const night=20.5*3600;
busProvider.update(night,wenzao);
const stoppedBus = registry.getVehicles('brt').find(v=>v.station==='文灶' && v.opening===1);
assert(stoppedBus);
const bus = buses.getObjectByName(stoppedBus.id);
assert(bus?.visible && bus.children[0].visible);
const busPose = bus.children[0].position.clone();
assert(Math.hypot(busPose.x-stoppedBus.x,busPose.z-stoppedBus.z)<5);
const leaves=bus.children[0].children.filter(child=>child.position.z>1.32 && child.position.y===0);
assert(leaves.length>=4);
busProvider.update(night+8,wenzao);
assert.equal(registry.getTarget('brt',stoppedBus.id).opening,0);
assert(leaves.every(leaf=>Math.abs(leaf.position.z-1.264)<1e-8));

const noon=14*3600+44*60, far={x:17000,z:15000};
trainProvider.update(noon,station);
const frame1444 = registry.getVehicles('metro');
const elevated1444 = frame1444.find(row=>row.level==='elevated' &&
  trains.children.some(g=>g.visible && g.name===row.id && g.children.every(c=>c.visible)));
const buried1444 = frame1444.find(row=>row.viewKind==='surface-trace' && row.station);
assert(elevated1444 && buried1444);
const liveTrain = trains.children.find(g=>g.visible && g.name===elevated1444.id);
const centre = new Vector3().addVectors(liveTrain.children[2].position,liveTrain.children[3].position).multiplyScalar(.5);
const error = centre.distanceTo(new Vector3(elevated1444.x,elevated1444.altitude,elevated1444.z));
const axis = liveTrain.children[2].position.clone().sub(liveTrain.children[3].position);
const headingError = Math.atan2(Math.sin(Math.atan2(axis.x,-axis.z)-elevated1444.heading),
  Math.cos(Math.atan2(axis.x,-axis.z)-elevated1444.heading));
assert(error<.25 && Math.abs(headingError)<.025);
report.meshPose1444 = {centreErrorMetres:round(error),headingErrorDegrees:round(headingError*180/Math.PI)};
report.targets1444 = {elevated:elevated1444,underground:buried1444};
const rejected = registry.getTimetable('metro').find(row=>row.id==='metro-1-3');
assert.equal(rejected.station,'集美软件园');
assert.equal(rejected.followable,false);
assert.equal(rejected.viewKind,'timetable-only');
assert.equal(registry.getTarget('metro',rejected.id),null);
assert(!registry.getVehicles('metro').some(row=>row.id===rejected.id));
assert.equal(gaoqi.viewKind,'surface-trace');
assert.equal(jimei.viewKind,'vehicle');
for (const [mode,provider,viewer] of [['metro',trainProvider,station],['brt',busProvider,wenzao]]) {
  for (const time of [noon,86399.75,86400,86400.25]) {
    provider.update(time,viewer);
    const states=registry.getVehicles(mode);
    assert.equal(new Set(states.map(s=>s.id)).size,states.length);
    assert(states.every(s=>[s.x,s.z,s.altitude,s.heading,s.scheduledSeconds].every(Number.isFinite)));
    assert(states.every(s=>s.nextStop && s.origin && s.status && s.scheduledSeconds>=time-1e-6));
    assert.deepEqual(states,registry.getVehicles(mode));
    provider.update(time,far);
    assert.deepEqual(registry.getVehicles(mode),states);
  }
}
report.metroStationsInMap = metro.stops.filter(s=>{
  const p=metro.sample(s.s,1);return metroMapCoverage(geo.bounds,p.x,p.z);
}).map(s=>s.name);
report.exposedMetres = round(metro.exposedEnd-metro.exposedStart);
report.jimeiPlatform = {length:128,consistLength:round(5*18.95+18.44),edgeGap:round(3.86-2.37-1.43)};
report.samples = {jimei,gaoqi,offChart1444:rejected,wenzao:stoppedBus};
report.metroJimeiTime = round(arrival);
console.log(JSON.stringify(report,null,2));
