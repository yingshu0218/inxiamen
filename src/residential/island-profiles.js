import profiles from './island-profiles.json' with { type: 'json' };
import xiaodongshan from './xiaodongshan.json' with { type: 'json' };
import andou from './andou.json' with { type: 'json' };
import villages from './island-villages.json' with { type: 'json' };
import roadClearances from './road-clearances.json' with { type: 'json' };
import { firstCorner, shapeKey } from '../survey-footprints.js';

const footprintsByCorner = new Map();
// Match the uncut input even when the older pass already cleared a main
// lane. Keep any surveyed height and facade attached to the original.
function register(entry, reviewed = false) {
  const outer = entry.rings[0];
  const corner = outer[firstCorner(outer)].join(',');
  if (!footprintsByCorner.has(corner)) footprintsByCorner.set(corner, new Map());
  const local = footprintsByCorner.get(corner);
  const key = shapeKey(entry.rings);
  local.set(key, reviewed ? { ...local.get(key), ...entry, verifiedLaneTrim: true } : entry);
}
for (const entry of profiles) register(entry);
for (const village of [xiaodongshan, andou, ...villages]) {
  for (const correction of village.corrections) register(correction, true);
}

// Exact obsolete footprints on the convention centre approaches and Lüling Road.
// An updated outline or different use must be reviewed again (roads-02).
for (const entry of roadClearances) register(entry);

// undefined keeps the incoming ordinary body, an empty array removes a verified
// duplicate or a cleared footprint. Replacements retain the observed roof gaps.
export function islandResidencePieces(building) {
  if (building.base || building.lot || building.surveyedVolume ||
      building.reviewedDistrict || building.neicuoaoRoof || building.streetFrontage) return;
  const outer = building.rings[0];
  const local = footprintsByCorner.get(outer[firstCorner(outer)].join(','));
  const entry = local?.get(shapeKey(building.rings));
  // Only an explicit, matching use may amend a non-residential parcel
  // inside a traced block. Each piece keeps the original classification.
  if (!entry || (entry.use != null ? building.use !== entry.use
      : building.use && building.use !== 1)) return;
  if (entry.retire) return [];
  const profile = entry.profile;
  const hasMappedHeight = profile?.heightEvidence === 'mapped-height' || profile?.heightEvidence === 'mapped-levels';
  return (entry.replacement ?? [building.rings]).map((rings, i) => ({
    ...building, rings,
    ...(entry.verifiedLaneTrim && { roofTone: entry.roofTones[i], verifiedLaneTrim: true }),
    use: profile ? 1 : building.use,
    height: entry.height ?? building.height,
    heightSource: hasMappedHeight ? 2 : building.heightSource,
    mappedHeight: hasMappedHeight || building.mappedHeight,
    residentialProfile: profile,
    correctedResidentialFootprint: !!entry.replacement,
  }));
}
