import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { advanceCelestialClock, astronomyDay, sampleCelestialTime } from '../src/celestial-clock.js';

const reference = JSON.parse(readFileSync(new URL(
  './data/regression/de421-reference.json', import.meta.url)));
const checks = {};
for (const [date, expected] of Object.entries(reference.days)) {
  const day = astronomyDay(new Date(date + 'T00:00:00+08:00'));
  const differences = {};
  for (const event of ['sunrise', 'sunset', 'moonrise', 'moonset']) {
    const minute = day[event];
    const body = event.startsWith('sun') ? 'sun' : 'moon';
    differences[event + 'Seconds'] = (minute - expected[event]) * 60;
    const moonOrSun = sampleCelestialTime(day, minute)[body];
    differences[event + 'AzimuthDeg'] = moonOrSun.azimuthDeg - expected[event + 'AzimuthDeg'];
    assert.ok(Math.abs(differences[event + 'Seconds']) < 3, date + ' ' + event);
    assert.ok(Math.abs(differences[event + 'AzimuthDeg']) < .03);
    assert.ok(Math.abs(moonOrSun.altitudeDeg + moonOrSun.angularRadiusRad * 180 / Math.PI) < .09);
    const before = sampleCelestialTime(day, minute - 5)[body].altitudeDeg;
    const after = sampleCelestialTime(day, minute + 5)[body].altitudeDeg;
    assert.equal(before < after, event.endsWith('rise'));
    assert.ok(before * after < 0);
  }
  const { sun, moon } = sampleCelestialTime(day, 720);
  for (const direction of [sun.direction, moon.direction, moon.lightDirection, moon.brightSideDirection])
    assert.ok(Math.abs(direction.length() - 1) < 1e-12);
  assert.ok(Math.abs(moon.brightSideDirection.dot(moon.direction)) < 1e-12);
  assert.ok(moon.brightSideDirection.dot(sun.direction) > 0);
  assert.ok(Math.abs((1 - moon.lightDirection.dot(moon.direction)) / 2 - moon.illuminatedFraction) < .01);
  differences.noonMoonPhaseDeg = moon.phaseDeg - expected.noonMoonPhaseDeg;
  differences.noonIlluminatedPercentagePoints = (moon.illuminatedFraction - expected.noonIlluminatedFraction) * 100;
  assert.ok(Math.abs(differences.noonMoonPhaseDeg) < .02);
  assert.ok(Math.abs(differences.noonIlluminatedPercentagePoints) < .02);
  checks[date] = { ...day, differences, noonMoonPhaseDeg: moon.phaseDeg, noonIlluminatedFraction: moon.illuminatedFraction };
}

const date = new Date('2026-11-27T12:00:00+08:00');
const state = { day: astronomyDay(date), minute: 1439.75, rate: 12 };
const first = advanceCelestialClock(state, 0);
const moonBefore = first.moon.direction.clone(), utcBefore = first.utcMs;
assert.equal(advanceCelestialClock(state, 2.5), first);
assert.equal(state.day.localDate, '2026-11-28');
assert.equal(state.minute, .25);
assert.equal(first.utcMs - utcBefore, 30_000);
assert.ok(first.moon.direction.distanceTo(moonBefore) < .004);
state.minute = 391;
advanceCelestialClock(state, 0);
assert.equal(state.day.localDate, '2026-11-28');
assert.equal(new Date(first.utcMs).toISOString(), '2026-11-27T22:31:00.000Z');
assert.equal(astronomyDay(new Date('2026-12-01T12:00:00+08:00')).moonrise, null);
console.log(JSON.stringify({ checks, midnightContinuity: true, manualClockSeek: true, noEventCivilDay: true }, null, 2));
