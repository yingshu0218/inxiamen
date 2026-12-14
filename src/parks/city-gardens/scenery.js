import { cylinder, litSurface, prism, signedArea } from '../../scenery-mesh.js';
import { ellipse, localFrame, paveFootprint, rect, up } from '../../landmark-forms.js';
import { measuredPath, ribbon } from '../../measured-path.js';
import { registerLandmarkDetail } from '../../landmark-detail.js';
import { cityGardens } from './layout.js';

const { stone, graniteFacing } = litSurface;
const grounds = {
  paving: ['#b2aa9c', stone, .14],
  lawn: ['#718d4b', 0, .13],
  stone: ['#aaa294', graniteFacing, .17],
  play: ['#8798ae', 0, .16],
  court: ['#729592', 0, .16],
};
const paths = {
  street: '#b2aaa1', entry: '#adab9e', stairs: '#c1baaa', paving: '#c2b9a7', blue: '#7195a4',
};

export const existingGrade = (geo, x, z) => Math.max(geo.heightAt(x, z), geo.roadTerrainAt(x, z));

function draped(batch, ring, height, color, stride, style) {
  const size = Math.max(...ring.map(a => Math.max(...ring.map(b => Math.hypot(a[0] - b[0], a[1] - b[1])))));
  const subdivisions = Math.min(5, Math.max(0, Math.ceil(Math.log2(size / stride))));
  paveFootprint(batch, ring, height, color, subdivisions, style);
}

export function gardenPathHeight(geo, path, x, z, station) {
  const blend = Math.min(1, station / 4.5);
  // The old-town road mesh carries a raised paving bed; meet it at the kerb.
  const start = path.kind === 'street' ? .4 : path.kind === 'entry' ? .10 : .22;
  return existingGrade(geo, x, z) + start + (.22 - start) * blend;
}

function buildPaths(batch, geo, garden, detail) {
  for (const path of garden.paths) {
    const half = path.width / 2;
    const sections = path.line.sections(path.kind === 'stairs' ? .64 : detail ? 1.8 : 3.4);
    const height = (x, z, s) => gardenPathHeight(geo, path, x, z, s);
    if (path.kind !== 'stairs') {
      ribbon(batch, sections, -half, half, height, paths[path.kind], stone);
      if (detail && path.kind === 'blue') {
        for (const side of [-half, half - .12]) {
          ribbon(batch, sections, side, side + .12, (x, z, s) => height(x, z, s) + .018, '#b6c1bd');
        }
      }
      continue;
    }
    const edge = (row, d) => [row.x + row.rx * d, row.z + row.rz * d];
    let previous;
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1], b = sections[i];
      const corners = [edge(a, -half), edge(a, half), edge(b, half), edge(b, -half)];
      const left = Math.max(height(...corners[0], a.s), height(...corners[3], b.s));
      const right = Math.max(height(...corners[1], a.s), height(...corners[2], b.s));
      batch.top(corners.map((p, index) => up(p, index === 0 || index === 3 ? left : right)), paths.stairs, stone);
      if (previous && (Math.abs(left - previous[0]) > .012 || Math.abs(right - previous[1]) > .012)) {
        const riser = [up(corners[0], previous[0]), up(corners[1], previous[1]), up(corners[1], right), up(corners[0], left)];
        batch.face(left + right > previous[0] + previous[1] ? riser : riser.toReversed(), '#a49a87', graniteFacing);
      }
      previous = [left, right];
    }
  }
}

function edgeWall(batch, points, bottom, top, color, style = graniteFacing) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    batch.face([up(a, bottom(...a)), up(b, bottom(...b)), up(b, top(...b)), up(a, top(...a))], color, style);
  }
}

function bed(batch, geo, ring, y, color, rim) {
  const level = Math.max(...ring.map(p => existingGrade(geo, ...p))) + y;
  const edge = signedArea(ring) > 0 ? ring : ring.toReversed();
  edgeWall(batch, [...edge, edge[0]], (x, z) => existingGrade(geo, x, z) - .07, () => level, rim);
  paveFootprint(batch, ring, () => level, color, 0, stone);
}

function limb(batch, start, end, lower, upper) {
  const angle = Math.atan2(end[2] - start[2], end[0] - start[0]);
  const ring = (p, r) => Array.from({ length: 7 }, (_, i) => {
    const t = angle + i * Math.PI * 2 / 7;
    return [p[0] + r * Math.cos(t), p[1], p[2] + r * Math.sin(t)];
  });
  const a = ring(start, lower), b = ring(end, upper);
  for (let i = 0; i < a.length; i++) {
    const next = (i + 1) % a.length;
    batch.face([a[i], b[i], b[next], a[next]], i % 2 ? '#6d6652' : '#81745d', graniteFacing);
  }
}

