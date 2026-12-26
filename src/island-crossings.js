import { ShapeUtils, Vector2 } from 'three';
import sites from './island-crossings.json' with { type: 'json' };
import { litSurface, MeshBatch } from './scenery-mesh.js';
import { pavementHeightAt, registerPavement } from './road-pavement.js';

// Cut the original marked strips only when the complete group is being
// constructed. A visual tile, a bridge or a partial test route cannot claim it.
export function streetCrossings(records) {
  const available = new Set(records.map(r => r.way?.id));
  const active = sites.filter(site => site.cuts.every(([id]) => available.has(id)));
  const cuts = new Map(), nodes = new Set(), merges = new Map();
  for (const site of active) {
    for (const id of site.nodes) nodes.add(id);
    for (const [id,side] of site.merges) merges.set(id,side);
    for (const [id, a, b] of site.cuts) {
      if (!cuts.has(id)) cuts.set(id, []);
      cuts.get(id).push([a,b]);
    }
  }
  return { active, nodes, cuts, merges };
}

const length = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const lerp = (a,b,t) => [a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])];

// Bisect by edge length so adjoining triangles share the same samples of
// the sloping terrain. Polygon holes are real splitter islands, never asphalt.
function fill(rings, emit) {
  const [outer,...holes] = rings.map(ring => ring.map(([x,z]) => new Vector2(x,z)));
  const verts = rings.flat();
  function split(a,b,c) {
    const ab = length(a,b), bc = length(b,c), ca = length(c,a);
    const longest = Math.max(ab,bc,ca);
    if (longest <= 8) return emit([a,b,c]);
    if (longest === bc) [a,b,c] = [b,c,a];
    else if (longest === ca) [a,b,c] = [c,a,b];
    const m = lerp(a,b,.5);
    split(a,m,c);
    split(m,b,c);
  }
  for (const [a,b,c] of ShapeUtils.triangulateShape(outer,holes)) split(verts[a],verts[b],verts[c]);
}

// The streamed tile owns the little triangular return at its end. Match
// the clipped end and road class, never a nearby bridge or a passing path.
const returnsByEnd = new Map();
for (const { center: [x,z], joins } of sites) {
  for (const [kind, end, [a,b], ring] of joins) {
    const key = [kind,end,a,b].join(',');
    if (!returnsByEnd.has(key)) returnsByEnd.set(key,[]);
    returnsByEnd.get(key).push(ring.map(([u,v])=>[x+u,z+v]));
  }
}

export function addAccessJoin(batch, geo, kind, end, point, shade, occupied) {
  const rings = returnsByEnd.get([kind,end,...point].join(','));
  if (!rings) return;
  // At the kerb use the finished sloping deck, not a second sample of
  // the terrain. Quantized boundary vertices can fall just outside it.
  function vertex([x,z]) {
    const h = geo.roadTerrainAt(x,z)+.39;
    for (const [dx,dz] of [[0,0],[.002,0],[-.002,0],[0,.002],[0,-.002]]) {
      const y = pavementHeightAt(geo,x+dx,z+dz,h);
      if (y!==null && Math.abs(y-h)<.25) return [x,y,z];
    }
    return [x,h,z];
  }
  for (const ring of rings) fill([ring], triangle => {
    const [a,b,c] = triangle.map(vertex);
    batch.top([a,b,c], shade);
    occupied?.([a,b,c,c]);
  });
}

function lines(batch, point, path, width, color, dashed = false) {
  let station = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i-1], b = path[i], span = length(a,b);
    if (span < .001) continue;
    const dx = (b[0]-a[0])/span, dz = (b[1]-a[1])/span;
    const at = (d,r) => point([a[0]+dx*d-dz*r, a[1]+dz*d+dx*r]);
    const w = width/2;
    // At a change of grade, subdivide only the paint that would otherwise
    // cut through the finished road. Flat stretches need no extra vertices.
    function stripe(s,t,lo=-w,hi=w) {
      const corners = [at(s,lo), at(s,hi), at(t,hi), at(t,lo)];
      const mid = (s+t)/2;
      const cross = (lo+hi)/2;
      const bends = (u,v,height) => Math.abs(at(u,v)[1]-height)>.009;
      const splitAcross = hi-lo>.14 && (bends(s,cross,(corners[0][1]+corners[1][1])/2) ||
        bends(t,cross,(corners[2][1]+corners[3][1])/2));
      if (splitAcross) {
        stripe(s,t,lo,cross);
        stripe(s,t,cross,hi);
      } else if (t-s>.25 && (bends(mid,cross,(corners[0][1]+corners[2][1])/2) ||
        [.25,.5,.75].some(f => [lo,hi].some((r,j) => {
          const a = corners[j], b = corners[3-j];
          return bends(s+f*(t-s),r,a[1]+(b[1]-a[1])*f);
        })))) {
        stripe(s,mid,lo,hi);
        stripe(mid,t,lo,hi);
      } else batch.top(corners,color);
    }
    for (let s = 0; s < span-.001;) {
      const phase = dashed ? (station+s) % 9 : 0;
      const end = Math.min(span, s+(phase < 3 ? 3 : 9)-phase);
      if (phase < 3) stripe(s,end);
      s = Math.max(s+.001, end);
    }
    station += span;
  }
}

