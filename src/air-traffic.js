import { Group } from 'three';
import { runway, runwayFrame } from './route.js';
import { aircraftLightPhase, trafficLightProfile } from './aircraft-lights.js';
import { primaryRunwayWindow, clearanceDecision, arrivalProximity } from './air-traffic-clearance.js';
import { getAirline } from './airlines.js';
import { airportMovementWindow, sampleAirportMovement } from './airport-flight-motion.js';
import { createTrafficModels, setTrafficGear, trafficTypes } from './air-traffic-model.js';

const cycleSeconds = 180;
const cyclesPerDay = 86400 / cycleSeconds;
const mod = (n, base) => ((n % base) + base) % base;

// Fictional observer timetable. At Gaoqi, time denotes wheels off/on.
const routes = [
  { city: '上海虹桥', airlineId: 'xiamenair', prefix: 'MF', bend: .65 },
  { city: '广州白云', airlineId: 'china-southern', prefix: 'CZ', bend: -.45 },
  { city: '海口美兰', airlineId: 'hainan', prefix: 'HU', bend: -.8 },
  { city: '北京大兴', airlineId: 'xiamenair', prefix: 'MF', bend: .22 },
  { city: '深圳宝安', airlineId: 'china-southern', prefix: 'CZ', bend: -.25 },
  { city: '西安咸阳', airlineId: 'hainan', prefix: 'HU', bend: .46 },
];
const labels = {
  approach: '进近', flare: '拉平', rollout: '着陆滑跑', taxi: '脱离跑道滑行', parked: '已到达',
  runway: '起飞滑跑', rotation: '抬轮', climb: '爬升', departure: '离场', descent: '下降',
};
const extraInbound = 95, extraOutbound = 55;
// Follow the measured exit onto the connector. Stop before the player's
// dedicated final stand lane. A primary 787 on this taxi route takes priority.
const arrivalExitSeconds = 80;
const profiles=Object.fromEntries(Object.entries(trafficTypes).map(([k,t])=>[k,trafficLightProfile(t)]));

// Representative hourly movement counts, not a reconstruction of actual flights.
// Stagger the two streams independently without changing the existing slot spacing.
const hourly=[5,2,1,1,2,6,19,29,32,31,29,30,29,30,34,32,31,31,34,33,30,27,21,13];
export function scheduledSlot(slot,arrival){
  const hour=Math.floor(slot/20), local=slot%20;
  const count=arrival?Math.floor(hourly[hour]/2):Math.ceil(hourly[hour]/2);
  return (local*7+(arrival?3:6))%20<count;
}

export function formatTrafficTime(seconds) {
  const s = mod(Math.floor(seconds), 86400);
  return [Math.floor(s/3600), Math.floor(s/60)%60, s%60].map(n => String(n).padStart(2,'0')).join(':');
}

function service(cycle, kind) {
  const slot = mod(cycle, cyclesPerDay);
  const arriving = kind === 'arrival';
  const route = routes[(slot + (arriving ? 0 : 2)) % routes.length];
  const type=route.airlineId==='china-southern'||(route.airlineId==='xiamenair' && Math.floor(slot/6)%2) ? 'A21N' : 'B738';
  const flightNumber = route.prefix + (6000 + slot*2 + Number(arriving));
  const day = Math.floor(cycle / cyclesPerDay);
  const scheduledSeconds = cycle * cycleSeconds + (arriving ? 135 : 55);
  const window = airportMovementWindow[kind];
  const origin = arriving ? route.city : '厦门高崎';
  const destination = arriving ? '厦门高崎' : route.city;
  return {
    id: 'traffic/' + day + '/' + flightNumber, kind, day, type, typeLabel:trafficTypes[type].label, airlineId: route.airlineId,
    airlineName: getAirline(route.airlineId).name, flightNumber, origin, destination,
    route: origin + ' → ' + destination, scheduledSeconds, scheduledTime: formatTrafficTime(scheduledSeconds),
    runway: '05', startSeconds: scheduledSeconds + window.start - (arriving ? extraInbound : 0),
    endSeconds: scheduledSeconds + (arriving ? arrivalExitSeconds : window.end + extraOutbound), bend: route.bend,
  };
}

