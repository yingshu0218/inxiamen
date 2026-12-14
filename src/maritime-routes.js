import { CatmullRomCurve3, Vector3 } from 'three';
import { berthHeading, berthProgress, berthRate, buildHaitianCall, haitianBerth } from './maritime-berth.js';

const anchorSeconds = 14 * 3600 + 44 * 60;
const view = (id, name, parent, x, z, vx, vz, y, focusHeight, fov) => ({
  id, name, parent, chartName: name, x, z, focusHeight, fov,
  entryLight: 'afternoon', portraitFovBoost: 28, view: { x: vx, z: vz, y },
});

export const maritimeViews = [
  view('dongdu-cargo-water','东渡港外 · 看货轮','dongdu-flight',-5410,-3940,-4700,-3070,235,14,64),
  view('dongdu-passenger-water','东渡母港外 · 看客轮','dongdu-flight',-6810,560,-6405,565,104,4,59),
  {
    ...view('wuyuan-sailing-water','五缘湾口 · 看帆船','wuyuan',4820,-7040,4865,-6770,62,5,64),
    portraitFocus: { x: 4705, z: -7045, y: 5 },
  },
  view('haitian-berthing','海天 16 号泊位 · 看货轮靠离','dongdu-flight',
    ...haitianBerth.point(haitianBerth.along,-38),-4750,-4290,105,12,58),
];

function track(points, closed = false) {
  const path = new CatmullRomCurve3(points.map(([x,z]) => new Vector3(x,0,z)), closed, 'centripetal');
  path.arcLengthDivisions = Math.ceil(path.getLength() / 4);
  return path;
}

function transit(kind, id, northbound, southbound, speed, initialProgress) {
  const paths = [track(northbound), track(southbound)];
  const runs = paths.map(path => ({ path, seconds: path.getLength() / speed }));
  return { kind, id, runs, speed, variant: 0, initialSeconds: runs[0].seconds * initialProgress, layover: 120 };
}

// Representative in-game lane segments in local metres. Cargo traffic uses
// the Dongdu corridor through the main opening of Haicang Bridge. The passenger transit
// stays south of the bridge and west of the short passenger vessels' turns.
const cargo = transit('cargo','maritime-east-harbour-cargo',
  [[-5845,-1200],[-5740,-1896],[-5670,-2460],[-5700,-2840],[-5530,-3400],[-5390,-3970],[-5115,-4910],[-4980,-5660],[-4570,-6720],[-4200,-7560],[-3950,-8140]],
  [[-4140,-8140],[-4400,-7560],[-4770,-6710],[-5170,-5660],[-5305,-4910],[-5575,-3990],[-5645,-3450],[-5665,-3250],[-5685,-2820],[-5768,-2255],[-5830,-1896],[-5975,-1200]],
  4.9, .413);

const passenger = transit('passenger','maritime-dongdu-passenger',
  [[-7510,2190],[-7380,1660],[-7260,1130],[-6910,620],[-6550,80],[-6320,-410],[-6190,-820]],
  [[-6340,-870],[-6470,-470],[-6710,15],[-6940,520],[-7150,1060],[-7400,1610],[-7630,2165]],
  4.5, .52);

// Two dinghies travel the same smooth training circuit half a lap apart.
// Keeping them seaward of the bay inlet also keeps the masts clear of bridges.
const sailPath = track([[4750,-6900],[4670,-7030],[4750,-7190],[4900,-7260],
  [5080,-7195],[5140,-7055],[5065,-6920],[4915,-6870]], true);
const sailRuns = [{ path: sailPath, seconds: sailPath.getLength() / 3.0 }];

const haitianCall = buildHaitianCall(track);
haitianCall.interval = maritimePeriod(cargo) - maritimePeriod(haitianCall);

export const maritimeRoutes = [
  cargo, passenger,
  ...[.06,.56].map((phase,index) => ({
    id: 'maritime-wuyuan-sail-' + (index + 1), kind: 'sailboat', variant: index, runs: sailRuns,
    speed: 3, initialSeconds: phase * sailRuns[0].seconds, layover: 0,
  })),
  haitianCall,
];

export const maritimeStatus = Object.freeze({
  underway:'underway', approaching:'approaching', moored:'moored', departing:'departing', sailing:'sailing',
});
export function maritimePeriod(route) {
  return route.runs.reduce((sum, run) => sum + run.seconds + route.layover, route.berth ? route.dwell+route.interval : 0);
}
const tangent = new Vector3();
export function sampleMaritimeVessel(route, localSeconds, result = new Vector3()) {
  const period = maritimePeriod(route);
  let elapsed = ((localSeconds - anchorSeconds + route.initialSeconds) % period + period) % period;
  for (const { path, seconds, ramp, departure } of route.runs) {
    if (elapsed < seconds) {
      const time = elapsed / seconds;
      const progress = ramp ? berthProgress(time,ramp,departure) : time;
      path.getPointAt(progress, result);
      path.getTangentAt(progress, tangent);
      const course = Math.atan2(tangent.x, -tangent.z);
      const distance = ramp ? (departure ? progress : 1-progress)*path.getLength() : Infinity;
      const heading = ramp ? berthHeading(course,route.berth.heading,distance) : course;
      const speed = ramp ? path.getLength()/seconds*berthRate(time,ramp,departure) : route.speed;
      const status = route.kind==='sailboat' ? maritimeStatus.sailing :
        distance<360 ? departure ? maritimeStatus.departing : maritimeStatus.approaching : maritimeStatus.underway;
      return { position: result, heading, course, speed, status, berth:route.berth?.name };
    }
    elapsed -= seconds;
    if (route.berth && !departure) {
      if (elapsed < route.dwell) return {
        position:path.getPointAt(1,result), heading:route.berth.heading, course:route.berth.heading,
        speed:0, status:maritimeStatus.moored, berth:route.berth.name,
      };
      elapsed -= route.dwell;
    }
    if (elapsed < route.layover) return null;
    elapsed -= route.layover;
  }
  return null;
}

// Scene events, not port schedules. Derive these directly from the same
// anchored legs and dwell used by sampleMaritimeVessel, even across midnight.
export function maritimeEvents(now) {
  const events=[];
  for(const route of maritimeRoutes){
    if(route.kind==='sailboat')continue;
    const period=maritimePeriod(route);
    const origin=anchorSeconds-route.initialSeconds;
    function next(offset,status,nextStop){
      const epoch=origin+offset;
      const t=epoch+Math.ceil((now-epoch)/period)*period;
      const day=Math.floor(t/86400)-Math.floor(now/86400);
      events.push({id:route.id+'/'+status,route:'东渡港区',
        label:route.berth?'海天靠港货船':route.kind==='cargo'?'过境货船':'过境客船',
        nextStop,status:(day?'次日 · ':'')+status,scheduledSeconds:t,followable:false});
    }
    const first=route.runs[0].seconds;
    if(route.berth){
      next(0,'进港','东渡港区');
      next(first,'靠妥',route.berth.name);
      next(first+route.dwell,'离泊',route.berth.name);
      next(first+route.dwell+route.runs[1].seconds,'驶离','东渡港区');
    }else{
      const crossing=route.kind==='cargo'?'海沧大桥主航孔':'东渡母港外';
      next(0,'北行入景',crossing);
      next(first+route.layover,'南行入景',crossing);
    }
  }
  return events.sort((a,b)=>a.scheduledSeconds-b.scheduledSeconds);
}
