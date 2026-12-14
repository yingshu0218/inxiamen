import { containsResidentialFootprint, prepareResidentialParcel } from './residential-blocks.js';
import sites from './public-service-sites.json' with { type: 'json' };
import { firstCorner, shapeKey } from './survey-footprints.js';

export const publicServiceSites = sites;

// An authored building implicitly replaces an identical ordinary footprint.
// Explicit retire records can replace a displaced footprint or retain its adjoining wings.
export function createPublicServiceFootprintFilter(sites) {
  const corners = new Map(), masks = [];
  function register({rings,base=0,keep=[]}) {
    const ring = rings[0], corner = ring[firstCorner(ring)].join(',');
    if (!corners.has(corner)) corners.set(corner,new Map());
    corners.get(corner).set(Math.round(base*10)+'/'+shapeKey(rings),keep);
  }
  for (const site of sites) {
    for (const building of site.buildings) register(building);
    for (const area of [...site.buildings,...(site.reserved ?? [])]) {
      const [ring,...holes] = area.rings;
      masks.push({...prepareResidentialParcel({ring,holes}),base:Math.round((area.base ?? 0)*10)});
    }
  }
  for (const site of sites) {
    for (const original of site.retire ?? []) register(original);
  }
  return building => {
    if ((!masks.length && !corners.size) || building.surveyedVolume || building.lot || building.neicuoaoRoof) return;
    const ring = building.rings[0], rules = corners.get(ring[firstCorner(ring)].join(','));
    const base = Math.round((building.base ?? 0)*10);
    const exact = rules?.get(base+'/'+shapeKey(building.rings));
    if (exact !== undefined) return exact;
    if (masks.some(mask => mask.base===base && containsResidentialFootprint(mask,ring))) return [];
  };
}

export const publicServiceFootprintPieces = createPublicServiceFootprintFilter(publicServiceSites);
