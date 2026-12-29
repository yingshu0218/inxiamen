// Published scene state only. Simulation, mesh visibility and clock ownership
// stay with the existing game loop and each mode's scene implementation.
export const TRANSPORT_MODES = Object.freeze(['bus', 'taxi', 'metro', 'brt', 'ferry', 'air', 'train', 'walk', 'vessel']);

export function createPublicTransport() {
  const providers = new Map();

  function rows(mode, method) {
    const result = [];
    for (const key of mode === undefined ? TRANSPORT_MODES : [mode]) {
      const provider = providers.get(key);
      if (!provider) continue;
      for (const row of provider[method]()) {
        result.push({ ...row, mode: key });
      }
    }
    return result;
  }

  return {
    register(mode, provider) {
      if (!TRANSPORT_MODES.includes(mode)) throw new RangeError('Unknown public transport mode: ' + mode);
      providers.set(mode, provider);
    },
    getVehicles: mode => rows(mode, 'getVehicles'),
    getTimetable(mode) {
      const timetable = rows(mode, 'getTimetable');
      if (mode === undefined) {
        const eventTime = row => row.effectiveSeconds ?? row.scheduledSeconds ?? Infinity;
        timetable.sort((a, b) => eventTime(a) - eventTime(b));
      }
      return timetable;
    },
    getTarget(mode, id) {
      const target = providers.get(mode)?.getTarget(id);
      if (!target || target.followable === false ||
          ![target.x, target.altitude, target.z, target.heading].every(Number.isFinite)) return null;
      return { ...target, mode, followable: true };
    },
  };
}

export function createAirTransportProvider(traffic, helicopter) {
  function flightRow(flight) {
    return {
      ...flight,
      label: [flight.flightNumber,flight.airlineName,flight.typeLabel].filter(Boolean).join(' · '),
      nextStop: flight.destination,
      followable: flight.active && flight.phase !== 'parked',
    };
  }
  return {
    getVehicles() {
      const rows = traffic.getActiveAircraft().filter(flight => flight.phase !== 'parked').map(flightRow);
      if (helicopter) rows.unshift({ ...helicopter.target });
      return rows;
    },
    getTimetable: () => traffic.getTimetable().map(flightRow),
    getTarget(id) {
      if (helicopter && id === helicopter.target.id) return { ...helicopter.target };
      const flight = traffic.getTarget(id);
      return flight && flight.phase !== 'parked' ? flightRow(flight) : null;
    },
  };
}

// A small selection of scene objects without a published departure board.
// Publish from simulation updates only. No mesh lookup or clock step on reads.
export function sceneTargets(){
  let rows=[];
  return {
    publish(next){rows=next;},
    getVehicles:()=>rows,
    getTimetable:()=>[],
    getTarget:id=>rows.find(r=>r.id===id)??null,
  };
}
