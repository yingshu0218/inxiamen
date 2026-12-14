import locations from './east-specialty.json' with { type: 'json' };
import { foundation, localFrame, paveFootprint, rect, up } from '../landmark-forms.js';
import { drawLandmarkPart, landmarkTier } from '../landmark-detail.js';
import { measuredPath, ribbon } from '../measured-path.js';
import { groundY, litSurface, prism } from '../scenery-mesh.js';
import { shapeKey } from '../survey-footprints.js';

const { yuan, huihe, pie } = locations;
const stone = '#b6a48b', edging = '#908879', glaze = '#788a88', steel = '#424b47';
const huihePreviousFootprint = shapeKey(huihe.host.rings);

export function retireEastSpecialtyOrdinaryVolume({ rings, base = 0 }) {
  const [x, z] = rings[0][0];
  return base === 0 && x > 2080 && x < 2122 && z > -1150 && z < -1068 &&
    shapeKey(rings) === huihePreviousFootprint;
}

function visit(id, name, aliases, kind, focus, eye, fov = 49) {
  const [x, z, focusHeight] = focus, [ex, y, ez] = eye;
  return { id, name, aliases, kind, x, z, focusHeight, groundRelative: true, fov,
    view: { x: ex, y, z: ez }, portraitFovBoost: 28,
    portraitView: { x: x + (ex - x) * 1.15, y: y * 1.18, z: z + (ez - z) * 1.15 } };
}

export const eastSpecialtyMuseumViews = [
  visit('yuangu-history-museum', '福建省源古历史博物馆',
    ['源古历史博物馆', '源古博物馆', '龙山东路13–15号', '龙山东路15号'],
    '龙山东路13–15号四层 · 从临街院路看共址楼，日常开放待核',
    [1121, -790, 12], [1154, 33, -859]),
  visit('huihe-stone-museum', '厦门惠和石雕艺术博物馆',
    ['惠和石雕艺术博物馆', '石雕艺术博物馆', '惠和石文化园', '忠仑社148号'],
    '吕岭路惠和石文化园内 · 从进馆园路看石门、雨棚和门前平台',
    [2117.4, -1130, 3.2], [2138, 12.5, -1122], 52),
  visit('huihe-stone-park-entry', '惠和石文化园 · 吕岭路入口',
    ['惠和石文化园入口', '惠和游客中心'],
    '从吕岭路侧看门前广场、石亭及入馆园路',
    [2151, -1177, 2.4], [2152, 24, -1208], 55),
  visit('gulangyu-pie-museum', '福建省鼓浪屿馅饼食品文化博物馆（前埔馆址）',
    ['鼓浪屿馅饼食品文化博物馆', '鼓浪屿馅饼博物馆', '前埔馅饼', '前埔中二路838号', '前埔中二路838–840号'],
    '厦门本岛前埔中二路838–840号 · 原观光厂区门牌，复展和独立馆门待核',
    [4463, 69, 5], [4420, 29, 46]),
];

function drawApproach(batch, geo, site, width, color) {
  const surface = (x, z) => groundY(geo, x, z) + .13;
  paveFootprint(batch, site.forecourt, surface, color, 3, litSurface.railPlaza);
  // The access band meets the court on a slightly lower surface at their common edge.
  ribbon(batch, measuredPath(site.access).sections(2.4), -width / 2, width / 2,
    (x, z) => surface(x, z) - .025, color, litSurface.railPlaza);
}

function yardScene(name, site, width, color) {
  return (batch, geo) => drawLandmarkPart(batch, name, part =>
    drawApproach(part, geo, site, width, color), .55, { shadows: false });
}

function stoneGate(batch, geo, obstacles, register) {
  const frame = localFrame(huihe.gate, .22);
  const y = groundY(geo, ...huihe.gate);
  const pad = rect(frame, 0, 0, 16, 5);
  foundation(batch, geo, pad, y + .24, edging, '#b8af98');
  for (const u of [-5.4, 5.4]) {
    const pier = rect(frame, u, .15, 4.2, 3.6);
    prism(batch, pier, y - .65, y + 3.25, stone, '#9d8e76', litSurface.graniteFacing);
    prism(batch, rect(frame, u, .15, 4.85, 4.25), y + 3.25, y + 3.41,
      '#a39c86', '#918470', 0, 0, .52);
    if (register) obstacles.add(pier, y + 3.41);
  }
}

