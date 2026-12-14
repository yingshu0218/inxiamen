import plan from './metro-one-plan.json' with { type: 'json' };
import { measuredPath } from './measured-path.js';
import { geoPoint, mix } from './scenery-mesh.js';
import { serviceStatus, transitSchedule, transportRows } from './transit-schedule.js';
import { metroTrainFactory } from './metro-vehicle.js';

const headway = 180;
const carPitch = 18.95;
const lane = 2.37;
const stopPositions = plan.stations.map(([name, lon, lat]) => ({ name, point: geoPoint(lon, lat) }));

// Distances on both exposed sections use exactly the bridge builder's arc-length
// tables. The OSM tunnel survey ends at the same two mouths.
export function metroOneService(geo, { metro, northernDeck }) {
  const southPoints = plan.southTunnel.map(p => geoPoint(...p));
  const southMouth = metro.step(0), northMouth = northernDeck.step(1);
  southPoints.splice(-1,1,[southMouth.x-12*southMouth.rz,southMouth.z+12*southMouth.rx],
    [southMouth.x,southMouth.z]);
  const northPoints = plan.northTunnel.map(p => geoPoint(...p));
  northPoints.splice(0,1,[northMouth.x,northMouth.z],
    [northMouth.x+12*northMouth.rz,northMouth.z-12*northMouth.rx]);
  const south = measuredPath(southPoints), north = measuredPath(northPoints);
  const exposedStart = south.length, join = exposedStart + metro.length;
  const exposedEnd = join + northernDeck.length;

  function sample(s, direction) {
    let x, y, z, rx, rz, level;
    if (s < exposedStart || s > exposedEnd) {
      const southern = s < exposedStart;
      const p = southern ? south.sample(s) : north.sample(s - exposedEnd);
      rx = -p.uz;
      rz = p.ux;
      // The survey is the northbound bore. Blend its offset into the physical
      // bridge centreline on the last 80 metres at either portal.
      const toMouth = southern ? exposedStart-s : s-exposedEnd;
      const taper = Math.max(0,Math.min(1,(s-first)/140,(first+length-s)/140));
      const offset = lane * (direction*taper*taper*(3-2*taper) - Math.min(1, toMouth/80));
      x = p.x + rx*offset;
      z = p.z + rz*offset;
      const ground = geo.heightAt(x,z);
      const depthMix = Math.min(1, toMouth/260);
      const mouth = southern ? southMouth : northMouth;
      y = mix(mouth.h, ground-16, depthMix*depthMix*(3-2*depthMix));
      level = 'underground';
    } else {
      const deck = s <= join ? metro : northernDeck;
      const p = deck.step((s - (s <= join ? exposedStart : join))/deck.length);
      [x,y,z] = deck.at(p, direction*lane);
      rx = p.rx;
      rz = p.rz;
      level = 'elevated';
    }
    return { x, z, y: y+.055, level, heading: Math.atan2(direction*rz, direction*rx) };
  }

  const jimeiCentre = join-64;
  const stops = stopPositions.map(({name,point}, i) => ({
    name, s: i < 13 ? south.nearest(...point).s :
      i === 13 ? jimeiCentre : exposedEnd+north.nearest(...point).s,
  }));
  const first = stops[0].s, length = stops.at(-1).s-first;
  const events = [
    ...stops.map(({name,s},i) => ({name, s:s-first, speed:0, dwell:i===0 || i===stops.length-1 ? 50 : 22, terminal:i===stops.length-1})),
    ...stops.slice(0,-1).reverse().map(({name,s}) => ({name, s:2*length-(s-first), speed:0, dwell:s===first ? 0 : 22})),
  ];
  const schedule = transitSchedule({events, returnAt:length}, {headway, speed:20, acceleration:.92, braking:1.03});
  return { ...schedule, sample, first, length, stops, exposedStart, exposedEnd, join };
}

// The outer terrain extends beyond the city's exploration chart (interface-art).
// Outside the chart the timetable continues but there is no city camera target.
export function metroMapCoverage(bounds, x, z) {
  return x >= Math.max(bounds.xmin,-13400) && x <= Math.min(bounds.xmax,14600) &&
    z >= Math.max(bounds.zmin,-14700) && z <= Math.min(bounds.zmax,9700);
}

export function createMetroProvider(parent, geo, crossing, material) {
  const service = metroOneService(geo, crossing);
  const trains = Array.from({length:service.fleet}, (_,i) => ({
    phase: i*headway, state: {},
    row: {mode:'metro', id:'metro-1-'+(i+1), label:'1号线 · '+(i+1)+'号列车',
      routeId:'metro-1', route:'地铁1号线', active:false},
  }));
  const provider = transportRows(trains.map(train=>train.row));
  let makeTrain;
  const visibleFleet = [];
  const { first, length, exposedStart, exposedEnd } = service;
  function update(now, viewer) {
    let used = 0;
    for (const {row,state,phase} of trains) {
      service.at(now+phase,state);
      const direction = state.returning ? -1 : 1;
      const s = first + (state.returning ? 2*length-state.s : state.s);
      const p = service.sample(s,direction);
      const underground = p.level === 'underground';
      const followable = metroMapCoverage(geo.bounds,p.x,p.z);
      const viewKind = !followable ? 'timetable-only' : underground ? 'surface-trace' : 'vehicle';
      const location = !followable ? '地下 · 图外班次' : underground ? '地下 · 地表追踪' : '高架';
      Object.assign(row, {
        origin: state.returning ? '岩内' : '镇海路', destination: state.returning ? '镇海路' : '岩内',
        x:p.x, z:p.z, altitude:p.y, heading:p.heading, level:p.level, underground,
        station:state.station, nextStop:state.nextStop, phase:state.phase, speed:state.speed,
        opening:state.opening, status:serviceStatus(state,state.station,location),
        scheduledSeconds:now+state.secondsToDeparture, active:true,
        followable, viewKind,
      });
      if (s < exposedStart-57 || s > exposedEnd+57 || Math.hypot(viewer.x-p.x,viewer.z-p.z)>5400) continue;
      makeTrain ??= metroTrainFactory(material);
      const train = visibleFleet[used] ??= makeTrain(parent);
      used++;
      train.group.visible = true;
      train.group.name = row.id;
      train.cars.forEach((car,j) => {
        const centre = s + direction*(2.5-j)*carPitch;
        car.visible = centre >= exposedStart && centre <= exposedEnd;
        if (!car.visible) return;
        const a = service.sample(centre+direction*6.8,direction), b = service.sample(centre-direction*6.8,direction);
        car.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
        const dx = a.x-b.x, dz = a.z-b.z;
        car.rotation.set(0,Math.atan2(-dz,dx),Math.atan2(a.y-b.y,Math.hypot(dx,dz)),'YXZ');
        car.userData.setDoors(state.opening);
      });
    }
    for (let i=used; i<visibleFleet.length; i++) visibleFleet[i].group.visible = false;
  }
  return { ...provider, update,
    getVehicles: () => provider.getVehicles().filter(row=>row.followable).sort((a,b) => Number(a.underground)-Number(b.underground)),
  };
}
