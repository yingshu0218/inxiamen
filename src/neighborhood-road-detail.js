import { MeshBatch } from './scenery-mesh.js';
import { pavementHeightAt } from './road-pavement.js';

// Each pair terminates at the photographed curb or an existing entrance
// apron. The crossing stripes are confined to the Wuyuan Bay Road pavement.
export const neighborhoodWalkLinks = [
  { name: '体育中心东门接育秀路', from: [-1892.1, -1007.7], to: [-1901.2, -1010.1], width: 3.2 },
  { name: '木浦路西口北侧步道', from: [5578.4, -5815.8], to: [5588.4, -5780.4], width: 2.2 },
  { name: '木浦路西口南侧步道', from: [5604.1, -5745], to: [5612.7, -5717.5], width: 2.2 },
  { name: '高林居住区北侧支路东角', from: [4858.5, -3967], to: [4874, -3944.3], width: 2.4 },
];

export const neighborhoodCrossings = [
  { point: [5592.4, -5795.5], roadTangent: [.25, .968], width: 11 },
  { point: [5604.3, -5751.8], roadTangent: [.285, .959], width: 11 },
];

export function addNeighborhoodStreetDetails(parent, geo, material) {
  const walks = new MeshBatch();
  for (const { from, to, width } of neighborhoodWalkLinks) {
    const dx = to[0] - from[0], dz = to[1] - from[1], length = Math.hypot(dx, dz);
    const nx = -dz / length, nz = dx / length, divisions = Math.ceil(length / 2);
    const edge = (t, sign, lower = false) => {
      const x = from[0] + dx * t + nx * width / 2 * sign;
      const z = from[1] + dz * t + nz * width / 2 * sign;
      const datum = geo.roadTerrainAt(x, z);
      const curb = lower ? .38 : .40 + .12 * Math.min(1, length * t / 3);
      return [x, datum + curb, z];
    };
    for (let i = 0; i < divisions; i++) {
      const a = i / divisions, b = (i + 1) / divisions;
      walks.top([edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1)], '#bcb5a1');
      for (const sign of [-1, 1]) {
        walks.face([edge(a, sign), edge(b, sign), edge(b, sign, true), edge(a, sign, true)], '#9c9786');
      }
    }
  }
  walks.finish(parent, material, '官任育秀与五缘湾 · 路缘及门前步道');
  const paint = new MeshBatch();
  for (const { point: [x, z], roadTangent: [ux, uz], width } of neighborhoodCrossings) {
    const at = (along, side) => {
      const px = x + along * ux - side * uz, pz = z + along * uz + side * ux;
      const y = pavementHeightAt(geo, px, pz, geo.roadTerrainAt(px,pz) + .4);
      return y === null ? null : [px, y + .028, pz];
    };
    for (let side = -width / 2; side + .44 <= width / 2; side += .86) {
      const band = [at(-1.6, side), at(-1.6, side + .44), at(1.6, side + .44), at(1.6, side)];
      if (band.every(Boolean)) paint.top(band, '#ddd9c8');
    }
  }
  paint.finish(parent, material, '五缘湾道木浦路口 · 地面过街');
}
