import { groundY, litSurface, prism } from './scenery-mesh.js';
import { groundPaving, rect, up } from './landmark-forms.js';
import { drawCultureHalls } from './culture-halls/scenery.js';
import { drawLandmarkPart, skipLandmarkRegistration } from './landmark-detail.js';
import { cultureHalls, culturePoint as xy } from './venue-layout.js';

const stone = '#c7c5b9';
const frame = '#dddacf';
const roofMetal = '#bbc4c3';
const glass = '#78969f';
const p = (u, v, y) => up(xy(u, v), y);
const skylights = [
  [[-6, 0, 9, 72]],
  [[5, -11, 15, 58]],
  [[-7, 18, 9, 28]],
  [[5, -34, 11, 40], [5, 31, 11, 40]],
];

function block(batch, u, v, width, depth, bottom, top, wall, roof = wall, style = 0, seed = 0, roofStyle = 0) {
  prism(batch, rect(xy, u, v, width, depth), bottom, top, wall, roof, style, seed, 0, roofStyle);
}

function cultureHall(batch, geo, lights, obstacles, signs, hall, index) {
  const { u, v, width, depth, height, ring, entrance, name } = hall;
  const terrain = ring.map((point) => groundY(geo, ...point));
  const floor = groundY(geo, ...xy(u, v)) + .32;
  const roof = floor + height;
  // The low factory sheds share the same orthogonal structure, with separate roof heights and entries.
  const glazing = index === 3 ? glass : '#9daeb2';
  prism(batch, ring, Math.min(...terrain, floor) - .9, floor + .94, '#a6a69b', null, 22);
  prism(batch, ring, floor + .94, floor + 6.3, glazing, null, litSurface.railGlass, .16 + .18 * index);
  prism(batch, ring, floor + 6.3, floor + 7.4, stone, null, litSurface.graniteFacing);
  prism(batch, ring, floor + 7.4, roof - 1.35, index === 3 ? glass : stone, null,
    index === 3 ? litSurface.railGlass : litSurface.studioRibbon, .39 + .08 * index);
  prism(batch, rect(xy, u, v, width + 1.9, depth + 1.9), roof - 1.35, roof, frame, roofMetal,
    litSurface.crownMetal, .68, 0, litSurface.railRoof);

  const ribs = 6;
  for (let j = 0; j < ribs; j++) {
    const z = v + ((j + .5) / ribs - .5) * (depth - 7);
    block(batch, u, z, width - 9.0, .45, roof, roof + .41, '#adb8b7');
    for (const offset of [-.34, .34]) {
      const x = u + offset * width;
      block(batch, x, z + 2.35, 2.2, 2.8, roof, roof + .58, '#8a999b', '#9baaa9');
      block(batch, x, z + 2.35, 1.7, 1.83, roof + .58, roof + .98, '#a5aeaa', '#c6cbc4');
    }
  }
  for (const [du, dv, w, d] of skylights[index]) {
    block(batch, u + du, v + dv, w, d, roof, roof + .58, '#82989a', '#7b929b', 0, .94, litSurface.railRoof);
    for (let row = -d / 2 + 6; row <= d / 2 - 1; row += 6)
      block(batch, u + du, v + dv + row, w + .16, .24, roof + .58, roof + .72, '#b7bfbb');
  }
  obstacles.add(ring, roof + .98);
  if (entrance === 'east') {
    const front = u + width / 2;
    const door = v + (index === 3 ? -21 : 39);
    groundPaving(batch, geo, xy, [front + 5.2, 118, door - 13, door + 13], '#b8b5a6');
    groundPaving(batch, geo, xy, [131.5, 164, door - 13, door + 13], '#b8b5a6');
    block(batch, front + 2.7, door, 5.4, 29, floor + 5.65, floor + 7.1, frame, roofMetal, litSurface.railEave);
    block(batch, front + .18, door, .38, 22.5, floor + .1, floor + 5.65, glass, glass, litSurface.railGlass, .62);
    for (const side of [-1, 1]) {
      block(batch, front + 4.32, door + side * 12.8, 1.04, .94, floor - .3, floor + 5.7, stone, frame);
      lights.add(...p(front + 4.1, door + side * 7.4, floor + 5.46), '#f8dfb9', 1.18);
      block(batch, front + 4.7, door + side * 19.8, 9.2, 4.2, floor - 1.26, floor + .32, '#9f9e92', '#7c8b68');
    }
    block(batch, front + 2.52, door, 5.4, 25.5, floor - 1.6, floor + .14, '#9c9b8e', '#bbb7a6');
    signs.push({ label: name, a: xy(front + 5.43, door + 4.6), b: xy(front + 5.43, door - 4.6),
      y: floor + 5.72, height: 1.31, ink: index === 3 ? '#34454e' : '#853a34' });
    obstacles.add(rect(xy, front + 2.7, door, 5.4, 29), floor + 7.1);
    return;
  }
  const side = -Math.sign(v), front = v + side * depth / 2;
  const door = u + (index === 0 ? -11 : 12);
  block(batch, door, front + side * 2.55, 32, 5.1, floor + 4.45, floor + 5.77, frame, roofMetal, litSurface.railEave);
  for (const offset of [-13.8, -7.8, 7.8, 13.8])
    block(batch, door + offset, front + side * 4.1, .68, .68, floor - .4, floor + 4.5, stone, frame);
  block(batch, door, front + side * 2.6, 29.2, 5.2, floor - 1.6, floor + .12, '#a4a196', '#b9b6a8');
  lights.add(...p(door, front + side * 4.0, floor + 4.32), '#ffe3bd', 1.45);
  signs.push({ label: name, a: xy(door - side * 4.2, front + side * 5.14), b: xy(door + side * 4.2, front + side * 5.14),
    y: floor + 4.54, height: 1.15, ink: index === 0 ? '#486678' : '#734940' });
  obstacles.add(rect(xy, door, front + side * 2.55, 32, 5.1), floor + 5.77);
}

export function buildCultureCentre(batch, geo, lights, obstacles, signs) {
  drawCultureHalls(batch, geo, obstacles, signs);
  drawLandmarkPart(batch,'南排图书馆和文化馆',(mesh,first) => {
    const safeLights=first ? lights : skipLandmarkRegistration;
    const safeObstacles=first ? obstacles : skipLandmarkRegistration;
    const safeSigns=first ? signs : skipLandmarkRegistration;
    for(let i=2;i<cultureHalls.length;i++)
      cultureHall(mesh,geo,safeLights,safeObstacles,safeSigns,cultureHalls[i],i);
  },1.15);
}