function zebra(batch, point, [a,b], depth) {
  const span = length(a,b), count = Math.floor(span/.9);
  const dx = (b[0]-a[0])/span, dz = (b[1]-a[1])/span;
  for (let i=0; i<count; i++) {
    const [x,z] = lerp(a,b,(i+.5)/count);
    const bar = [-depth/2, depth/2].map(d => [x-dz*d, z+dx*d]);
    lines(batch, point, bar, .45, '#e8e7da');
  }
}

export function addStreetCrossings(parent, geo, material, active, occupied) {
  if (!active.length) return;
  const asphalt = new MeshBatch(), finish = new MeshBatch();
  const vertices = [], indices = [], lookup = new Map();
  function vertex(x,z) {
    const key = x+','+z;
    if (!lookup.has(key)) {
      lookup.set(key,vertices.length);
      vertices.push([x,geo.roadTerrainAt(x,z)+.39,z]);
    }
    return lookup.get(key);
  }
  for (const { center: [x,z], pavement } of active) {
    for (const polygon of pavement) fill(polygon, triangle => {
      const ids = triangle.map(([u,v]) => vertex(x+u,z+v));
      const [a,b,c] = ids.map(i => vertices[i]);
      const up = (b[2]-a[2])*(c[0]-a[0]) - (b[0]-a[0])*(c[2]-a[2]);
      if (Math.abs(up)<1e-6) return;
      indices.push(...(up>0 ? ids : ids.reverse()));
      occupied?.([a,b,c,c]);
    });
  }
  asphalt.indexedSurface(vertices,vertices.map(()=>[0,1,0]),indices,'#686e70',litSurface.streetAsphalt,0,
    vertices.map(([x,,z])=>[x,z]));
  const mesh = asphalt.finish(parent,material,'滨海街巷 · 本岛平交路面');
  mesh.receiveShadow = true;
  mesh.userData.drivable = 'all';
  const {attributes,index} = mesh.geometry;
  registerPavement(geo,attributes.position.array,index.array,()=>true);

  for (const { center: [x,z], stops, crossings, solid, dash, edges, islands } of active) {
    const mark = ([u,v]) => {
      const h = geo.roadTerrainAt(x+u,z+v)+.39;
      return [x+u, (pavementHeightAt(geo,x+u,z+v,h) ?? h)+.039, z+v];
    };
    for (const edge of edges) lines(finish,mark,edge,.24,'#c6c3b4');
    for (const path of solid) lines(finish,mark,path,.16,'#e1e2d9');
    for (const path of dash) lines(finish,mark,path,.15,'#dbddd5',true);
    for (const line of stops) lines(finish,mark,line,.42,'#e8e7da');
    for (const [ends,depth] of crossings) zebra(finish,mark,ends,depth);
    for (const [curb,...beds] of islands) {
      const at = (h, [u,v]) => [x+u, geo.roadTerrainAt(x+u,z+v)+h, z+v];
      function raise(ring, low, high, side, top, style) {
        for (let i=0; i<ring.length; i++) {
          const a = ring[i], b = ring[(i+1)%ring.length];
          const n = Math.ceil(length(a,b)/5);
          for (let j=0; j<n; j++) {
            const l = lerp(a,b,j/n), r = lerp(a,b,(j+1)/n);
            finish.face([at(low,l),at(low,r),at(high,r),at(high,l)],side);
          }
        }
        fill([ring], tri => finish.top(tri.map(p => at(high,p)),top,style));
      }
      raise(curb,.18,.55,'#8e9289','#bdb8a8',17);
      for (const bed of beds) raise(bed,.48,.94,'#506542','#627b45',0);
    }
  }
  finish.finish(parent,material,'本岛路口 · 停止线、斑马线与分隔岛').receiveShadow = true;
}
