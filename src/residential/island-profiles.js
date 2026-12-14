import profiles from './island-profiles.json' with { type: 'json' };
import { firstCorner, shapeKey } from '../survey-footprints.js';

const footprintsByCorner = new Map();
for (const entry of profiles) {
  const outer = entry.rings[0];
  const corner = outer[firstCorner(outer)].join(',');
  if (!footprintsByCorner.has(corner)) footprintsByCorner.set(corner, new Map());
  footprintsByCorner.get(corner).set(shapeKey(entry.rings), entry);
}

// undefined keeps the incoming ordinary body, an empty array removes a verified
// duplicate, and replacement arrays keep a separate piece on each side of an alley.
export function islandResidencePieces(building) {
  if (building.base || building.lot || building.surveyedVolume ||
      building.reviewedDistrict || building.neicuoaoRoof || building.streetFrontage ||
      (building.use && building.use !== 1)) return;
  const outer = building.rings[0];
  const local = footprintsByCorner.get(outer[firstCorner(outer)].join(','));
  const entry = local?.get(shapeKey(building.rings));
  if (!entry) return;
  if (entry.retire) return [];
  const profile = entry.profile;
  const hasMappedHeight = profile?.heightEvidence === 'mapped-height' || profile?.heightEvidence === 'mapped-levels';
  return (entry.replacement ?? [building.rings]).map(rings => ({
    ...building, rings,
    use: profile ? 1 : building.use,
    height: entry.height ?? building.height,
    heightSource: hasMappedHeight ? 2 : building.heightSource,
    mappedHeight: hasMappedHeight || building.mappedHeight,
    residentialProfile: profile,
    correctedResidentialFootprint: !!entry.replacement,
  }));
}
