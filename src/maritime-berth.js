import { portSections } from './dongdu-port-layout.js';
import { vesselProfiles } from './maritime-vessels.js';

const section = portSections[1];
const { start, dx, dz } = section;
const along = 1210;
const { beam } = vesselProfiles.cargo[0];

// Northern container quay of the present Haitian terminal. Official material
// identifies the berth number and operating face. Its game position uses the
// outer quay segment; survey-level bollard coordinates are unavailable.
export const haitianBerth = {
  name: '海天码头 16 号泊位',
  along,
  heading: Math.atan2(dx, -dz),
  point(s, r) {
    return [start[0] + s*dx - r*dz, start[1] + s*dz + r*dx];
  },
  local(x,z) {
    const ax = x-start[0], az = z-start[1];
    return [ax*dx+az*dz, -ax*dz+az*dx];
  },
  // The quay's fenders at r = -2.55 m stand proud of the apron.
  centreOffset: -(beam * .5 + 3.9),
};

const { point, centreOffset } = haitianBerth;
const at = (s,d) => point(along+s,centreOffset-d);

// Mean track velocity is rescaled for the acceleration/deceleration
// ramps. Both ramps use an integral of smoothstep.
function rampDistance(t) {
  return t*t*t*(1-.5*t);
}
const eased = t => t*t*(3-2*t);

export function buildHaitianCall(buildTrack) {
  const inbound = buildTrack([
    [-5748,-2150],[-5645,-2650],[-5520,-3040],at(-930,540),at(-560,350),
    at(-325,180),at(-205,88),at(-115,38),at(-50,12),at(0,0),
  ]);
  const outbound = buildTrack([
    at(0,0),at(48,15),at(135,83),at(230,174),at(340,290),
    [-4660,-5480],[-4600,-5810],[-4450,-6400],[-4260,-6800],
  ]);
  const runs = [
    {path:inbound,seconds:inbound.getLength()/(4.4*.80),ramp:.40,departure:false},
    {path:outbound,seconds:outbound.getLength()/(4.4*.78),ramp:.44,departure:true},
  ];
  return {
    id:'maritime-haitian-berth-16', kind:'cargo', variant:0, speed:4.4,
    runs, berth:haitianBerth, layover:0, dwell:100, interval:0,
    initialSeconds:runs[0].seconds-70,
  };
}

export function berthProgress(t, ramp, departure) {
  const u = departure ? t : 1-t;
  const length = u < ramp ? ramp*rampDistance(u/ramp) : u-.5*ramp;
  const progress = length/(1-.5*ramp);
  return departure ? progress : 1-progress;
}

export function berthRate(t, ramp, departure) {
  return eased(Math.min(1,(departure ? t : 1-t)/ramp))/(1-.5*ramp);
}

export function berthHeading(course, parallel, distance) {
  const weight = eased(Math.max(0,1-distance/165));
  const turn = parallel-course;
  return course + Math.atan2(Math.sin(turn),Math.cos(turn))*weight;
}
