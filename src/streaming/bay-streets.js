import {MeshBatch, litSurface} from '../scenery-mesh.js';
import {registerStreetSurface} from '../scenery-streets.js';

const surfaces = [
  ['#636b6c', litSurface.streetAsphalt],
  ['#a69f90', 17],
  ['#baa88c', 17],
  ['#e6dfc4', 0]
];

// Close only the exposed perimeter of the pier deck. Opposite half-edges
// are shared with the surface itself, so the interior never gets a skirt.
function closePierEdges(batch, points, indices) {
  const edges = new Map();
  for (let j=0; j<indices.length; j+=3) {
    for (let k=0; k<3; k++) {
      const a=indices[j+k], b=indices[j+(k+1)%3];
      const x=(points[a][0]+points[b][0])*.5, z=(points[a][2]+points[b][2])*.5;
      if (x < -8920 || x > -8290 || z < 2300 || z > 3660) continue;
      const key=Math.min(a,b)*points.length+Math.max(a,b);
      if (!edges.delete(key)) edges.set(key,[a,b]);
    }
  }
  for (const [i,j] of edges.values()) {
    const a=points[i], b=points[j];
    batch.face([b,a,[a[0],-.4,a[2]],[b[0],-.4,b[2]]], '#807d72');
  }
}

// Keep the large landing corridor out of the core street packet. Each mesh
// can be culled independently, but its pavement is always available to the
// vegetation mask and ground queries, including on the first approach frame.
export async function addBayStreets(cells, group, geo, material, checkpoint) {
  for (const [column, row, layers] of cells) {
    const batch = new MeshBatch();
    for (const [i, [points, indices]] of layers.entries()) {
      if (!indices.length) continue;
      const [color, style] = surfaces[i];
      for (const p of points) {
        p[0] *= .001;
        p[1] *= .001;
        p[2] *= .001;
      }
      if (i===1 && column===3 && row>=2) closePierEdges(batch,points,indices);
      batch.indexedSurface(points, points.map(() => [0, 1, 0]), indices, color, style, 0,
        points.map(([x, , z]) => [x, z]));
    }
    const mesh = batch.finish(group, material, `海沧进近街网 · ${column},${row}`);
    mesh.receiveShadow = true;
    registerStreetSurface(geo, mesh);
    await checkpoint();
  }
}