// Upstream and downstream feeder legs meet the common runway path at its exact
// position and velocity. A cubic cross-track offset starts with zero curvature.
function pose(row, now, out) {
  const t = now - row.scheduledSeconds;
  const w = airportMovementWindow[row.kind];
  const endpoint = Math.max(w.start, Math.min(t, w.end));
  const gear=trafficTypes[row.type];
  sampleAirportMovement(row.kind, endpoint, out, gear.clearance,gear);
  const dt = t - endpoint;
  if (dt) {
    const span = dt < 0 ? extraInbound : extraOutbound;
    const u = dt / span;
    const lateralRate = row.bend * u * u;
    const along = out.speed * dt, lateral = along * lateralRate / 3;
    const sin = Math.sin(out.heading), cos = Math.cos(out.heading);
    out.x += along * sin + lateral * cos;
    out.z += -along * cos + lateral * sin;
    out.altitude += out.verticalSpeed * dt;
    out.heading += Math.atan(lateralRate);
    out.bank = Math.atan2(out.speed * 2 * row.bend * u, 9.81 * span * Math.hypot(1,lateralRate));
    out.speed *= Math.hypot(1,lateralRate);
    out.phase = dt < 0 ? 'descent' : 'departure';
    out.grounded = false;
    out.arrived = false;
  }
  out.elapsed = now - row.startSeconds;
  out.status = labels[out.phase] ?? out.phase;
  // Use the target's runway position during low overflight as well as roll.
  // Nearby landmark centres can be closer than the airport's single POI.
  const {along,cross}=runwayFrame(out.x,out.z);
  out.airportName=out.grounded || out.phase==='taxi' || out.phase==='flare' ||
    (along>=0 && along<=runway.length && Math.abs(cross)<90) ? '高崎机场' : null;
}

