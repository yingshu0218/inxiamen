import { MeshBatch, box, cylinder, litSurface, prism, ringRect } from '../scenery-mesh.js';
import yards from './bay-yards.json' with {type:'json'};

const cargo = ['#9e5442','#974841','#41627a','#647c8b','#cfb995','#ad7651','#9e9c90','#65807c'];

// A suspended deck with a concrete slab and open landings. Its upper
// surface is part of the walkable street mesh (see tools/bay_links.py).
function promenade(parent, material) {
  const batch = new MeshBatch();
  const deck = 2.56;
  for (const slab of yards.boardwalk.slabs) {
    prism(batch,slab,deck-.36,deck-.055,'#908a7e','#bcb4a6');
  }
  for (const [x,z] of yards.boardwalk.canopies) {
    const phase = -.26;
    for (let i=0; i<6; i++) {
      const a=phase+i*Math.PI/3;
      cylinder(batch,x+7.1*Math.cos(a),z+7.1*Math.sin(a),deck-.1,deck+3.85,
        .23,.21,'#b1a899',8);
    }
    cylinder(batch,x,z,deck+3.75,deck+4.05,8.9,9.2,'#c4baa2',6,phase);
    cylinder(batch,x,z,deck+4.05,deck+5.1,9.2,2.2,'#958c78',6,phase,'#c7bba5');
  }
  for (const [x,z] of yards.boardwalk.piles) {
    cylinder(batch, x, z, -1.2, deck-.29, .40, .40, '#77766f', 8);
    cylinder(batch, x, z, deck-.66, deck-.12, .78, .90, '#999589', 8);
  }
  for (const run of yards.boardwalk.rails) {
    for (let j=1; j<run.length; j++) {
      const [x,z] = run[j-1], [u,v] = run[j];
      const length = Math.hypot(u-x,v-z);
      const heading = Math.atan2(v-z,u-x);
      const beam = (width,low,high,paint) => box(batch,(x+u)/2,(z+v)/2,
        length+.018,width,deck+low,deck+high,paint,paint,0,0,heading);
      beam(.17,-.38,.075,'#a09a8c');
      beam(.095,.52,.60,'#707575');
      beam(.13,1.02,1.14,'#cbbfa6');
      const n = Math.ceil(length/3.6);
      for (let i=0; i<n; i++) {
        box(batch,x+(u-x)*i/n,z+(v-z)*i/n,.11,.11,deck,deck+1.1,'#717779','#b4b3ae');
      }
    }
  }
  batch.finish(parent, material, '海沧滨水栈道').receiveShadow = true;
}

// The circular water polygons in the treatment works are walled basins.
function clarifiers(parent, geo, material, obstacles) {
  const batch = new MeshBatch();
  for (const [x,z,r] of yards.basins) {
    const ring = Array.from({length:32}, (_,i) => {
      const a=i*Math.PI/16;
      return [x+r*Math.cos(a),z+r*Math.sin(a)];
    });
    const heights = ring.map(([u,v]) => geo.roadTerrainAt(u,v));
    const y = Math.max(geo.roadTerrainAt(x,z),...heights)+.85;
    cylinder(batch,x,z,Math.min(...heights)-1,y,r,r,'#999888',32,0,'#bfbfae');
    cylinder(batch,x,z,y-.04,y+.06,r-1.3,r-1.3,'#536862',32);
    cylinder(batch,x,z,y,y+.88,1.6,1.6,'#b9b8a3',12);
    const a=(x+z)*.071;
    box(batch,x+Math.cos(a)*r/2,z+Math.sin(a)*r/2,r,1.45,y+.38,y+.77,
      '#807b72','#cec7b6',0,0,a);
    obstacles.add(ring,y+.88);
  }
  batch.finish(parent,material,'海沧沉淀池').receiveShadow = true;
}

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
  for (const [i, ring] of yards.porticos.entries()) {
    const y = Math.max(...ring.map(([x,z]) => geo.roadTerrainAt(x,z)));
    // These roofs span the gap between the two occupied wings.
    const top = y + (i===0 ? 15.8 : 9.6);
    prism(gates,ring,top-1.4,top,'#afa993',i===0 ? '#637276' : '#817365',
      0,0,0,litSurface.railRoof);
  }
  promenade(parent, material);
  clarifiers(parent, geo, material, obstacles);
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
