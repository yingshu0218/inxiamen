// XMC1 geometry keys remain valid when the shared file is reordered.
const footprintKey = rings => rings.map(ring => ring.join(';')).join('|');

export function surveyedFootprintFilter({ bounds:[west,north,east,south], retire }) {
  const footprints = new Set(retire.map(({ rings }) => footprintKey(rings)));
  return ({ rings }) => {
    const [x,z] = rings[0][0];
    return x>=west && x<=east && z>=north && z<=south && footprints.has(footprintKey(rings));
  };
}

// XMC1 footprints can contain both directions and different starting corners.
export function firstCorner(ring) {
  let first = 0;
  for (let i=1; i<ring.length; i++) {
    const [x,z] = ring[i], [bestX,bestZ] = ring[first];
    if (x < bestX || (x === bestX && z < bestZ)) first = i;
  }
  return first;
}

function canonicalRing(ring) {
  const first = firstCorner(ring);
  const ordered = ring.slice(first).concat(ring.slice(0,first));
  const forward = JSON.stringify(ordered);
  const reverse = JSON.stringify([ordered[0],...ordered.slice(1).reverse()]);
  return forward < reverse ? forward : reverse;
}
export const shapeKey = ([outer,...holes]) =>
  JSON.stringify([canonicalRing(outer),...holes.map(canonicalRing).sort()]);