function rongyu(batch, geo, garden, detail) {
  const { banyan } = garden.nodes;
  const { seatOutline, beds, walls } = garden.use;
  const [x, z] = banyan;
  const y = existingGrade(geo, x, z);
  const shoulder = [x - .35, y + 3.2, z - .05];
  for (const dx of [-.65, 0, .57]) limb(batch, [x + dx, y + .14, z + dx * .46], shoulder, .36, .44);
  for (const [dx, dz, h] of [[-5, -2.7, 7.5], [4.1, -3.4, 8.5], [3.3, 3.6, 8], [-3.6, 4.1, 7.7], [-.3, -.9, 10.1]]) {
    limb(batch, shoulder, [x + dx, y + h, z + dz], .33, .09);
  }
  const inset = (factor) => seatOutline.map(p => [x + (p[0] - x) * factor, z + (p[1] - z) * factor]);
  const outer = inset(1), inner = inset(.73);
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    batch.top([outer[i], outer[j], inner[j], inner[i]].map(p => up(p, y + .57)), '#d0cebf', stone);
    edgeWall(batch, [outer[i], outer[j]], () => y + .08, () => y + .56, '#a7a99e');
  }
  paveFootprint(batch, inner, () => y + .16, '#6d674c', 1, 0);
  for (const [i, ring] of beds.entries()) bed(batch, geo, ring, .32 + .16 * i, '#6d923f', '#a8a397');
  for (const [a, b] of walls) {
    const centre = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const ground = existingGrade(geo, ...centre);
    const shape = rect(localFrame(centre, Math.atan2(b[1] - a[1], b[0] - a[0])), 0, 0,
      Math.hypot(b[0] - a[0], b[1] - a[1]), .32);
    prism(batch, shape, ground + .02, ground + 1.05, '#81534a', '#9c6d61', graniteFacing);
  }
  if (detail) {
    // The street-side blend uses three tones of grey block, as in the park's paving.
    const lane = garden.paths[0].line;
    const bands = lane.sections(2.4);
    for (const [a, b, color] of [[-1.15, -.64, '#737d7e'], [-.48, .02, '#c6c6bd'], [.2, .54, '#949a96']]) {
      ribbon(batch, bands, a, b, (x, z, s) => gardenPathHeight(geo, garden.paths[0], x, z, s) + .021, color, stone);
    }
  }
}

function shitoupi(batch, geo, garden, detail) {
  const { rock, plaque } = garden.nodes;
  const platform = garden.use.lookout;
  const top = (x, z) => existingGrade(geo, x, z) + .26;
  draped(batch, platform, top, '#b5ada0', 3.2, stone);
  edgeWall(batch, [...platform, platform[0]], (x, z) => existingGrade(geo, x, z) - .08, top, '#a3998a');
  // Open downslope side of the small outlook.
  const exposed = platform.slice(2, 6);
  edgeWall(batch, exposed, (x, z) => top(x, z) + .68, (x, z) => top(x, z) + .79, '#555e53', 0);
  for (const [x, z] of exposed) cylinder(batch, x, z, top(x, z), top(x, z) + .79, .05, .05, '#555e53', 5);
  const foot = existingGrade(geo, ...plaque);
  const plaqueXY = localFrame(plaque, .23);
  prism(batch, rect(plaqueXY, 0, 0, 4.2, 1.7), foot - .28, foot + .92, '#ada69a', '#c4beb0', graniteFacing);
  const outer = ellipse(localFrame(rock, -.3), 0, 0, 6.7, 3.7, detail ? 13 : 7, .07);
  const crown = outer.map(([x, z], i) => [x * .54 + rock[0] * .46, z * .61 + rock[1] * .39 + .35 * Math.sin(i)]);
  const rise = (p, i) => existingGrade(geo, ...p) + 1.1 + .26 * Math.sin(i * 2);
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    batch.top([up(outer[i], existingGrade(geo, ...outer[i]) - .03), up(outer[j], existingGrade(geo, ...outer[j]) - .03),
      up(crown[j], rise(crown[j], j)), up(crown[i], rise(crown[i], i))], '#a9a092', graniteFacing);
  }
  paveFootprint(batch, crown, (x, z) => existingGrade(geo, x, z) + 1.12, '#b5ac9e', 0, graniteFacing);
}

