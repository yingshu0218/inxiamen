import survey from './street-frontage-survey.json' with { type: 'json' };
import mappedSidewalks from './mapped-street-sidewalks.json' with { type: 'json' };
import { MeshBatch, mix } from './scenery-mesh.js';
import { paveFootprint } from './landmark-forms.js';

const frontageWays = new Map();
for (const frontage of survey.frontages) {
  if (!frontageWays.has(frontage.way)) frontageWays.set(frontage.way, []);
  frontageWays.get(frontage.way).push(frontage);
}

const sidewalkCorrections = new Map(survey.sidewalkCorrections.map(edit => [edit.record.join(','), edit]));
const mappedWalkKeys = new Set(mappedSidewalks.map(({ record }) => record.join(',')));
const pinnedKeys = new Set([...survey.lanes.flatMap(({ records }) => records).map(record => record.join(',')),
  ...mappedWalkKeys, ...sidewalkCorrections.keys()]);
export const isPinnedStreetRecord = record => record[0] <= 1 && pinnedKeys.has(record.join(','));
export const pinnedStreetRecords = [
  ...survey.lanes.map(({ width, records: [record], points = record.slice(3), terminal }) =>
    Object.assign([...record.slice(0,3), ...points], { localLaneWidth: width, localLaneTerminal: terminal })),
  ...mappedSidewalks.map(({ record, osm, surface }) => {
    const edit = sidewalkCorrections.get(record.join(','));
    return Object.assign(edit ? [...record.slice(0,3), ...edit.points] : [...record],
      { sidewalk: { osm, surface }, sidewalkNarrow: edit?.narrow });
  }),
  ...survey.sidewalkCorrections.filter(({ record, points }) => points.length > 0 && !mappedWalkKeys.has(record.join(',')))
    .map(({ record, points }) => [...record.slice(0,3), ...points]),
];

export function buildLocalLaneJoins(parent, geo, material) {
  for (const { name, ring, color } of survey.laneJoins) {
    const batch = new MeshBatch();
    // The polygon owns the former overlap. Its edges are the pinned lanes' end caps.
    paveFootprint(batch, ring, (x, z) => geo.roadTerrainAt(x, z) + .39, color, 0, 0);
    const mesh = batch.finish(parent, material, `滨海街巷 · ${name}`);
    mesh.receiveShadow = true;
  }
}

export function mappedSidewalkFinish(surface) {
  if (surface === 'asphalt') return ['#96938a', 0];
  if (surface === 'concrete') return ['#b2aea0', 0];
  if (surface === 'paving_stones') return ['#b4ac98', 17];
  return ['#a9a69a', 0];
}

function nearestStation(points, target) {
  let minimum = Infinity, station = 0, distance = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1], [ex, ez] = points[i];
    const dx = ex - x, dz = ez - z, length = Math.hypot(dx, dz);
    if (length === 0) continue;
    const u = Math.max(0, Math.min(1, ((target[0] - x) * dx + (target[1] - z) * dz) / (length * length)));
    const separation = Math.hypot(target[0] - x - u * dx, target[1] - z - u * dz);
    if (separation < minimum) {
      minimum = separation;
      station = distance + u * length;
    }
    distance += length;
  }
  return station;
}

export function streetFrontageProfiles(way) {
  const rows = frontageWays.get(way?.id);
  if (!rows) return [];
  const station = point => nearestStation(way.points, point);
  return rows.map(({ from, to, aprons = [], ...profile }) => ({
    ...profile,
    range: [station(from), station(to)].sort((a, b) => a - b),
    slots: aprons.map(({ center, width }) => {
      const middle = station(center);
      return [middle - width / 2, middle + width / 2];
    }),
  }));
}

const surfaces = {
  curb: { color: '#b5b3a5', pattern: 0 },
  planted: { color: '#788661', pattern: 0 },
  paving: { color: '#b6b09c', pattern: 17 },
  apron: { color: '#aaa496', pattern: 17 },
};

// Road edge heights come from the same cross-sections as the carriageway mesh.
export function buildStreetFrontage(parent, geo, material, profiles, sections) {
  for (const { id, side, bands, range, slots } of profiles) {
    const batch = new MeshBatch();
    let length = 0;
    for (let i = 1; i < sections.length; i++) {
      const previous = sections[i - 1], current = sections[i];
      if (!previous || !current) continue;
      const start = Math.max(previous.station, range[0]);
      const end = Math.min(current.station, range[1]);
      if (end <= start) continue;
      // Include the shoulders of the lowered curb so the footway stays continuous.
      const cuts = [start, end];
      for (const [left, right] of slots) {
        for (const cut of [left - 1.5, left, right, right + 1.5]) {
          if (start < cut && cut < end) cuts.push(cut);
        }
      }
      cuts.sort((a, b) => a - b);
      const sample = (station, offset, rise) => {
        const u = (station - previous.station) / (current.station - previous.station);
        const [x, , z] = previous[side].map((value, index) => mix(value, current[side][index], u));
        const px = mix(previous.p[0], current.p[0], u), pz = mix(previous.p[1], current.p[1], u);
        const d = Math.hypot(x - px, z - pz);
        const wx = x + (x - px) / d * offset, wz = z + (z - pz) / d * offset;
        return [wx, geo.roadTerrainAt(wx, wz) + 0.39 + rise, wz];
      };
      const riseAt = station => {
        let lowered = 1;
        for (const [left, right] of slots) {
          const gap = Math.max(left - station, station - right, 0);
          lowered = Math.min(lowered, gap / 1.5);
        }
        return mix(0.026, 0.145, lowered);
      };
      for (let j = 1; j < cuts.length; j++) {
        const a = cuts[j - 1], b = cuts[j];
        if (b - a < 0.001) continue;
        const ar = riseAt(a), br = riseAt(b);
        const lowered = slots.some(([left, right]) => left < (a + b) / 2 && (a + b) / 2 < right);
        const curb = [sample(a, 0, ar), sample(b, 0, br)];
        const face = [sample(a, 0, 0), sample(b, 0, 0), curb[1], curb[0]];
        batch.face(side === 'hi' ? face : face.toReversed(), '#9e9d92');
        let offset = 0;
        for (const [name, width] of [['curb', .18], ...bands]) {
          const finish = surfaces[lowered && name !== 'curb' ? 'apron' : name];
          const lip = name === 'planted' && !lowered ? -.025 : 0;
          const outer = offset + width;
          const uv = [[a, offset], [a, outer], [b, outer], [b, offset]];
          batch.top([sample(a, offset, ar + lip), sample(a, outer, ar + lip),
            sample(b, outer, br + lip), sample(b, offset, br + lip)], finish.color, finish.pattern, 0, uv);
          offset = outer;
        }
        length += b - a;
      }
    }
    const mesh = batch.finish(parent, material, `街边过渡 · ${id}`);
    if (mesh) {
      mesh.receiveShadow = true;
      mesh.userData.roadsideLength = length;
    }
  }
}
