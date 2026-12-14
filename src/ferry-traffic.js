// The dock frames use the same measured floats as the shore scenery. Timings
// and sailing tracks are representative simulation data (see XM-008 notes).
import {createNightFerry,nightFerryFleet} from './night-ferry.js';
import { CatmullRomCurve3, Vector3 } from 'three';
import { pianoWharf, sanqiutian } from './gulangyu-layout.js';
import { plan as lujiang } from './old-town-layout.js';
import { dongduPontoons } from './west-landmark-layout.js';
import { createResidentFerrySampler, residentFerryFleet } from './resident-ferry-service.js';

function berth(name, center, along, sea) {
  return { name, point: (u, v) => [center[0] + along[0]*u + sea[0]*v, center[1] + along[1]*u + sea[1]*v] };
}

// Both mainland quays run southeast, with navigable water to starboard.
function mainlandBerth(name, a, b, fromCentre) {
  const length = Math.hypot(b[0]-a[0], b[1]-a[1]);
  const ux = (b[0]-a[0])/length, uz = (b[1]-a[1])/length;
  return berth(name, [(a[0]+b[0])/2-uz*fromCentre, (a[1]+b[1])/2+ux*fromCentre], [ux,uz], [-uz,ux]);
}

function islandBerth(name, frame, u, v) {
  const c = Math.cos(frame.angle), s = Math.sin(frame.angle);
  return berth(name, frame.xy(u,v), [c,s], [-s,c]);
}

const [southFront,, , ,southBack] = lujiang.pontoons[1];
const east = dongduPontoons[1];
const downtown = mainlandBerth('厦门轮渡码头1号厅', southFront, southBack, 6.7);
const piano = islandBerth('鼓浪屿钢琴码头', pianoWharf, 1, 49.7);
const dongdu = mainlandBerth('东渡客运码头', east.a, east.b, east.width/2+7.0);
const san = islandBerth('鼓浪屿三丘田码头', sanqiutian, 3, sanqiutian.depth/2+7.1);

function sailingTrack(from, to, channel, approach = [[-55,13],[-27,2],[-9,0]],
  departure = [[9,0],[27,2],[54,12]], parallel, reverseBearing) {
  const points = [from.point(0,0), ...departure.map(([u,v])=>from.point(u,v)),
    ...channel, ...approach.map(([u,v])=>to.point(u,v)), to.point(0,0)];
  const curve = new CatmullRomCurve3(points.map(([x,z])=> new Vector3(x,0,z)), false, 'centripetal');
  curve.arcLengthDivisions = Math.ceil(curve.getLength()/2);
  curve.updateArcLengths();
  const quayTangent = curve.getTangentAt(1);
  return {from:from.name, to:to.name, curve, length:curve.getLength(),
    berthHeading:parallel ?? Math.atan2(quayTangent.x,-quayTangent.z), departureHeading:reverseBearing};
}

function departures(first, last, interval) {
  const minutes = [];
  for (let minute=first; minute<=last; minute+=interval) minutes.push(minute);
  return minutes;
}

function service(id, label, travelSeconds, firstBoatMinutes, minutesBack, tracks) {
  const timetables = [0,1].map(initialEnd =>
    firstBoatMinutes.map((minute,i) => {
      const direction = (initialEnd+i)%2;
      const start = (minute+(direction ? minutesBack : 0))*60;
      return {start, end:start+travelSeconds, track:tracks[direction]};
    })
  );
  const route = tracks[0].from+' ⇄ '+tracks[0].to;
  return [0,1].map(initialEnd => {
    // An odd number of crossings leaves the hull at the other terminal.
    const nextEnd = (initialEnd + firstBoatMinutes.length)%2;
    return {id:'ferry-'+id+'-'+(initialEnd+1), label, route, days:[timetables[initialEnd],timetables[nextEnd]], travelSeconds};
  });
}

const services = [
  ...service('visitor','东渡至三丘田游客航线', 1200,
    departures(450,1050,60), 10, [
      sailingTrack(dongdu,san,[[-5663,-205],[-6045,615],[-6375,1520],[-6320,2220],[-6130,2680],[-5960,2895],[-5954,3010]]),
      sailingTrack(san,dongdu,[[-6130,2812],[-6270,2590],[-6460,2190],[-6500,1540],[-6190,580],[-5860,-150],[-5750,-447]]),
    ]),
];

// Symmetric acceleration and braking ramps, with a constant-speed middle.
const ramp = .12;
function progress(t) {
  if (t < ramp) return t*t/(2*ramp*(1-ramp));
  if (t > 1-ramp) return 1-progress(1-t);
  return (t-ramp/2)/(1-ramp);
}

