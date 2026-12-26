import { runway, runwayFrame } from './route.js';

// Occupancy offsets in local seconds from the current primary aircraft sample.
export function primaryRunwayWindow(flight, rate) {
  if (!flight) return null;
  const clockRate = Math.max(0, rate);
  const frame = runwayFrame(flight.x, flight.z);
  if (flight.airliner && flight.progress < flight.touchdown) {
    // The 787 follows the established RWY05 approach. Its final speed varies
    // little over the decision horizon. Reserve the flare, rollout and exit.
    const untilTouch = (flight.touchdown - flight.progress) / Math.max(flight.speed, 1);
    if (clockRate === 0 && untilTouch > 11) return null;
    return [Math.max(0, untilTouch - 11) * clockRate, (untilTouch + 60) * clockRate];
  }

  // Predict the swept position of a hand-flown aircraft too. Include our last
  // few metres of taxiing: the arrival despawns as it clears the exit.
  const vx = flight.speed * Math.sin(flight.heading);
  const vz = -flight.speed * Math.cos(flight.heading);
  const alongSpeed = vx * runway.ux + vz * runway.uz;
  const crossSpeed = -vx * runway.uz + vz * runway.ux;
  let enter = 0, leave = Infinity;
  function intersect(position, velocity, low, high) {
    if (Math.abs(velocity) < .01) return position >= low && position <= high;
    const t0 = (low - position) / velocity, t1 = (high - position) / velocity;
    enter = Math.max(enter, Math.min(t0, t1));
    leave = Math.min(leave, Math.max(t0, t1));
    return enter <= leave;
  }
  if (!intersect(frame.along, alongSpeed, -60, runway.length + 60) ||
      !intersect(frame.cross, crossSpeed, -60, 100) ||
      !intersect(flight.altitude, flight.verticalSpeed || 0, -Infinity, runway.surfaceHeight + 30)) return null;
  // When local time is held, only protect the strip currently occupied.
  if (clockRate === 0) return enter === 0 ? [0,0] : null;
  return [enter * clockRate, leave * clockRate];
}

export function clearanceDecision(row, now, window) {
  if (!window) return null;
  const arriving = row.kind === 'arrival';
  const offset = now - row.scheduledSeconds;
  // Decide inbound on final and outbound before lineup. Retest each frame for
  // unexpected incursions or changed lighting-clock rates during the movement.
  const clear = arriving ? row.endSeconds - row.scheduledSeconds : 8;
  if (offset < (arriving ? -42 : -48) || offset >= clear) return null;
  const entry = arriving ? -8 : -42;
  if (window[0] > clear - offset || window[1] < entry - offset) return null;
  if (arriving && offset < 0) return { phase: 'diverted', status: '跑道占用 · 备降' };
  if (!arriving && offset <= -42) return { phase: 'cancelled', status: '跑道占用 · 取消' };
  return { phase: 'withdrawn', status: '跑道占用 · 退出运行' };
}

// Demonstration flights use local clock seconds. The primary 787 can share
// their path both before final and after vacating the strip. Test the nearest
// point over a short lookahead, also when the local clock is held or sped up.
// These are model clearances, not real-world separation minima.
export function arrivalProximity(primary, other, clockRate) {
  if (!primary?.airliner || primary.arrived) return null;
  const dx = other.x - primary.x, dy = other.altitude - primary.altitude, dz = other.z - primary.z;
  const rate = Math.max(0, clockRate);
  const vx = other.speed * rate * Math.sin(other.heading) - primary.speed * Math.sin(primary.heading);
  const vz = primary.speed * Math.cos(primary.heading) - other.speed * rate * Math.cos(other.heading);
  const vy = (other.verticalSpeed || 0) * rate - (primary.verticalSpeed || 0);
  const closing = -(dx*vx + dy*vy + dz*vz);
  const airborne = !other.grounded && !primary.grounded;
  const horizon = Math.max(.32, (airborne ? 13 : 2.5) / Math.max(1, rate));
  const t = Math.max(0, Math.min(horizon, closing / Math.max(.001, vx*vx + vy*vy + vz*vz)));
  if (Math.hypot(dx + vx*t, dy + vy*t, dz + vz*t) >= (airborne ? 235 : 135)) return null;
  if (other.kind === 'arrival' && !other.grounded) return { phase: 'diverted', status: '进近间隔不足 · 备降' };
  return { phase: 'withdrawn', status: '保持间隔 · 退出运行' };
}
