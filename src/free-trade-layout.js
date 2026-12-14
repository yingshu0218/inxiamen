import survey from './free-trade-survey.json';
import { inRing } from './scenery-mesh.js';

export const tradeSites = Object.entries(survey).map(([id, site]) => {
  const plots = [...(site.backlot ?? []), ...site.lots, ...site.buildings.map(b => b.ring)];
  const points = plots.flat();
  const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
  const edges = plots.map(ring => ({ring, west:Math.min(...ring.map(p=>p[0]))-48,
    east:Math.max(...ring.map(p=>p[0]))+48, north:Math.min(...ring.map(p=>p[1]))-48,
    south:Math.max(...ring.map(p=>p[1]))+48}));
  return { id, ...site, plots, edges, bounds: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
});

export function tradeReserved(x, z) {
  return tradeSites.some(({ bounds: [w,n,e,s], plots }) =>
    x >= w && x <= e && z >= n && z <= s && plots.some(ring => inRing(x,z,ring)));
}

// Remove building-height bumps from the DEM under developed lots. Blend the
// perimeter into sampled terrain, keeping the river and the quay outside.
export function gradeTradeSites(grid, heights) {
  const sx = (grid.xmax-grid.xmin)/(grid.width-1), sz = (grid.zmax-grid.zmin)/(grid.height-1);
  for (const {id, bounds:[w,n,e,s], edges} of tradeSites) {
    const target = (id === 'haicang' ? 8 : 6) / (grid.metresPerUnit || 1);
    for (let row=Math.max(0,Math.floor((n-48-grid.zmin)/sz)); row<grid.height; row++) {
      const z = grid.zmin+row*sz;
      if (z>s+48) break;
      for (let col=Math.max(0,Math.floor((w-48-grid.xmin)/sx)); col<grid.width; col++) {
        const x=grid.xmin+col*sx;
        if (x>e+48) break;
        const index=row*grid.width+col;
        if (heights[index]<=0) continue;
        let distance=48;
        for (const {ring,west,east,north,south} of edges) {
          if (x<west || x>east || z<north || z>south) continue;
          if (inRing(x,z,ring)) { distance=0; break; }
          for (let i=0;i<ring.length;i++) {
            const a=ring[i], b=ring[(i+1)%ring.length];
            const dx=b[0]-a[0], dz=b[1]-a[1];
            const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1)));
            distance=Math.min(distance,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
          }
        }
        heights[index]=Math.round(target+(heights[index]-target)*distance/48);
      }
    }
  }
}