const position = new Vector3(), tangent = new Vector3();
function sampleLeg(leg, time, row, active) {
  const {track} = leg, duration=leg.end-leg.start;
  const t=Math.max(0,Math.min(1,(time-leg.start)/duration));
  const speed=track.length/duration*Math.min(1,t/ramp,(1-t)/ramp)/(1-ramp);
  const u=progress(t);
  track.curve.getPointAt(u,position);
  track.curve.getTangentAt(u,tangent);
  const course=Math.atan2(tangent.x,-tangent.z);
  const departureWeight=track.departureHeading===undefined ? 0 : Math.max(0,1-u*track.length/100);
  const arrivalWeight=Math.max(0,1-(1-u)*track.length/55);
  const nearBerth=Math.max(departureWeight,arrivalWeight);
  const parallel=departureWeight>arrivalWeight ? track.departureHeading : track.berthHeading;
  const drift=parallel-course;
  const heading=course+Math.atan2(Math.sin(drift),Math.cos(drift))*nearBerth*nearBerth*(3-2*nearBerth);
  const scheduled=Math.floor(row.scheduledSeconds/60);
  const hh=((Math.floor(scheduled/60)%24)+24)%24, mm=((scheduled%60)+60)%60;
  const scheduledTime=[hh,mm,0].map(value=>String(value).padStart(2,'0')).join(':');
  const movement=t===0||t===1 ? 'moored' : t<ramp?'departing':t>1-ramp?'approaching':'underway';
  const status=movement==='moored' ? active?'靠泊候发':'停航靠泊' :
    movement==='departing'?'离泊':movement==='approaching'?'进港靠泊':'航行中';
  return {...row,scheduledTime,kind:'ferry',destination:row.nextStop,propulsion:'power',movement,
    x:position.x,z:position.z,heading,speed,altitude:4.5,status,
    stop: t===0 ? track.from : t===1 ? track.to : null,active,followable:active};
}

const nightSampler=createNightFerry(sailingTrack,sampleLeg,
  {...san,viewId:'sanqiutian',heading:Math.atan2(Math.cos(sanqiutian.angle),-Math.sin(sanqiutian.angle))});
const residentSampler=createResidentFerrySampler(sailingTrack,sampleLeg);
const dateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});
export function sampleFerryTraffic(localSeconds, date=dateFormat.format(new Date())) {
  const now = ((localSeconds%86400)+86400)%86400;
  const dayStart = localSeconds-now;
  const dayIndex = Math.abs(Math.floor(localSeconds/86400)%2);
  const visitors=services.map(({id,label,route,days}) => {
    const legs=days[dayIndex], next=legs.findIndex(leg=>now<leg.end);
    const leg=legs[next<0?legs.length-1:next];
    const upcoming=next<0 ? days[1-dayIndex][0] : leg;
    const active=!(next<0||(next===0&&now<leg.start));
    return sampleLeg(leg,now,{id,label:label+' '+id.at(-1)+'号',route,serviceKind:'tourist',
      origin:upcoming.track.from,nextStop:upcoming.track.to,
      scheduledSeconds:dayStart+upcoming.start+(next<0?86400:0),endSeconds:dayStart+upcoming.end+(next<0?86400:0)},active);
  });
  return [...residentSampler(localSeconds,date),...visitors,...nightSampler(localSeconds)];
}

// The sampler is shared by offline checks and the live scene. Map queries only
// read the last published frame and never advance or instantiate vessels.
export function createFerryProvider(parent, makeHull, darkness) {
  const fleet=[...residentFerryFleet,...services.map(({id})=>({id,variant:1})),...nightFerryFleet];
  const hulls = new Map(fleet.map(({id,variant},phase) => {
    const vessel = makeHull(variant);
    vessel.phase = phase;
    vessel.ship.name = id;
    parent.add(vessel.ship);
    return [id,vessel];
  }));
  let active = [], departures = [], lastTime, lastDate, lastSea;
  function update(localSeconds, date, seaState=1) {
    if (localSeconds === lastTime && date===lastDate && lastSea===seaState) return;
    lastSea=seaState;
    lastTime = localSeconds;
    lastDate = date;
    const vehicles = sampleFerryTraffic(localSeconds,date);
    for(const {ship} of hulls.values()) ship.visible=false;
    for (const state of vehicles) {
      const {ship,wake,phase} = hulls.get(state.id);
      // A laid-up Dongdu boat must not occupy Sanqiutian during night service.
      ship.visible = state.active || (state.serviceKind==='tourist' && state.stop===dongdu.name);
      const running = Math.min(1,state.speed/2.5);
      const wave = Math.sin(localSeconds*.45+phase)*seaState;
      const seaY = .06 + (.035 + .065*running)*wave;
      ship.position.set(state.x, seaY, state.z);
      ship.rotation.set(.004*wave*running,-state.heading,.007*Math.cos(localSeconds*.39+phase)*running*seaState,'YXZ');
      state.altitude += seaY;
      wake.opacity = running*(1-.8*darkness.value);
      wake.visible = running>.02;
    }
    // One current or upcoming movement per hull, in local departure order.
    active = vehicles.filter(v=>v.active);
    departures = [...vehicles].sort((a,b)=>a.scheduledSeconds-b.scheduledSeconds);
  }
  return {
    update,
    getVehicles: () => active,
    getTimetable: () => departures,
    getTarget: id => active.find(v=>v.id===id) ?? null,
  };
}
