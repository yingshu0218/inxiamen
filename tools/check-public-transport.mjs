// The air provider is the real traffic scene. Other-mode fixtures exercise the
// common interface, including underground/sea-level coordinates and ID reuse.
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createServer } from 'vite';
import { createAirTransportProvider, createPublicTransport, TRANSPORT_MODES } from '../src/public-transport.js';

const registry = createPublicTransport();
assert.deepEqual(registry.getVehicles(), []);
assert.deepEqual(registry.getTimetable(), []);
assert.equal(registry.getTarget('bus', 'same'), null);
const fixtures = new Map();
for (const [mode, altitude] of Object.entries({bus:4,taxi:3,metro:-16,brt:12,ferry:0,train:7,walk:2,vessel:0})) {
  const row = { id: 'same', label: mode, status: '运行', route: 'A → B', origin: 'A', nextStop: 'B',
    destination: 'B', x: 100, z: -100, altitude, heading: 0, followable: true };
  fixtures.set(mode, row);
  registry.register(mode, {
    getVehicles: () => [row],
    getTimetable: () => [{ ...row, scheduledSeconds: mode === 'taxi' ? null : 1800 }],
    getTarget: id => id === row.id ? row : null,
  });
  assert.equal(registry.getTarget(mode, 'same').altitude,row.altitude);
}
assert.equal(registry.getTimetable('taxi')[0].scheduledSeconds,null);
fixtures.get('metro').followable = false;
assert.equal(registry.getTarget('metro','same'),null);
fixtures.get('metro').followable = true;
registry.getTarget('bus','same').x = -50;
assert.equal(fixtures.get('bus').x, 100);

const vite = await createServer({configFile:false, logLevel:'error', optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true, ws:false, hmr:false,watch:null}});
try {
  const {createAirTraffic} = await vite.ssrLoadModule('/src/air-traffic.js');
  const {runway,runwayPoint} = await vite.ssrLoadModule('/src/route.js');
  const air = createAirTraffic(new Scene());
  registry.register('air',createAirTransportProvider(air));
  const start = 14*3600 + 44*60;
  air.update(start);
  assert.deepEqual(new Set(registry.getVehicles().map(row=>row.mode)),new Set(TRANSPORT_MODES));
  const combined = registry.getTimetable();
  assert.equal(combined.at(-1).mode, 'taxi');
  const times = combined.map(row => row.effectiveSeconds ?? row.scheduledSeconds ?? Infinity);
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
  const planes = registry.getVehicles('air');
  const legacy = air.getActiveAircraft();
  assert.deepEqual(planes.map(row=>row.id),legacy.map(row=>row.id));
  assert.deepEqual(planes.map(row=>row.flightNumber),['HU6588','MF6589']);
  for (const plane of planes) {
    const target = registry.getTarget('air',plane.id), original=air.getTarget(plane.id);
    for (const field of ['x','altitude','z','heading','route','status','speed','phase'])
      assert.equal(target[field],original[field]);
    assert.equal(target.followable,true);
    assert.equal(target.nextStop,original.destination);
    assert.ok(target.label.includes(original.flightNumber));
  }
  assert.deepEqual(registry.getVehicles('air'),planes);
  assert.equal(registry.getTarget('air','player'),null);
  assert.equal(registry.getTarget('air','stand-1'),null);
  const event = registry.getTimetable('air').find(row=>row.flightNumber==='MF6590');
  const point=runwayPoint(82);
  const primary={...point,altitude:runway.surfaceHeight+2,heading:runway.heading,speed:0};
  air.update(start+73,primary,3);
  const held=registry.getTimetable('air').find(row=>row.id===event.id);
  assert.equal(held.phase,'holding');
  assert.equal(held.followable,false);
  assert.equal(registry.getTarget('air',held.id),null);
  air.update(start+84,null,3);
  const released=registry.getTimetable('air').find(row=>row.id===event.id);
  assert.equal(released.scheduledSeconds,event.scheduledSeconds);
  assert.equal(released.effectiveSeconds,event.scheduledSeconds+11);
  assert.ok(registry.getTarget('air',event.id).followable);
  assert.equal(registry.getTarget('air',planes[1].id),null);
  air.update(86399);
  assert.deepEqual(registry.getVehicles('air'),[]);
  const night=registry.getTimetable('air').find(row=>row.day===1);
  assert(night && !night.followable);
  air.update(86401);
  assert.equal(registry.getTarget('air',night.id),null);
  air.update(night.scheduledSeconds);
  assert.ok(registry.getTarget('air',night.id));
  air.dispose();
  assert.deepEqual(registry.getVehicles('air'),[]);
  assert.equal(registry.getTarget('air',night.id),null);
  console.log(JSON.stringify({fixtureModes:[...fixtures.keys()],initialAircraft:planes.map(
    ({id,label,route,status,altitude})=>({id,label,route,status,altitude})), held:held.status,
    released:released.status, midnightId:night.id},null,2));
} finally {
  await vite.close();
}
