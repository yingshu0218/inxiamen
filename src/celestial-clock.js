import { Body, Equator, Horizon, Illumination, MoonPhase, Observer, SearchRiseSet } from 'astronomy-engine';
import { Vector3 } from 'three';

const minuteMs = 60000;
const dayMs = 1440 * minuteMs;
const utcOffsetMs = 8 * 60 * minuteMs;
const radians = Math.PI / 180;
const auKm = 149597870.7;
export const xiamenObserver = Object.freeze(new Observer(24.48, 118.125, 0));

export function astronomyDay(date = new Date()) {
  const midnightUtcMs = Math.floor((date.getTime() + utcOffsetMs) / dayMs) * dayMs - utcOffsetMs;
  const midnight = new Date(midnightUtcMs);
  const riseSet = (body, direction) => {
    const event = SearchRiseSet(body, xiamenObserver, direction, midnight, 1);
    if (!event) return null;
    const minute = (event.date.getTime() - midnightUtcMs) / minuteMs;
    return minute >= 0 && minute < 1440 ? minute : null;
  };
  return Object.freeze({
    midnightUtcMs,
    localDate: new Date(midnightUtcMs + utcOffsetMs).toISOString().slice(0, 10),
    sunrise: riseSet(Body.Sun, +1), sunset: riseSet(Body.Sun, -1),
    moonrise: riseSet(Body.Moon, +1), moonset: riseSet(Body.Moon, -1),
  });
}

function bodyPosition(body, time, out, radiusKm) {
  const eq = Equator(body, time, xiamenObserver, true, true);
  const apparent = Horizon(time, xiamenObserver, eq.ra, eq.dec, 'normal');
  const az = apparent.azimuth * radians, alt = apparent.altitude * radians;
  const cosAlt = Math.cos(alt);
  out.direction.set(Math.sin(az) * cosAlt, Math.sin(alt), -Math.cos(az) * cosAlt);
  out.azimuthDeg = apparent.azimuth;
  out.altitudeDeg = apparent.altitude;
  out.angularRadiusRad = Math.asin(radiusKm / (eq.dist * auKm));
  return eq.dist;
}

// The vectors and their containing object are reused to give render uniforms stable references.
export function sampleCelestialTime(day, minute, out = {
  sun: { direction: new Vector3() },
  moon: { direction: new Vector3(), lightDirection: new Vector3(), brightSideDirection: new Vector3() },
}) {
  const utcMs = Math.round(day.midnightUtcMs + minute * minuteMs);
  if (out.utcMs === utcMs) return out;
  const time = new Date(utcMs);
  const sunDistance = bodyPosition(Body.Sun, time, out.sun, 695700);
  const moonDistance = bodyPosition(Body.Moon, time, out.moon, 1737.4);
  const moon = out.moon;
  moon.phaseDeg = MoonPhase(time);
  moon.illuminatedFraction = Illumination(Body.Moon, time).phase_fraction;
  moon.waxing = moon.phaseDeg < 180;
  // Project the sunward illumination onto the visible disc plane. Use the same
  // apparent frame as the two rendered bodies to keep the bright limb aligned.
  moon.lightDirection.copy(out.sun.direction).multiplyScalar(sunDistance)
    .addScaledVector(moon.direction, -moonDistance).normalize();
  moon.brightSideDirection.copy(moon.lightDirection)
    .addScaledVector(moon.direction, -moon.lightDirection.dot(moon.direction)).normalize();
  out.utcMs = utcMs;
  return out;
}

export function advanceCelestialClock(state, dt) {
  const minute = state.minute + dt * state.rate / 60;
  const crossedDays = Math.floor(minute / 1440);
  if (crossedDays) state.day = astronomyDay(new Date(state.day.midnightUtcMs + crossedDays * dayMs));
  state.minute = minute - crossedDays * 1440;
  state.celestial = sampleCelestialTime(state.day, state.minute, state.celestial);
  return state.celestial;
}