function museumPortal(batch, geo, obstacles, signs, register) {
  // The position follows the east recess. The clear span is estimated from the ground photograph.
  const frame = localFrame(huihe.portal, -Math.PI / 2), y = groundY(geo, ...huihe.portal);
  const apron = rect(frame, 0, 2.75, 6.4, 5.5);
  foundation(batch, geo, apron, y + .22, edging, '#c2b9a2');
  for (const u of [-2.32, 2.32]) {
    prism(batch, rect(frame, u, .14, 1.8, .26), y, y + 3.36, stone, edging, litSurface.graniteFacing);
    for (const v of [.75, 4.98]) {
      const pillar = rect(frame, Math.sign(u) * 2.57, v, .15, .16);
      prism(batch, pillar, y + .21, y + 3.58, steel, steel);
      if (register) obstacles.add(pillar, y + 3.58);
    }
  }
  const head = rect(frame, 0, .16, 3.15, .3);
  prism(batch, head, y + 2.86, y + 3.46, stone, edging, litSurface.graniteFacing);
  batch.face([up(frame(-1.38, .32), y + .22), up(frame(1.38, .32), y + .22),
    up(frame(1.38, .32), y + 2.86), up(frame(-1.38, .32), y + 2.86)], '#352e27', 0);
  for (const [left, right] of [[-2.7, 0], [0, 2.7]]) {
    const roof = [[left, .45], [left, 5.3], [right, 5.3], [right, .45]]
      .map(([u, v]) => up(frame(u, v), y + (u === 0 ? 4.08 : 3.58)));
    batch.top(roof, glaze, litSurface.railGlass);
  }
  if (landmarkTier(batch) > 0) {
    for (const u of [-2.67, 0, 2.67])
      prism(batch, rect(frame, u, 2.88, .08, 4.95), y + (u === 0 ? 4.04 : 3.55),
        y + (u === 0 ? 4.11 : 3.62), steel, steel);
  }
  if (landmarkTier(batch) === 2) {
    for (const u of [-2.7, -1.97, 1.97, 2.7]) {
      for (let row = 0; row < 5; row++) {
        const centre = y + .62 + row * .54;
        const outline = [[u - .25, centre], [u, centre - .16],
          [u + .25, centre], [u, centre + .16]];
        batch.face(outline.map(([x, h]) => up(frame(x, .278), h)), '#655f54');
      }
    }
  }
  if (register) signs.push({ label: '石雕艺术博物馆', a: frame(-1.42, .325), b: frame(1.42, .325),
    y: y + 3.02, height: .32, ink: '#40382f' });
}

function buildHuihe(batch, geo, lamps, obstacles, signs) {
  drawLandmarkPart(batch, '山麓主馆及进馆园路', (part, register) => {
    const [footprint] = huihe.host.rings;
    const base = Math.min(...footprint.map(point => groundY(geo, ...point)));
    const high = Math.max(...footprint.map(point => groundY(geo, ...point)));
    const eave = Math.max(high + 2.45, base + 5.1);
    prism(part, footprint, base - .8, eave, stone, '#a49b88', litSurface.graniteFacing);
    for (const [point, width, depth, rise] of [
      [[2101, -1134], 20, 15, 1.45],
      [[2095.5, -1102], 15, 17, 1.25],
      [[2108, -1080], 11, 12, 1.05],
    ]) {
      const roof = rect(localFrame(point, .045), 0, 0, width, depth);
      prism(part, roof, eave - .05, eave + .15, edging, '#736961', 0, 0, rise);
      if (register) obstacles.add(roof, eave + .15 + rise);
    }
    if (register) obstacles.add(footprint, eave);
    drawApproach(part, geo, huihe, 3.1, '#b6ad98');
    stoneGate(part, geo, obstacles, register);
    museumPortal(part, geo, obstacles, signs, register);
  }, 1.25);
}

export const eastSpecialtyMuseumSites = [
  ['龙山东路 · 源古历史博物馆共址院路', yardScene('13–15号楼北侧院路', yuan, 3.1, '#b9b19f')],
  ['忠仑 · 厦门惠和石雕艺术博物馆', buildHuihe],
  ['前埔中二路 · 鼓浪屿馅饼馆址', yardScene('838–840号门牌外侧铺面', pie, 2.7, '#aa9e8d')],
];
