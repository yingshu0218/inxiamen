import { MeshBatch, litSurface, prism, ringRect } from '../scenery-mesh.js';
import yards from './bay-yards.json' with {type:'json'};

const cargo = ['#9e5442','#974841','#41627a','#647c8b','#cfb995','#ad7651','#9e9c90','#65807c'];

export function buildBayYards(parent, geo, material, obstacles) {
  const gates = new MeshBatch();
  for (const [index, [ring, posts]] of yards.gates.entries()) {
    // These are overhead canopies. Only the supports occupy the roadway level.
    const top = Math.max(...ring.map(([x,z]) => geo.roadTerrainAt(x,z))) + (index < 3 ? 11.6 : 8.8);
    const panel = index < 2 || index === 5;
    prism(gates, ring, top-1.2, top, '#adb2ac', panel ? '#44525f' : '#b9b9ac',
      0, 0, 0, litSurface.railRoof);
    for (const [x,z] of posts) {
      const leg = ringRect(x,z,1.12,1.12);
      prism(gates, leg, geo.roadTerrainAt(x,z)-.5, top-1.15, '#b4b2a5', '#a9a99e');
      obstacles.add(leg, top);
    }
  }
  gates.finish(parent, material, '海沧港区查验棚').receiveShadow = true;

  const groups = new Map();
  for (const [east, south, degrees, count, color] of yards.stacks) {
    const x=east/10, z=south/10;
    const tile=Math.floor(x/1080)+','+Math.floor(z/1080);
    if (!groups.has(tile)) groups.set(tile, new MeshBatch());
    const ring=ringRect(x,z,12.2,7.35,degrees*Math.PI/180);
    const floor=geo.roadTerrainAt(x,z), top=floor+2.59*count;
    const paint=cargo[color];
    prism(groups.get(tile), ring, floor-2.4, top, paint, paint,
      litSurface.railRoof, 0, 0, litSurface.railRoof);
    obstacles.add(ring, top);
  }
  for (const [tile, batch] of groups) {
    batch.finish(parent, material, '海沧港区箱列 · '+tile).receiveShadow = true;
  }
}
