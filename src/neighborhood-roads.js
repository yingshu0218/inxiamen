import survey from './neighborhood-road-survey.json' with { type: 'json' };

export const neighborhoodWays = survey.ways;
export const neighborhoodRoutedWays = neighborhoodWays.filter(way => way.routable !== false);
export const neighborhoodTurnRestrictions = survey.restrictions;
const retiredLegacyRows = new Set(survey.retiredLegacyRows.map(row => row.join(',')));

export function withNeighborhoodJoins(way) {
  const joins = survey.existingJoins[way.id];
  if (!joins) return way;
  const byIndex = new Map([...way.joins, ...joins]);
  return { ...way, joins: [...byIndex].sort(([a], [b]) => a - b) };
}

// The streamed rows predate the district survey and have no OSM IDs. Match
// only co-directed surface records, with a different elevation kept intact.
const binSize = 48;
const tolerance = 2.8;
const bins = new Map();
const cell = value => Math.floor(value / binSize);
const key = (x, z) => x + ',' + z;
for (const way of neighborhoodWays) {
  for (let i = 1; i < way.points.length; i++) {
    const [x, z] = way.points[i - 1], [ex, ez] = way.points[i];
    const length = Math.hypot(ex - x, ez - z);
    if (length < .05) continue;
    const segment = { x, z, ux: (ex - x) / length, uz: (ez - z) / length, length };
    for (let a = cell(Math.min(x, ex) - tolerance); a <= cell(Math.max(x, ex) + tolerance); a++) {
      for (let b = cell(Math.min(z, ez) - tolerance); b <= cell(Math.max(z, ez) + tolerance); b++) {
        const id = key(a, b);
        if (!bins.has(id)) bins.set(id, []);
        bins.get(id).push(segment);
      }
    }
  }
}

const districts = [
  [-5090, -3950, -165, 340], [-2870, -800, -1960, -865],
  [4280, 6160, -6490, -2240],
];

export function neighborhoodStreetFragments(record) {
  const [kind, flags, layer, ...flat] = record;
  if (record.way || kind < 0 || flags & 5 || layer !== 0) return [record];
  if (record.length === 7 && retiredLegacyRows.has(record.join(','))) return [];
  if (!districts.some(([west, east, north, south]) =>
    flat.some((value, i) => i % 2 === 0 && value >= west && value <= east &&
      flat[i + 1] >= north && flat[i + 1] <= south))) return [record];

  const fragments = [];
  let retained = [], replaced = false;
  const append = (x, z) => {
    if (retained.at(-2) !== x || retained.at(-1) !== z) retained.push(x, z);
  };
  const close = () => {
    if (retained.length >= 4) fragments.push([kind, flags, layer, ...retained]);
    retained = [];
  };
  for (let i = 2; i < flat.length; i += 2) {
    const x = flat[i - 2], z = flat[i - 1], dx = flat[i] - x, dz = flat[i + 1] - z;
    const length = Math.hypot(dx, dz);
    if (length < .05) continue;
    const n = Math.ceil(length / 3);
    for (let j = 0; j < n; j++) {
      const t = (j + .5) / n, px = x + dx * t, pz = z + dz * t;
      const covered = bins.get(key(cell(px), cell(pz)))?.some(s => {
        if (Math.abs(s.ux * dx + s.uz * dz) < .94 * length) return false;
        const along = Math.max(0, Math.min(s.length, (px - s.x) * s.ux + (pz - s.z) * s.uz));
        return Math.hypot(px - s.x - along * s.ux, pz - s.z - along * s.uz) < tolerance;
      });
      if (covered) {
        replaced = true;
        close();
      } else {
        append(x + dx * j / n, z + dz * j / n);
        append(x + dx * (j + 1) / n, z + dz * (j + 1) / n);
      }
    }
  }
  close();
  return replaced ? fragments : [record];
}
