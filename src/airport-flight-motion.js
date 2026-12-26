// Traffic uses the same metre grid and aircraft axes as the player aircraft.
// The caller owns the clock, aircraft instance, materials and lifecycle.
import { MathUtils } from 'three';
import { AirlinerArrival, arrivalStops } from './airliner-arrival.js';
import { runway } from './route.js';

const modelClearance = 5.36;
export const airportMovementWindow = Object.freeze({
  arrival: Object.freeze({ start: -72, end: 115 }),
  departure: Object.freeze({ start: -42, end: 110 }),
});

const step = .125;
let approach;
function arrivalClock() {
  if (approach) return approach;
  // Index distance just once. Seeking or jumping across midnight must give
  // exactly the same position as watching the entire approach.
  const flight = new AirlinerArrival(modelClearance);
  flight.spawnAt(arrivalStops.find(stop => stop.id === '787-short').distance - 90);
  const distance = [flight.progress];
  let touchdownTime;
  while (!flight.arrived) {
    const previous = flight.progress;
    flight.update(step);
    distance.push(flight.progress);
    if (previous < flight.touchdown && flight.progress >= flight.touchdown) {
      touchdownTime = flight.elapsed - step + step * (flight.touchdown - previous) / (flight.progress - previous);
    }
  }
  approach = { flight, distance, touchdownTime };
  return approach;
}

function sampleArrival(t, out, clearance) {
  const { flight, distance, touchdownTime } = arrivalClock();
  const index = MathUtils.clamp((t + touchdownTime) / step, 0, distance.length - 1);
  const i = Math.min(Math.floor(index), distance.length - 2);
  flight.spawnAt(t === 0 ? flight.touchdown : MathUtils.lerp(distance[i], distance[i + 1], index - i));
  for (const key of arrivalFields) out[key] = flight[key];
  // Different renderable origins share a tire contact plane and a ground track.
  out.altitude += clearance - modelClearance;
}
const arrivalFields = ['x','z','altitude','heading','pitch','bank','speed','verticalSpeed','phase',
  'grounded','noseOnGround','gear','flaps','spoilers','reverseThrust','throttle','noseSteering','arrived'];

// Integral of smoothstep: the slope starts and ends horizontal in the rate
// profile, avoiding steps in vertical speed or bank as climb and turn begin.
function integratedRamp(distance, span) {
  const u = MathUtils.clamp(distance / span, 0, 1);
  return span * u ** 3 * (1 - .5 * u) + Math.max(0, distance - span);
}

function sampleDeparture(t, out, clearance) {
  const rollTime = t + 42, climbTime = Math.max(t, 0);
  const liftoffSpeed = 78;
  const alongSpeed = t < 0 ? liftoffSpeed * rollTime / 42 : liftoffSpeed + .37 * t;
  const along = 82 + (t < 0 ? .5 * alongSpeed * rollTime :
    .5 * liftoffSpeed * 42 + liftoffSpeed * t + .185 * t * t);
  // Hold runway heading through the airport boundary, then turn gently east.
  const turnDistance = along - (runway.length + 1350), turnLength = 4100;
  const u = MathUtils.clamp(turnDistance / turnLength, 0, 1);
  const tangent = Math.tan(MathUtils.degToRad(18));
  const slope = tangent * u * u * (3 - 2 * u);
  const cross = tangent * integratedRamp(turnDistance, turnLength);
  const headingRate = alongSpeed * tangent * 6 * u * (1 - u) / (turnLength * (1 + slope * slope));
  const speed = alongSpeed * Math.hypot(1, slope);
  out.x = runway.start.x + runway.ux * along - runway.uz * cross;
  out.z = runway.start.z + runway.uz * along + runway.ux * cross;
  out.altitude = runway.surfaceHeight + clearance + 10.5 * integratedRamp(climbTime, 7);
  out.verticalSpeed = 10.5 * MathUtils.smoothstep(climbTime, 0, 7);
  out.speed = speed;
  out.heading = runway.heading + Math.atan(slope);
  out.bank = Math.atan(speed * headingRate / 9.81);
  out.pitch = MathUtils.degToRad(7.8 * MathUtils.smoothstep(t, -5, 0) +
    2.6 * MathUtils.smoothstep(t, 0, 7) - 3.5 * MathUtils.smoothstep(t, 30, 65));
  out.grounded = t < 0;
  out.noseOnGround = t <= -5;
  out.gear = 1 - MathUtils.smoothstep(t, 5, 16);
  out.flaps = .39 * (1 - MathUtils.smoothstep(t, 27, 65));
  out.throttle = .94 - .16 * MathUtils.smoothstep(t, 27, 48);
  out.noseSteering = out.spoilers = out.reverseThrust = 0;
  out.phase = t < -5 ? 'runway' : t < 0 ? 'rotation' : turnDistance < 0 ? 'climb' : 'departure';
  out.arrived = false;
}

export function sampleAirportMovement(kind, seconds, out = {}, clearance = modelClearance, gearProfile) {
  if (!Object.hasOwn(airportMovementWindow, kind) || !Number.isFinite(seconds) || !Number.isFinite(clearance)) {
    throw new RangeError('Expected an airport movement, finite event-relative seconds and ground clearance');
  }
  const window = airportMovementWindow[kind];
  const t = MathUtils.clamp(seconds, window.start, window.end);
  if (kind === 'arrival') sampleArrival(t, out, clearance);
  else sampleDeparture(t, out, clearance);
  // The traffic model rotates about its fuselage origin. Carry that origin
  // around the deployed aft main axle so the tyres meet the pavement as the
  // nose rises or settles. Geometry matches makeGear() in air-traffic-model.
  const aftAxle = gearProfile?.axle??3.9, tyreRadius = gearProfile?.tyre??.76;
  out.altitude += out.gear * (aftAxle * Math.sin(out.pitch) +
    (clearance - tyreRadius) * (Math.cos(out.pitch) - 1));
  out.elapsed = t - window.start;
  out.airliner = true;
  return out;
}

export function engageDetachedFlight(flight) {
  if (!flight.airliner && !flight.autopilot && !flight.arrived) flight.toggleAutopilot();
  return flight;
}
