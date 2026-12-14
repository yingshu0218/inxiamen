const mod = (v, m) => ((v % m) + m) % m;

export function segmentAt(rows, value, property) {
  let start = 0, end = rows.length;
  while (end - start > 1) {
    const middle = Math.floor((start + end) / 2);
    if (rows[middle][property] <= value) start = middle;
    else end = middle;
  }
  return start;
}

export function transitSchedule({ events, returnAt }, {
  speed = 13.6, acceleration = 1.22, braking = 1.58, headway = 150,
} = {}) {
  // Clamp boundary speeds in both directions so short turns and stop approaches can be driven continuously.
  for (let i = 1; i < events.length; i++) {
    const a = events[i - 1], b = events[i];
    b.speed = Math.min(b.speed, Math.sqrt(a.speed ** 2 + 2 * acceleration * (b.s - a.s)));
  }
  for (let i = events.length - 2; i >= 0; i--) {
    const a = events[i], b = events[i + 1];
    a.speed = Math.min(a.speed, Math.sqrt(b.speed ** 2 + 2 * braking * (b.s - a.s)));
  }
  const runs = events.slice(1).map((b, i) => {
    const a = events[i], distance = b.s - a.s;
    const peak = Math.min(speed, Math.sqrt((2 * distance * acceleration * braking +
      braking * a.speed ** 2 + acceleration * b.speed ** 2) / (acceleration + braking)));
    const up = (peak - a.speed) / acceleration;
    const down = (peak - b.speed) / braking;
    const climb = (a.speed + peak) * up / 2;
    const steady = Math.max(0, distance - climb - (b.speed + peak) * down / 2) / peak;
    return { up, down, climb, steady, peak, duration: up + steady + down };
  });
  const runTime = runs.reduce((sum, run, i) => sum + run.duration + events[i].dwell, 0);
  // The layover at the outer terminal aligns returns to the same headway as departures.
  const fleet = Math.ceil(runTime / headway), period = fleet * headway;
  events.find(e => e.terminal).dwell += period - runTime;
  const departures = new Map(), phases = [];
  let time = 0;
  for (const [i, run] of runs.entries()) {
    const a = events[i], b = events[i + 1];
    if (a.dwell) {
      phases.push({ time, duration: a.dwell, s: a.s, dwell: true, station: a.name });
      if (!departures.has(a.name)) departures.set(a.name, time);
      time += a.dwell;
    }
    phases.push({ time, s: a.s, startSpeed: a.speed, goal: b.s, ...run });
    time += run.duration;
  }

  const stops = phases.filter(p => p.dwell);
  for (const phase of phases) {
    const next = stops.find(p => p.time > phase.time && p.station !== phase.station) ?? stops[0];
    const departure = phase.dwell ? phase : next;
    phase.nextStop = next.station;
    phase.departure = departure.time + departure.duration + (departure.time < phase.time ? period : 0);
  }

  function at(value, out) {
    const t = mod(value, period), phase = phases[segmentAt(phases, t, 'time')];
    const elapsed = t - phase.time;
    out.station = phase.station ?? null;
    out.nextStop = phase.nextStop;
    out.secondsToDeparture = phase.departure - t;
    if (phase.dwell) {
      out.speed = 0;
      out.phase = elapsed < .64 ? 'opening' : phase.duration - elapsed <= .72 ? 'closing' : 'boarding';
      out.s = phase.s;
      out.opening = Math.min(1, elapsed / .64, (phase.duration - elapsed) / .72);
      out.braking = true;
    } else if (elapsed < phase.up) {
      out.speed = phase.startSpeed + acceleration * elapsed;
      out.phase = 'accelerating';
      out.s = phase.s + elapsed * (phase.startSpeed + .5 * acceleration * elapsed);
      out.opening = 0;
      out.braking = false;
    } else if (elapsed < phase.up + phase.steady) {
      out.speed = phase.peak;
      out.phase = 'running';
      out.s = phase.s + phase.climb + phase.peak * (elapsed - phase.up);
      out.opening = 0;
      out.braking = false;
    } else {
      const remaining = Math.max(0, phase.duration - elapsed);
      const nextSpeed = phase.peak - braking * phase.down;
      out.speed = nextSpeed + braking * remaining;
      out.phase = 'braking';
      out.s = phase.goal - remaining * (nextSpeed + .5 * braking * remaining);
      out.opening = 0;
      out.braking = phase.down > 1;
    }
    out.returning = out.s >= returnAt;
  }
  return { at, fleet, period, departures, stops };
}

const phaseLabels = {
  opening: '开门', boarding: '停站', closing: '关门', accelerating: '加速驶离',
  running: '运行', braking: '减速',
};

export function serviceStatus(state, stop, level) {
  return [stop, phaseLabels[state.phase], level].filter(Boolean).join(' · ');
}

// The renderer owns its mutable frame buffers. Menu reads always return snapshots.
export function transportRows(rows) {
  const byId = new Map(rows.map(row => [row.id, row]));
  return {
    getVehicles: () => rows.filter(row => row.active).map(row => ({ ...row })),
    getTimetable: () => rows.filter(row => row.active).map(row => ({ ...row }))
      .sort((a, b) => a.scheduledSeconds - b.scheduledSeconds),
    getTarget(id) {
      const row = byId.get(id);
      return row?.active && row.followable ? { ...row } : null;
    },
  };
}
