// Native road records are clipped to Xiamen island and its immediate coast by
// prepare-urban-hydrography.py. Flag 4 identifies the older off-island tiles.
export const mainlandStreet = flags => !(flags & 4);

// Only a surveyed bridge can invoke this floor. Land approaches and short
// bank-side joins keep the shared endpoint elevations used by the existing model.
export function bridgeWaterFloor(geo, x, z) {
  const lake = geo.waterAt(x, z);
  if (lake) {
    const neighbors = [[x - 4, z], [x + 4, z], [x, z - 4], [x, z + 4]];
    return neighbors.every(([px, pz]) => geo.waterAt(px, pz) === lake) ? lake.h + 1.2 : -Infinity;
  }
  const coast = geo.coastDistance(x, z);
  return coast < 0 ? Math.min(1.2, -coast * .15) : -Infinity;
}

export function mainlandRoadWater(geo, x, z) {
  return Boolean(geo.waterAt(x, z)) || geo.coastDistance(x, z) < 0;
}

const mix = (a, b, t) => a + (b - a) * t;
const acrossSamples = [0, .075, .25, .5, .75, .925, 1];
const alongSamples = [0, .25, .5, .75, 1];

export function layMainlandStrip(batch, geo, corners, color, style, kind, uv, occupied, quay = 0) {
  // The input quad is a strip with the two lateral corners at each station.
  const acrossAt = u => [
    mix(corners[0][0], corners[1][0], u), mix(corners[0][2], corners[1][2], u),
    mix(corners[3][0], corners[2][0], u), mix(corners[3][2], corners[2][2], u),
  ];
  const pointAt = ([x0, z0, x1, z1], v) => {
    const x = mix(x0, x1, v), z = mix(z0, z1, v);
    return [x, geo.roadTerrainAt(x, z) + .39, z];
  };
  function emit(u0, v0, u1, v1, depth) {
    const left = acrossAt(u0), right = acrossAt(u1);
    const a = pointAt(left, v0), b = pointAt(right, v0), c = pointAt(right, v1), d = pointAt(left, v1);
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
    const quad = [a, b, c, d];
    let anyWet = false, anyDry = false, bends = false;
    for (const [x, , z] of quad) {
      if (mainlandRoadWater(geo, x, z)) anyWet = true;
      else anyDry = true;
    }
    // Check both triangles at the center and near the strip edges. A ridge
    // between the corners or the usual midpoint can still cut through a path.
    samples: for (const across of acrossSamples) {
      const [x0, z0, x1, z1] = acrossAt(mix(u0, u1, across));
      for (const along of alongSamples) {
        if (anyWet && anyDry) break samples;
        if ((across === 0 || across === 1) && (along === 0 || along === 1)) continue;
        const t = mix(v0, v1, along);
        const x = mix(x0, x1, t), z = mix(z0, z1, t);
        const wet = mainlandRoadWater(geo, x, z);
        anyWet ||= wet;
        anyDry ||= !wet;
        // Mixed cells already subdivide (or are clipped at the depth limit).
        if (!depth || anyWet || bends) continue;
        const height = geo.roadTerrainAt(x, z) + .39;
        const forward = along <= across
          ? a[1] * (1 - across) + b[1] * (across - along) + c[1] * along
          : a[1] * (1 - along) + c[1] * across + d[1] * (along - across);
        const reverse = across + along <= 1
          ? a[1] * (1 - across - along) + b[1] * across + d[1] * along
          : b[1] * (1 - along) + c[1] * (across + along - 1) + d[1] * (1 - across);
        if (Math.abs(height - forward) > .28 || Math.abs(height - reverse) > .28) bends = true;
      }
    }
    if (!anyDry) return;
    if (depth > 0 && (anyWet || bends)) {
      emit(u0, v0, u, v, depth - 1);
      emit(u, v0, u1, v, depth - 1);
      emit(u, v, u1, v1, depth - 1);
      emit(u0, v, u, v1, depth - 1);
    } else if (!anyWet) {
      const tex = uv && [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
        .map(([s, t]) => [mix(uv[0][0], uv[1][0], s), mix(uv[0][1], uv[3][1], t)]);
      // The inner marina's DEM falls below the tide under two walks.
      // Grade the clipped vertices last, preserving the exact shoreline
      // cuts, original subdivision and matching fallback triangle keys.
      if (quay) for (const p of quad) {
        const ramp = Math.min(1, (p[2]+6250)/38, (-5554-p[2])/65);
        if (ramp > 0) p[1] = Math.max(p[1], .9+(quay-.9)*ramp);
      }
      batch.top(quad, color, style, kind, tex);
      occupied?.(quad);
    }
  }
  emit(0, 0, 1, 1, 4);
}

export function roadVegetationMask(geo, packed = []) {
  const step = 32, cells = new Map();
  // The vegetation mask needs only XZ. Keep offsets in the spatial bins so
  // they don't retain the temporary 3D road quads during scenery startup.
  // The packed core is a fixed-size typed array. Runtime joins are appended
  // in a separate tail without copying the core or invalidating bin offsets.
  let core = [];
  const corners = [];
  // 32 m cells on a 38 by 32 km map fit within 4096 rows.
  const key = (x, z) => x * 4096 + z;
  function add(quad) {
    const [a, b, c, d] = quad;
    const offset = corners.length;
    corners.push(a[0], a[2], b[0], b[2], c[0], c[2], d[0], d[2]);
    index(corners, offset, packed.length + core.length + offset);
  }
  function index(source, i, idOffset) {
    const xmin = Math.floor(Math.min(source[i], source[i+2], source[i+4], source[i+6]) / step);
    const xmax = Math.floor(Math.max(source[i], source[i+2], source[i+4], source[i+6]) / step);
    const zmin = Math.floor(Math.min(source[i+1], source[i+3], source[i+5], source[i+7]) / step);
    const zmax = Math.floor(Math.max(source[i+1], source[i+3], source[i+5], source[i+7]) / step);
    for (let x = xmin; x <= xmax; x++) {
      for (let z = zmin; z <= zmax; z++) {
        const id = key(x, z);
        let bin = cells.get(id);
        if (!bin) cells.set(id, bin = []);
        bin.push(idOffset);
      }
    }
  }
  function includes(offset, x, z, margin) {
    // Convex road quads. Apply the margin along each edge to keep crowns clear.
    let source=packed;
    if(offset>=packed.length){
      offset-=packed.length;
      source=core;
      if(offset>=core.length){
        offset-=core.length;
        source=corners;
      }
    }
    let positive = true, negative = true;
    for (let i = 0; i < 8; i += 2) {
      const a = offset + i, b = offset + (i + 2) % 8;
      const x0 = source[a], z0 = source[a + 1];
      const dx = source[b] - x0, dz = source[b + 1] - z0;
      const cross = dx * (z - z0) - dz * (x - x0);
      const limit = margin * Math.hypot(dx, dz);
      positive &&= cross >= -limit;
      negative &&= cross <= limit;
    }
    return positive || negative;
  }
  function blocks(x, z, margin) {
    if (!geo.onMainland(x, z)) return false;
    if (mainlandRoadWater(geo, x, z)) return true;
    for (let i = Math.floor((x - margin) / step); i <= Math.floor((x + margin) / step); i++) {
      for (let j = Math.floor((z - margin) / step); j <= Math.floor((z + margin) / step); j++) {
        if (cells.get(key(i, j))?.some(offset => includes(offset, x, z, margin))) return true;
      }
    }
    return false;
  }
  return { add, blocks, seedCore(data) {
    if(core.length || corners.length)throw Error('道路净空底图须在接线前载入');
    core=data;
    for(let i=0;i<core.length;i+=8)index(core,i,packed.length+i);
  }, seed(from, to) { for(let i=from;i<to;i+=8)index(packed,i,i); } };
}