function gaolin(batch, geo, garden, detail) {
  const { plantedDecks, supportEdge, sand } = garden.use;
  const y = (x, z) => existingGrade(geo, x, z);
  // The covers appear as low planted surfaces set into the park slopes.
  for (const ring of plantedDecks) {
    draped(batch, ring, (x, z) => y(x, z) + .36, '#77904f', detail ? 3.2 : 7, 0);
    const edge = signedArea(ring) > 0 ? ring : ring.toReversed();
    edgeWall(batch, [...edge, edge[0]], (x, z) => y(x, z) - .04,
      (x, z) => y(x, z) + .36, '#83836c');
  }
  edgeWall(batch, supportEdge, (x, z) => y(x, z) - .32, (x, z) => y(x, z) + .72, '#9d9a8d');
  if (detail) {
    edgeWall(batch, supportEdge, (x, z) => y(x, z) + 1.07, (x, z) => y(x, z) + 1.2, '#606966', 0);
    for (const { x, z } of measuredPath(supportEdge).sections(3))
      cylinder(batch, x, z, y(x, z) + .72, y(x, z) + 1.16, .04, .04, '#606966', 4);
  }
  draped(batch, sand, (x, z) => y(x, z) + .15, '#c1ad8c', 5, stone);
  // Contrasting insets seen in the north and south play pads from the air.
  for (const [index, [x, z]] of [[6121, -3227], [6132, -3217], [6064, -3388], [6079, -3380]].entries()) {
    const ring = ellipse(localFrame([x, z], -.53), 0, 0, index % 2 ? 3.3 : 4.6, 2.45, detail ? 16 : 9);
    paveFootprint(batch, ring, (x, z) => y(x, z) + .19, index < 2 ? '#a688a4' : '#b68d80', 1, 0);
  }
  for (const [, corners] of garden.surfaces.filter(([kind]) => kind === 'court')) {
    const [a, b, c, d] = corners;
    const midpoint = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const centre = midpoint(a, c), level = Math.max(...corners.map(p => y(...p))) + .21;
    const isLarge = Math.hypot(a[0] - b[0], a[1] - b[1]) > 15;
    bed(batch, geo, corners, .2, isLarge ? '#8aaa9f' : '#638b89', '#899e90');
    const markers = [measuredPath([...corners, a]), measuredPath([midpoint(a, d), midpoint(b, c)])];
    for (const mark of markers) ribbon(batch, mark.sections(2.5), -.055, .055, () => level, '#ddd1ab');
    if (isLarge) {
      const ring = ellipse(localFrame(centre), 0, 0, 2.6, 2.6, 24);
      const mark = measuredPath([...ring, ring[0]]);
      ribbon(batch, mark.sections(1), -.06, .06, () => level, '#ddd1ab');
    }
  }
}

const drawings = { rongyu, shitoupi, gaolin };
const names = { rongyu: '榕屿园', shitoupi: '石头皮山公园', gaolin: '高林公园' };

export function buildCityGarden(batch, geo, id, detail) {
  const garden = cityGardens[id];
  for (const [kind, ring] of garden.surfaces) {
    const [color, style, lift] = grounds[kind];
    const grade = (x, z) => existingGrade(geo, x, z) + lift;
    draped(batch, ring, grade, id === 'rongyu' ? '#a6a7a0' : color, detail ? 4.8 : 9.5, style);
  }
  buildPaths(batch, geo, garden, detail);
  drawings[id](batch, geo, garden, detail);
}

export function registerCityGardens(parent, geo, material, plantings, signs) {
  for (const [id, name] of Object.entries(names)) {
    registerLandmarkDetail(parent, material, name,
      (batch, far) => buildCityGarden(batch, geo, id, !far), { scale: id === 'rongyu' ? 3 : 1.4 });
  }
  const { banyan: [x, z] } = cityGardens.rongyu.nodes;
  const y = existingGrade(geo, x, z);
  for (const [dx, dz, lift, size, form] of [[0, 0, .4, 16, 5], [-3.5, 1, 3, 12, 4], [3.1, -1.6, 3.7, 12, 6]]) {
    plantings.push([x + dx, y + lift, z + dz, size, form, .55]);
  }
  const [sx, sz] = cityGardens.shitoupi.nodes.plaque;
  signs.push({ label: names.shitoupi, a: [sx + 1.7, sz - .34], b: [sx - 1.7, sz - 1.12],
    y: existingGrade(geo, sx, sz) + .46, height: .33, ink: '#f0e2c7' });
}
