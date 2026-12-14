import { gulangyuParks } from './gulangyu-coastal-ground.js';
import { buildGulangyuBeaches } from './gulangyu-beach-scenery.js';
import { monolith, stairFlight } from './landmark-gulangyu.js';
import { groundY } from './scenery-mesh.js';

export function buildGulangyuParkCoast(batch, geo, _lamps, obstacles, _signs, plantings) {
  buildGulangyuBeaches(batch, geo, obstacles, plantings);
  // The Coast and DEM already carry the offshore shelf. The shore POI is
  // inland, so anchor the granite crown to the offshore rocky rise.
  const reef = [-5545, 4419];
  const top = monolith(batch, geo, reef, 14.0, 10.5, -.36, 18.8, 5.26, '#a89b87', obstacles);
  monolith(batch, geo, [-5555, 4407], 13.8, 6.9, -.6, 8.75, 1.25, '#b5a58b', obstacles);
  monolith(batch, geo, [-5530, 4430], 10.2, 8.2, .47, 8.4, 3.93, '#b7a58b', obstacles);
  if (plantings) {
    for (const [x,z,h,form] of [[-5544,4419,3.0,8],[-5539,4422,2.7,9],[-5548,4416,2.25,10],[-5540,4415,2.25,11]])
      plantings.push([x,top(x,z)-.22,z,h,form,.58]);
  }
  const terrain = (x, z) => groundY(geo, x, z);
  for (const { points, width } of gulangyuParks.stairs) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      stairFlight(batch, a, terrain(...a) + .37, b, terrain(...b) + .37,
        width, .54, '#b8a991', false, terrain, obstacles);
    }
  }
}
