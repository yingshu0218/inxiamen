import * as THREE from 'three';
import { transitSchedule, segmentAt, serviceStatus, transportRows } from './transit-schedule.js';
import { brtStops, brtLaneWidth, brtLinks, brtRoadHeight, brtRows, brtTurnPoint } from './brt-layout.js';

const headway = 150;
const mod = (value, by) => ((value % by) + by) % by;
const lerp = (a, b, at) => a + (b - a) * at;
const limits = { wharfIn: 6.7, wharfOut: 6.7 };

// A full cycle starts at the wharf stop, takes one branch and returns via the wharf loop.
function brtTrack(geo, destination) {
  const { wharfIn, wharfOut, xiahe } = brtLinks;
  const data = [], events = [];
  let length = 0, returnAt = 0;
  function append(x, y, z) {
    const last = data.at(-1);
    if (last) {
      const distance = Math.hypot(x - last.x, z - last.z);
      if (distance < .015) return;
      length += distance;
    }
    data.push({ x, y, z, s: length });
  }
  function event(goalSpeed, dwell = 0, name, terminal = false) {
    const last = events.at(-1);
    if (last && length - last.s < .016) {
      last.speed = Math.min(last.speed, goalSpeed);
      return;
    }
    events.push({ speed: goalSpeed, dwell, s: length, name, terminal });
  }
  function drive(link, direction, from = 0, to = link.path.length) {
    const { path } = link;
    const rows = brtRows(path, path.sections(3.6), from, to);
    const marks = new Map();
    for (const stop of link.stops) {
      const side = stop.boarding.find(p => p.side === direction);
      if (!side || side.centre < from || side.centre > to) continue;
      const existing = rows.find(p => Math.abs(p.s - side.centre) < .001);
      marks.set(existing?.s ?? side.centre, { id: stop.id, terminal: link === destination && direction > 0 && stop === link.stops.at(-1) });
      if (!existing) {
        const p = path.sample(side.centre);
        rows.push({ ...p, rx: -p.uz, rz: p.ux, s: side.centre });
      }
    }
    rows.sort((a, b) => direction * (a.s - b.s));
    for (const [i, p] of rows.entries()) {
      const d = link.oneWay ? .78 * Math.min(1, (link.path.length - p.s) / 23, p.s / 9) :
        brtLaneWidth(link, p.s) * direction;
      append(p.x + p.rx * d, brtRoadHeight(geo, link, p.s) + .035, p.z + p.rz * d);
      const mark = marks.get(p.s);
      if (mark) event(0, mark.terminal ? 24 : 9, mark.id, mark.terminal);
      else if (i === 0 || i === rows.length - 1) event(limits[link.id] ?? (link.turn ? 7.6 : 9.4));
    }
  }

  const start = wharfIn.stops[0].boarding[0].centre;
  drive(wharfIn, 1, start);
  drive(wharfOut, 1);
  drive(xiahe, 1);
  drive(destination, 1);
  const deck = brtRoadHeight(geo, destination, destination.path.length) + .035;
  for (let i = 1; i <= 24; i++) {
    const [x, z] = brtTurnPoint(destination, Math.PI * i / 24);
    append(x, deck, z);
    if (i % 6 === 0) event(6.7);
  }
  returnAt = length;
  drive(destination, -1);
  drive(xiahe, -1);
  drive(wharfIn, 1, 0, start);
  // The opening stop owns the dwell. The last entry is its arrival.
  events.at(-1).dwell = 0;

  function sample(distance, out) {
    const s = mod(distance, length);
    const index = segmentAt(data, s, 's');
    const a = data[index], b = data[index + 1] ?? data[0];
    const t = (s - a.s) / (b.s - a.s);
    return out.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
  }
  return { sample, events, returnAt };
}

export function brtService(geo, destination) {
  const track = brtTrack(geo, destination);
  return { ...track, ...transitSchedule(track) };
}

export function addBrtTraffic(parent, geo, factory) {
  const definitions = [
    { name: '快3', label: '前埔枢纽', track: brtLinks.qianpu },
    { name: '快1', label: '厦门北站', track: brtLinks.airport },
  ];
  const lines = definitions.map(options => ({ ...options, service: brtService(geo, options.track) }));
  const tourPhase = lines[0].service.departures.get('wenzao') + 2.1;
  const buses = lines.flatMap(({ name, label, service }, line) =>
    Array.from({ length: service.fleet }, (_, i) => ({
      ...factory.create(parent, name, label, line ? i % 3 !== 1 : i % 3 === 0),
      service, phase: tourPhase + (i + line / 2) * headway, state: {},
      row: line ? null : { mode: 'brt', id: 'brt-k3-' + (i+1), routeId: 'brt-k3', route: 'BRT 快3线',
        label: '快3 · ' + (i+1) + '号车', active: false, followable: true },
    })));

  const probe = new THREE.Vector3(), ahead = new THREE.Vector3();
  const names = new Map(brtStops.map(stop => [stop.id, stop.name]));
  for (const bus of buses) if (bus.row) bus.group.name = bus.row.id;
  const provider = transportRows(buses.map(bus => bus.row).filter(Boolean));
  function update(time, viewer) {
    for (const bus of buses) {
      const { service, state, group } = bus;
      service.at(time + bus.phase, state);
      service.sample(state.s, probe);
      if (bus.row) {
        service.sample(state.s + 1, ahead);
        const station = names.get(state.station) ?? null;
        Object.assign(bus.row, {
          x: probe.x, z: probe.z, altitude: probe.y, heading: Math.atan2(ahead.x-probe.x, probe.z-ahead.z),
          origin: state.returning ? '前埔枢纽' : '第一码头', destination: state.returning ? '第一码头' : '前埔枢纽',
          station, nextStop: names.get(state.nextStop), status: serviceStatus(state, station, '高架'),
          phase: state.phase, speed: state.speed, opening: state.opening, level: 'elevated',
          scheduledSeconds: time + state.secondsToDeparture, active: true,
        });
      }
      const distance = (viewer.x - probe.x) ** 2 + (viewer.z - probe.z) ** 2;
      group.visible = distance < 2200 ** 2;
      if (!group.visible) continue;
      const near = distance < 410 ** 2;
      bus.place(state.s, service.sample, near);
      bus.show(state, near);
    }
  }
  return { ...provider, update };
}
