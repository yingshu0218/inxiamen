import plan from './xiagang-plan.json' with { type: 'json' };
import { measuredPath, ribbon } from './measured-path.js';
import { inRing, litSurface } from './scenery-mesh.js';
import { xiagangRailSeam } from './parks/south/rail-layout.js';

export const xiagangStreets = plan.streets.map(([name, width, points]) =>
  ({ name, width, points, path: measuredPath(points) }));
export const xiagangWalks = plan.walks.map(([name, width, points]) =>
  ({ name, width, points, path: measuredPath(points) }));
const paths = [...xiagangStreets, ...xiagangWalks];
const plantingBeds = [
  [[-4880, 3500], [-4873, 3492], [-4841, 3501], [-4857, 3513], [-4869, 3500]],
];
const plantedTrees = [[-4869, 3496, 4.6], [-4856, 3504, 4.3]];
const inXiagang = (x, z) => x > -4990 && x < -4075 && z > 3310 && z < 4460;

export const xiagangGradeBounds = [-5050, 3250, -4025, 4575];

// Use the same dry datum on either side of the inlet. The 25 m elevation
// raster mixes roof returns in the factory yard with soundings at the quay.
// The 5 m shore mesh is still clipped by the original signed coastline.
const innerQuay = measuredPath(plan.basin.slice(7, 44));
export function shapoweiGrade(x, z, y) {
  if (x < -4560 || x > -4110 || z < 4035 || z > 4530) return y;
  const { distance } = innerQuay.nearest(x, z);
  const dx = x + 4335, dz = z - 4412;
  const u = (22 * dx - 19 * dz) / Math.hypot(22, 19);
  const v = (19 * dx + 22 * dz) / Math.hypot(22, 19);
  const yard = Math.hypot(Math.max(0, -57 - u, u - 70), Math.max(0, -168 - v, v - 59));
  const weight = Math.min(1, Math.max(0, (92 - distance) / 44, (40 - yard) / 40),
    Math.max(0, Math.min(x + 4560, -4110 - x, z - 4035, 4530 - z) / 42));
  const grade = 2.44 + .026 * Math.min(90, distance);
  return y + (grade - y) * weight * weight * (3 - 2 * weight);
}

// The nearshore height samples straddle the seawall. In the three yards
// behind Yanwu Bridge some land samples still contain the seabed. Confine
// the lower bound to the land side and fade it before the two road joins.
export function minzuBank(x, z, height, shore) {
  if (shore <= 0 || x < -4970 || x > -4620 || z < 3550 || z > 3980) return height;
  const dx = x + 4720, dz = z - 3550;
  const u = .838671*dx - .544639*dz, v = .544639*dx + .838671*dz;
  const weight = Math.min(1, (v+63)/24, (353-v)/24, (-133-u)/15);
  if (weight <= 0) return height;
  const bank = Math.min(2.64, .43 + shore * .105);
  return height + Math.max(0, bank-height) * weight * weight * (3-2*weight);
}

export function xiagangGrade(x, z, height, originalHeight, coastDistance) {
  if (!inXiagang(x, z) || coastDistance(x, z) < -.5 || inRing(x, z, plan.basin)) return height;
  height = minzuBank(x, z, height, coastDistance(x, z));
  let best = 0, target = height;
  for (const { path, width } of paths) {
    const { s, distance } = path.nearest(x, z);
    const weight = Math.max(0, Math.min(1, (width / 2 + 10 - distance) / 9));
    if (weight <= best) continue;
    const p = path.sample(s);
    target = Math.max(1.1, originalHeight(p.x, p.z));
    best = weight;
  }
  return height + (target - height) * best * best * (3 - 2 * best);
}

export function xiagangRoadside(x, z, margin = 0) {
  return inXiagang(x, z) && paths.some(({ path, width }) => path.nearest(x, z).distance < width / 2 + margin);
}

export function xiagangReserved(x, z) {
  return inXiagang(x, z) && (inRing(x, z, plan.basin) || xiagangRoadside(x, z, 7));
}

export function replacesXiagangStreet(x, z, ux, uz, kind) {
  if (!inXiagang(x, z) || kind > 2) return false;
  return (kind < 1 ? xiagangWalks : xiagangStreets).some(({ path }) => {
    const near = path.nearest(x, z);
    return near.distance < 3 && Math.abs(ux * near.ux + uz * near.uz) > .85;
  });
}

export function xiagangPavingLevel(geo, x, z) {
  // Match streamed pavement at the basin. The higher overlay near the
  // railway and ferry approach tapers out before the first shop row.
  const t=Math.min(1,Math.max(0,Math.min(x+4570,z-3850)/56));
  return geo.heightAt(x,z) + .71 - .32*t*t*(3-2*t);
}

// The park path crosses both Siming South carriageways between stations
// 410 and 425. Leave the asphalt visible and taper into the two kerbs.
export function westWalkLevel(geo,x,z,s) {
  const y=xiagangPavingLevel(geo,x,z)-.035;
  const t=Math.min(1, Math.max(0,(Math.abs(s-417.5)-10.5)/5.5));
  const low=geo.roadTerrainAt(x,z)+.266;
  return low+(y-low)*t*t*(3-2*t);
}

export function buildXiagang(batch, geo, lamps, obstacles, signs, plantings) {
  const height = (x, z) => xiagangPavingLevel(geo, x, z);
  for (const { path, width } of xiagangStreets) {
    ribbon(batch, path.sections(2.5), -width / 2, width / 2, height, '#73736e', litSurface.streetAsphalt);
  }
  // Ease the very last bend of Daxue Road onto the streamed junction.
  const end = xiagangStreets.find(street => street.name === '大学路');
  const join = measuredPath([end.points.at(-1), [-4207.8, 4419.3], [-4205.7, 4423.4]]);
  ribbon(batch, join.sections(1), -end.width / 2, end.width / 2,
    (x, z, s) => height(x, z) - .02 * s / join.length, '#73736e', litSurface.streetAsphalt);
  for (const { name, path, width } of xiagangWalks) {
    const approach = name === xiagangRailSeam.name ? xiagangRailSeam.approach : path;
    // Keep the existing asphalt visible where the park meets public streets.
    const surface = approach === path ? (x,z) => height(x,z)-.035 :
      (x,z,s) => westWalkLevel(geo,x,z,s);
    ribbon(batch, approach.sections(2.5), -width / 2, width / 2, surface, '#b7a48c', 17);
  }
  for (const bed of plantingBeds) {
    // Fan the bed from a point on the same grade; narrow shoulders follow the slope.
    const center = bed.reduce(([x, z], [px, pz]) => [x + px / bed.length, z + pz / bed.length], [0, 0]);
    for (let i = 0; i < bed.length; i++) {
      batch.top([center, bed[i], bed[(i + 1) % bed.length]]
        .map(([x, z]) => [x, geo.heightAt(x, z) + .20, z]), '#687c52');
    }
  }
  for (const [x, z, size] of plantedTrees) {
    if (!xiagangRoadside(x, z, size) && !geo.waterAt(x, z)) {
      plantings.push([x, geo.heightAt(x, z), z, size, 1, .59]);
    }
  }
}
