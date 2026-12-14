import { firstCorner, shapeKey } from './survey-footprints.js';
import survey from './residential-courts.json' with { type: 'json' };
import { containsResidentialFootprint, prepareResidentialParcel } from './residential-blocks.js';
import { inRing, prism, signedArea } from './scenery-mesh.js';

// archMaterial reads wall UVs in metres along each edge and above its base.
export const residentialWindowStyle = 20;

const courts = survey.sites.map(site => ({
  ...prepareResidentialParcel({ring:site.parcel, style:site.finish}), site,
}));

// The corner index avoids serializing unrelated footprints. The full shape
// comparison also tolerates a changed winding or starting vertex in a re-bake.
const boundaries = new Map();
function register(original, replacement) {
  const corner = original[firstCorner(original)].join(',');
  if (!boundaries.has(corner)) boundaries.set(corner,new Map());
  boundaries.get(corner).set(shapeKey([original]),replacement);
}
for (const {site} of courts) {
  for (const ring of site.boundaryRetire) register(ring,null);
  for (const volume of site.volumes) register(volume.ring,null);
}
for (const cut of survey.boundaryCuts) register(cut.original,cut.ring);

export function deduplicateResidentialFootprints(buildings,island) {
  if (!island) return buildings;
  const corners = new Map(), superseded = new Set();
  for (const building of buildings) {
    const [ring] = building.rings;
    if (building.base || !(building.use === 1 ||
      (!building.use && building.height < 72 && Math.abs(signedArea(ring)) < 1100))) continue;
    const corner = ring[firstCorner(ring)];
    const key = corner.join(',') + ',' + ring.length;
    const bucket = corners.get(key);
    if (!bucket) {
      corners.set(key,[building]);
      continue;
    }
    if (!inRing(...corner,island)) continue;
    const shape = shapeKey(building.rings);
    const at = bucket.findIndex(other => shapeKey(other.rings) === shape);
    if (at < 0) {
      bucket.push(building);
      continue;
    }
    const previous = bucket[at];
    if (building.heightSource > previous.heightSource) {
      superseded.add(previous);
      bucket[at] = building;
    } else {
      superseded.add(building);
    }
  }
  return buildings.filter(building => !superseded.has(building));
}

export function* applyResidentialCourts(buildings) {
  for (const building of buildings) {
    const [ring] = building.rings;
    const matches = boundaries.get(ring[firstCorner(ring)].join(','));
    const replacement = matches?.get(shapeKey(building.rings));
    if (replacement !== undefined) {
      if (replacement) yield {...building,rings:[replacement]};
      continue;
    }

    // The reviewed parcel owns its interiors, including paths and yards.
    const owned = courts.some(court => containsResidentialFootprint(court,ring));
    if (!owned) yield building;
  }
  for (const court of courts) {
    for (const volume of court.site.volumes) {
      yield {
        rings:[volume.ring], use:1, base:0, height:volume.eaves, reviewedDistrict:true,
        residentialFinish:court.finish, surveyedVolume:volume,
      };
    }
  }
}

export function drawCourtyardVolume(batch,building,bottom,eaves,wall,roof,seed,index) {
  const {ring,heads,kind} = building.surveyedVolume;
  const wallStyle = kind === 'home' ? residentialWindowStyle : 1;
  prism(batch,ring,bottom,eaves,wall,roof,wallStyle,seed,0,22);
  index.add(ring,eaves);
  for (const head of heads) {
    const top = eaves + head.rise;
    prism(batch,head.ring,eaves,top,wall,roof,0,seed,0,22);
    index.add(head.ring,top);
  }
}
