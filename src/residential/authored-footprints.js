import { ShapeUtils, Vector2 } from 'three';

const gap = 0.02;

function triangles(rings) {
  const [shape, ...holes] = rings.map(ring => ring.map(([x,z]) => new Vector2(x,z)));
  const faces = ShapeUtils.triangulateShape(shape,holes);
  const points = shape.concat(...holes);
  return faces.map(face => face.map(i => points[i]));
}

function separates(a,b,axes) {
  for (let i=0; i<axes.length; i++) {
    const p=axes[i], q=axes[(i+1)%axes.length];
    const dx=q.x-p.x, dz=q.y-p.y;
    const pa=a.map(v=>v.x*dz-v.y*dx), pb=b.map(v=>v.x*dz-v.y*dx);
    const overlap=Math.min(Math.max(...pa),Math.max(...pb))-Math.max(Math.min(...pa),Math.min(...pb));
    if (overlap<=gap*Math.hypot(dx,dz)) return true;
  }
  return false;
}

// ObstacleIndex already contains the current authored scene here. The guard is
// only evaluated on replacement geometry, before ordinary city meshes draw.
export function meetsAuthoredFootprint(index,rings,geo) {
  const outer=rings[0];
  const xs=outer.map(p=>p[0]), zs=outer.map(p=>p[1]);
  const west=Math.min(...xs), east=Math.max(...xs), north=Math.min(...zs), south=Math.max(...zs);
  const candidates=new Set();
  for (let i=Math.floor(west/100); i<=Math.floor(east/100); i++)
    for (let j=Math.floor(north/100); j<=Math.floor(south/100); j++)
      for (const obstacle of index.cells.get(index.key(i,j)) ?? []) candidates.add(obstacle);

  let replacement;
  for (const {points,holes,bounds:[w,e,n,s],height,attachedRoof} of candidates) {
    // A cap adds collision height to its host without displacing that host.
    if (attachedRoof) continue;
    const a=Math.max(west,w), b=Math.min(east,e), c=Math.max(north,n), d=Math.min(south,s);
    if (b-a<=gap || d-c<=gap || height<geo.heightAt((a+b)/2,(c+d)/2)+2.4) continue;
    replacement ??= triangles(rings);
    if (triangles([points,...holes]).some(mask=>replacement.some(roof=>
      !separates(mask,roof,mask) && !separates(mask,roof,roof)))) return true;
  }
  return false;
}
