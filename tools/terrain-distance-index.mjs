import assert from 'node:assert/strict';

// Merge the four children of a regular triangle only where both triangles
// incident to a midpoint agree to remove it. In particular every exposed
// edge (a tile seam, water cut, underpass, or material boundary) is fixed.
export function distanceIndex(geometry) {
  const {position:p,normal, nativeShore}=geometry.attributes;
  const a=geometry.index.array,n=p.count;
  if(a.length<1500)return;
  // Clipped terrain around underpasses contains sub-grid slivers.
  // Leave the entire mesh on its original triangulation there.
  for(let i=0;i<n;i++)if(!Number.isInteger(p.getX(i)) || !Number.isInteger(p.getZ(i)))return;
  const link=new Map(),claimed=new Set(),patches=[],shared=new Map();
  const key=(x,y)=>x*n+y;
  const edge=(x,y)=>key(Math.min(x,y),Math.max(x,y));
  for(let i=0;i<a.length;i+=3)for(let k=0;k<3;k++){
    const id=key(a[i+k],a[i+(k+1)%3]);
    // Reject non-manifold input instead of guessing at adjacency.
    if(link.has(id))return;
    link.set(id,i+(k+2)%3);
  }
  let peak=0;
  for(let i=0;i<a.length;i+=3){
    if(claimed.has(i))continue;
    const u=a[i],v=a[i+1],w=a[i+2];
    const x=link.get(key(v,u)),y=link.get(key(w,v)),z=link.get(key(u,w));
    if(x===undefined || y===undefined || z===undefined)continue;
    const A=a[x],B=a[y],C=a[z];
    const width=Math.max(p.getX(A),p.getX(B),p.getX(C))-Math.min(p.getX(A),p.getX(B),p.getX(C));
    if(width<4 || (p.getX(A)-p.getX(0))%width!==0 || (p.getZ(A)-p.getZ(0))%width!==0)continue;
    const rows=[i,x-x%3,y-y%3,z-z%3];
    if(rows.some(r=>claimed.has(r)))continue;
    const hull=[A,B,C],mid=[v,w,u];
    // Exact dyadic XZ grid, even at mixed resolutions. Preserve shore
    // interpolation and never merge the underwater or filtered shore edge.
    if(Math.min(...[...hull,...mid].map(j=>p.getY(j)))<.88)continue;
    if(nativeShore && [...hull,...mid].some(j=>nativeShore.getX(j)!==nativeShore.getX(A)))continue;
    let err=0,ok=true;
    for(let k=0;k<3 && ok;k++){
      const lo=hull[k],hi=hull[(k+1)%3],m=mid[k];
      const residual=(field,method)=>Math.abs(field[method](m)-(field[method](lo)+field[method](hi))*.5);
      err=Math.max(err,residual(p,'getY'));
      ok=err<=.06 && residual(p,'getX')===0 && residual(p,'getZ')===0 &&
        residual(normal,'getX')<=.035 && residual(normal,'getY')<=.035 && residual(normal,'getZ')<=.035;
    }
    if(!ok)continue;
    peak=Math.max(peak,err);
    for(const r of rows)claimed.add(r);
    const edges=hull.map((j,k)=>edge(j,hull[(k+1)%3]));
    for(let k=0;k<3;k++){
      const found=shared.get(edges[k]);
      shared.set(edges[k],!found ? {midpoint:mid[k],pair:false} : {midpoint:mid[k],pair:found.midpoint===mid[k]});
    }
    patches.push({hull,mid,edges,rows});
  }
  if(claimed.size<a.length/12)return;
  const out=[];
  const keep=id=>out.push(a[id],a[id+1],a[id+2]);
  for(let i=0;i<a.length;i+=3)if(!claimed.has(i))keep(i);
  for(const {hull,mid,edges,rows} of patches){
    const pinned=edges.map(id=>!shared.get(id).pair);
    const count=pinned.filter(Boolean).length;
    if(count===3){for(const i of rows)keep(i);continue;}
    if(!count){out.push(...hull);continue;}
    // Rotate so the first side is pinned. In the two-edge case the next
    // side is also pinned. Never introduce a midpoint on a locked side.
    const k=count===1?pinned.indexOf(true):(pinned.indexOf(false)+1)%3;
    const A=hull[k],B=hull[(k+1)%3],C=hull[(k+2)%3],D=mid[k],E=mid[(k+1)%3];
    out.push(A,D,C);
    if(count===1)out.push(D,B,C);
    else out.push(D,B,E,D,E,C);
  }
  if(out.length>=a.length*.77)return;
  // Both triangulations interpolate the same corner plane plus a convex
  // combination of midpoint residuals. Their separation is <= 2 * peak.
  const signature=idx=>{
    const rim=new Set();
    let area=0;
    for(let i=0;i<idx.length;i+=3){
      const x=idx[i],y=idx[i+1],z=idx[i+2];
      const det=(p.getZ(y)-p.getZ(x))*(p.getX(z)-p.getX(x))-(p.getX(y)-p.getX(x))*(p.getZ(z)-p.getZ(x));
      assert(det>=0,JSON.stringify({old:idx===a,det,x,y,z,at:i,pts:[x,y,z].map(j=>[p.getX(j),p.getZ(j)])}));
      area+=det;
      for(let k=0;k<3;k++){
        const l=idx[i+k],r=idx[i+(k+1)%3];
        if(!rim.delete(key(r,l)))rim.add(key(l,r));
      }
    }
    return {area,rim};
  };
  assert.deepEqual(signature(out),signature(a));
  return {index:new a.constructor(out),bound:2*peak};
}
