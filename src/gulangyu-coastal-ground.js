import survey from './gulangyu-parks.json' with { type: 'json' };
import beachSurvey from './gulangyu-beaches.json' with { type: 'json' };
import { inRing } from './scenery-mesh.js';

export { survey as gulangyuParks, beachSurvey as gulangyuBeaches };

function bounds(points) {
  return {
    minX: Math.min(...points.map(p => p[0])), maxX: Math.max(...points.map(p => p[0])),
    minZ: Math.min(...points.map(p => p[1])), maxZ: Math.max(...points.map(p => p[1])),
  };
}

const beaches = survey.beaches.map(beach => ({ ...beach, ...bounds(beach.ring) }));
const profiles = beachSurvey.profiles.map(profile => ({ ...profile, ...bounds(profile.ring) }));
const openSand = [...beaches, ...profiles];
const contains = ({ minX, maxX, minZ, maxZ }, x, z) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;
const smooth = t => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

function edgeDistance(x, z, line, closed = false) {
  let best = Infinity;
  for (let i = closed ? 0 : 1; i < line.length; i++) {
    const a = line.at(i - 1), b = line[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
  }
  return best;
}

export function islandOpenSand(x, z) {
  if (x >= -5647 && x <= -5587 && z >= 4300 && z <= 4352 && inRing(x, z, beachSurvey.mixedReef)) return false;
  return openSand.some(beach => contains(beach, x, z) && inRing(x, z, beach.ring) &&
    edgeDistance(x, z, beach.ring, true) > 3.5);
}

const approaches = survey.paths.filter(path => [164669942, 198040144, 1243692632, 1526684851].includes(path.osm));

export function gradeGulangyuBays(grid, samples, coastDistance) {
  const step = grid.stepMetres, unit = grid.metresPerUnit;
  for (const beach of [...beaches.filter(b => b.grade), ...profiles]) {
    const firstCol = Math.ceil((beach.minX - grid.xmin) / step);
    const firstRow = Math.ceil((beach.minZ - grid.zmin) / step);
    for (let row = firstRow; grid.zmin + row * step <= beach.maxZ; row++) {
      const z = grid.zmin + row * step;
      for (let col = firstCol; grid.xmin + col * step <= beach.maxX; col++) {
        const x = grid.xmin + col * step;
        if (!inRing(x, z, beach.ring)) continue;
        const shore = coastDistance(x, z);
        if (shore < 0) continue;
        const i = row * grid.width + col, height = samples[i] * unit;
        const target = beach.tideRun
          ? .19 + Math.min(beach.tideRun, shore) * beach.tidalSlope + Math.max(0, shore - beach.tideRun) * beach.bermSlope
          : .38 + shore * .105;
        if (height <= target) continue;
        const edge = edgeDistance(x, z, beach.ring, true);
        const approach = Math.min(...approaches.map(path => edgeDistance(x, z, path.points)));
        // Leave the paved approach and the outermost rim of the survey
        // untouched. Lower only the overly high, open part of each sand bay.
        const weight = smooth(edge / (beach.backBlend ?? 10)) * smooth((approach - 3) / 10);
        samples[i] = Math.round((height - weight * Math.min(height - target, beach.maxCut ?? 14)) / unit);
      }
    }
  }
}