export function createAirTraffic(scene) {
  const group = new Group();
  group.name = '高崎演示航班';
  scene.add(group);
  const models = createTrafficModels();
  const active = new Map(), records = new Map();
  let revision = 0;
  let services = [], currentCycle, now;

  function update(localSeconds, primary = null, clockRate = 1) {
    if (!Number.isFinite(localSeconds)) throw new TypeError('Expected absolute Xiamen simulation seconds');
    if (localSeconds < now) {
      for (const [id, record] of records) {
        if (record.at > localSeconds) records.delete(id);
        else {
          if (record.releasedAt > localSeconds) delete record.releasedAt;
          if (record.closedAt > localSeconds) {
            delete record.closedAt;
            delete record.decision;
          }
        }
      }
    }
    const window = primaryRunwayWindow(primary, clockRate);
    now = localSeconds;
    const cycle = Math.floor(now / cycleSeconds);
    if (cycle !== currentCycle) {
      currentCycle = cycle;
      services = [];
      for (let i = cycle - 2; i <= cycle + 3; i++) {
        const slot=mod(i,cyclesPerDay);
        if(scheduledSlot(slot,false))services.push(service(i,'departure'));
        if(scheduledSlot(slot,true))services.push(service(i,'arrival'));
      }
      const listed = new Set(services.map(row => row.id));
      for (const id of records.keys()) if (!listed.has(id)) records.delete(id);
    }
    revision++;
    for (const row of services) {
      let record = records.get(row.id);
      if (record?.decision) continue;
      if (record?.waiting && record.releasedAt === undefined) {
        // The next arrival enters the strip 72 seconds after planned wheels-off.
        // A delay of up to 50 s leaves room for climb-out and a separation margin.
        if (now > row.startSeconds + 50) {
          record.decision = { phase: 'cancelled', status: '跑道持续占用 · 取消' };
          record.closedAt = now;
          continue;
        }
        if (now < row.startSeconds || (window && window[0] <= 50 && window[1] >= 0)) continue;
        record.releasedAt = now;
      }
      const delay = record?.releasedAt === undefined ? 0 : record.releasedAt - row.startSeconds;
      const motionTime = now - delay;
      const decision = clearanceDecision(row, motionTime, window);
      if (decision) {
        if (!record) {
          record = { at: now };
          records.set(row.id, record);
        }
        if (row.kind === 'departure' && !active.has(row.id) && now <= row.startSeconds + 50 &&
            record.releasedAt === undefined) record.waiting = true;
        else {
          record.decision = decision;
          record.closedAt = now;
        }
        continue;
      }
      if (motionTime < row.startSeconds || motionTime >= row.endSeconds) continue;
      let plane = active.get(row.id);
      if (!plane) {
        plane = { ...models.create(row.airlineId,row.type), state: { ...row, active: true, airliner: true } };
        plane.body.name = row.id;
        plane.lightPhase = aircraftLightPhase(row.id);
        group.add(plane.body);
        active.set(row.id, plane);
      }
      const { state, body, gear } = plane;
      pose(row, motionTime, state);
      const proximity = arrivalProximity(primary, state, clockRate);
      if (proximity) {
        // Do not renew this model. The regular sweep removes it and its
        // tracking and light targets together until the schedule is reset.
        records.set(row.id, { ...(record || { at: now }), decision: proximity, closedAt: now });
        continue;
      }
      plane.revision = revision;
      if (delay) state.status += ' · 顺延至 ' + formatTrafficTime(row.scheduledSeconds + delay);
      body.position.set(state.x, state.altitude, state.z);
      body.rotation.set(state.pitch, -state.heading, -state.bank, 'YXZ');
      setTrafficGear(gear, state.gear);
    }
    for (const [id, plane] of active) {
      if (plane.revision === revision) continue;
      group.remove(plane.body);
      active.delete(id);
    }
  }
  return {
    group, update,
    get activeCount() { return active.size; },
    addLights(batch) {
      for (const { state, body, lightPhase } of active.values())
        batch.add(body, profiles[state.type], state, lightPhase);
    },
    resetClearances: () => records.clear(),
    getActiveAircraft: () => services.filter(row => active.has(row.id) && active.get(row.id).state.phase!=='parked').map(row => active.get(row.id).state),
    getTarget(id){
      const state=active.get(id)?.state;
      return state?.phase==='parked'?null:state??null;
    },
    getTimetable: () => services.filter(row => {
      const release = records.get(row.id)?.releasedAt;
      return row.endSeconds + (release === undefined ? 0 : release - row.startSeconds) > now - 90;
    }).map(row => {
      const record = records.get(row.id);
      if (record?.waiting && record.releasedAt === undefined && !record.decision)
        return { ...row, active: false, phase: 'holding', status: '等待跑道放行' };
      const decision = record?.decision;
      if (decision) return { ...row, active: false, phase: decision.phase, status: decision.status };
      const plane = active.get(row.id);
      const actual = record?.releasedAt === undefined ? null : row.scheduledSeconds + (record.releasedAt - row.startSeconds);
      return { ...row, effectiveSeconds: actual ?? row.scheduledSeconds, active: !!plane, phase: plane?.state.phase ?? (now < row.startSeconds ? 'scheduled' : 'completed'),
        status: plane?.state.status ?? (now < row.startSeconds ? '计划' : row.kind === 'arrival' ? '已到达' : actual ? '已离场 · 顺延至 ' + formatTrafficTime(actual) : '已离场') };
    }),
    dispose() {
      group.removeFromParent();
      group.clear();
      active.clear();
      records.clear();
      services = [];
      models.dispose();
    },
  };
}
