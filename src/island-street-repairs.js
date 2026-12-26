import divided from './island-divided-sections.json' with { type: 'json' };
import repairs from './island-street-repairs.json' with { type: 'json' };

// Reviewed residuals from the anonymous street tiles, after both survey
// passes. Key the *whole* row, including level, ramp flags and direction.
// A changed source must be reviewed again, not removed by proximity.
const replacements = new Map(), sections = new Map();
const starts = new Set(), adjustedStarts = new Set();
for (const {source, points, width, lanes, taper} of Object.values(repairs).flat()) {
  starts.add(source[3]);
  const row = points && [...source.slice(0,3), ...points.flat()];
  replacements.set(source.join(','), row ?? null);
  if (row) {
    adjustedStarts.add(row[3]);
    // Positive lengths narrow the start, negative ones the end. Stop
    // the paint before the oblique nose enters the adjoining surface.
    const nose = taper > 0 ? points[0] : taper < 0 ? points.at(-1) : null;
    sections.set(row.join(','), {width, lanes, nose, taper: Math.abs(taper ?? 0)});
  }
}

// Opposing traces from the anonymous tiles were both given a full road
// width. Match the complete directed record, including bridge and layer.
for(const [row,width,lanes] of divided){
  adjustedStarts.add(row[3]);
  sections.set(row.join(','),{width,lanes});
}

export function correctedStreet(row) {
  if (!starts.has(row[3])) return row;
  const replacement = replacements.get(row.join(','));
  return replacement === undefined ? row : replacement;
}

// Stored tile rows are plain arrays. Recover the cross section on either
// the offline bake or the live fallback, without assigning a synthetic OSM ID.
export function streetSection(row) {
  if (!row.way && adjustedStarts.has(row[3])) return sections.get(row.join(','));
}

// On Hubin South the outer traffic is separated by a narrow planted strip.
// Use the actual edge stations of the divided road; a second independent
// wide strip crossed through trees and painted right over the through lanes.
const hubinSides = new Map([
  [404848630, [98, 1244]], [551785540, [56, 1212]],
  [404848631, [124, 924]], [435316238, [966, 1779]],
]);

export function hubinSideLane(way, station, at) {
  const limits = hubinSides.get(way?.id);
  if (!limits) return;
  // The old façades near the west end pinch out the service lane.
  // Bring it back into the carriageway ahead of the obstruction.
  const west = way.id === 551785540 ? Math.abs(station-492)-16 : Infinity;
  const distance = Math.min(station-limits[0], limits[1]-station, west);
  const fraction = Math.max(0,Math.min(1,distance/35));
  const median = way.id === 404848631 ? .28+Math.abs(station-526)/52 : 1;
  const split = Math.max(0,Math.min(1,median,(distance-33)/16));
  const inner = way.width/2 + 1.65*split;
  return {fraction, split, inside:at(inner), outside:at(inner+3.65*fraction)};
}
