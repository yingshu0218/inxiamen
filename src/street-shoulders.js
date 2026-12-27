import survey from './street-shoulders.json' with {type:'json'};
import { MeshBatch } from './scenery-mesh.js';

// Each surveyed wall cuts a narrow outline out of a brown shoulder. Convex
// pieces are CCW in XZ. Only the overlap near the wall is stored, together
// with the range of elevations at which the building obstructs the strip.
const walls = survey.flatMap(([,bottom,top,pieces]) => pieces.map(points => {
  const xs=points.map(p=>p[0]), zs=points.map(p=>p[1]);
  return {points,bottom,top,west:Math.min(...xs),east:Math.max(...xs),
    north:Math.min(...zs),south:Math.max(...zs)};
}));

function outside(subject, wall) {
  let inside=subject;
  const kept=[];
  for (let i=0; i<wall.length; i++) {
    const [x,z]=wall[i], [u,v]=wall[(i+1)%wall.length];
    const side=p=>(u-x)*(p[2]-z)-(v-z)*(p[0]-x);
    const left=[], right=[];
    let a=inside.at(-1), da=side(a);
    for (const b of inside) {
      const db=side(b);
      if (da*db<0) {
        // Keep each source triangle's slope, including the original diagonal.
        const t=da/(da-db);
        const cut=a.map((p,k)=>p+t*(b[k]-p));
        left.push(cut);
        right.push(cut);
      }
      if (db>=0) left.push(b);
      if (db<=0) right.push(b);
      a=b;
      da=db;
    }
    if (left.length<3) return [subject];
    if (right.length>=3) kept.push(right);
    inside=left;
  }
  return kept;
}

export class StreetBatch extends MeshBatch {
  top(points,color,style=0,seed=0,uv) {
    if (color!=='#aeaa99' || style || seed || uv) return super.top(points,color,style,seed,uv);
    let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
    for (const [x,,z] of points) {
      west=Math.min(x,west); east=Math.max(x,east);
      north=Math.min(z,north); south=Math.max(z,south);
    }
    const hits=walls.filter(w=>w.west<east && w.east>west && w.north<south && w.south>north);
    if (!hits.length) return super.top(points,color);
    const [a,b,c]=points;
    const up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    const ring=up<0 ? points.toReversed() : points;
    for (let i=2; i<ring.length; i++) {
      const triangle=[ring[0],ring[i-1],ring[i]];
      const height=(triangle[0][1]+triangle[1][1]+triangle[2][1])/3;
      let parts=[triangle];
      for (const w of hits) {
        if (height>w.bottom && height<w.top) parts=parts.flatMap(piece=>outside(piece,w.points));
      }
      for (const part of parts) {
        for (let k=2; k<part.length; k++) super.top([part[0],part[k-1],part[k]],color);
      }
    }
  }
}
