import layouts from './layout.json' with { type: 'json' };
import { measuredPath } from '../../measured-path.js';
import { inRing } from '../../scenery-mesh.js';

export const cityGardens = Object.fromEntries(Object.entries(layouts).map(([id, garden]) => {
  const x = garden.boundary.map(point => point[0]);
  const z = garden.boundary.map(point => point[1]);
  return [id, {
    ...garden,
    bounds: [Math.min(...x) - 7, Math.min(...z) - 7, Math.max(...x) + 7, Math.max(...z) + 7],
    paths: garden.paths.map(([kind, width, points]) => ({ kind, width, points, line: measuredPath(points) })),
  }];
}));

const gardens = Object.values(cityGardens);
const nearby = ({ bounds: [west, north, east, south] }, x, z) =>
  x >= west && x <= east && z >= north && z <= south;

export function cityGardenTreeGap(x, z) {
  return gardens.some(garden => nearby(garden, x, z) && (
    garden.surfaces.some(([, ring]) => inRing(x, z, ring)) ||
    garden.paths.some(path => path.line.nearest(x, z).distance < path.width / 2 + 1.4) ||
    (garden.nodes.banyan && Math.hypot(x - garden.nodes.banyan[0], z - garden.nodes.banyan[1]) < 8)
  ));
}

export function replacesCityGardenFootpath(x, z, ux, uz, bridge) {
  return !bridge && gardens.some(garden => nearby(garden, x, z) && garden.paths.some(path => {
    const near = path.line.nearest(x, z);
    return near.distance < path.width / 2 + 1.25 && Math.abs(near.ux * ux + near.uz * uz) > .84;
  }));
}
