import { drawLandmarkPart, landmarkTier, skipLandmarkRegistration } from './landmark-detail.js';
import { ellipse, rect, up } from './landmark-forms.js';
import { groundY, litSurface, mix, prism } from './scenery-mesh.js';

// Local metres along the two towers (+u south-east) and towards the sea
// (+v). Aerial references and limits on vertical accuracy are in twins-02.
function eastCourt(batch, { site, rounded, offsetFootprint }, obstacles) {
  const tier = landmarkTier(batch);
  const stone = litSurface.crownMetal;
  const piece = (plan, bottom, top, wall, roof, style = 0, seed = 0.39) => {
    const ring = plan.map(([u, v]) => site(u, v));
    prism(batch, ring, bottom, top, wall, roof, style, seed);
    if (roof) obstacles.add(offsetFootprint(ring, 0.45), top + 0.55);
  };
  const deck = rounded(
    [
      [157, 19],
      [163, -16],
      [185, -48],
      [219, -58],
      [247, -54],
      [263, -26],
      [269, -5],
      [267, 15],
      [251, 25],
      [186, 26],
    ],
    11
  );
  piece(deck, 3.6, 12.1, '#aa9f8d', '#ccbdab');
  piece(deck, 12, 19.8, '#627d87', null, litSurface.shopfront);
  piece(deck, 19.78, 21.1, '#e0d9ce', '#bbb9ad', stone);

  // A long blue roof and a bank of narrow parallel panels run behind
  // the seaward parapet. The imagery does not resolve their use.
  const lightwell = rounded(
    [
      [184, -7],
      [264, -7],
      [264, 14],
      [184, 14],
    ],
    6
  );
  piece(lightwell, 21, 22.3, '#a4b5b7', '#407f8a');
  const shade = rounded(
    [
      [184, 11],
      [253, 11],
      [253, 23],
      [184, 23],
    ],
    1.3
  );
  piece(shade, 21, 23.1, '#e3dcca', '#8b9797', stone);
  if (tier > 0) {
    for (const [v0, v1, y, start, step, finish] of [
      [-6, 10.8, 22.34, 196, 4, 262],
      [11, 23, 23.16, 185, 2.4, 252],
    ]) {
      for (let u = start; u < finish; u += step) {
        batch.top(
          rect(site, u, (v0 + v1) / 2, 0.3, v1 - v0).map((p) => up(p, y)),
          '#d8dbd3'
        );
      }
    }
  }

  // The recessed crescent wraps around an open court in two steps.
  function arc(radius, degrees) {
    const a = (degrees * Math.PI) / 180;
    return [224 + radius * Math.cos(a), -3 + radius * Math.sin(a)];
  }
  for (const [from, to, inset, radius, h] of [
    [183, 292, 33, 53, 38],
    [293, 358, 30, 43, 30],
  ]) {
    const count = Math.ceil((to - from) / 5);
    const line = Array.from({ length: count + 1 }, (_, i) => mix(from, to, i / count));
    const wing = [...line.map((a) => arc(radius, a)), ...line.toReversed().map((a) => arc(inset, a))];
    piece(wing, 21, h - 0.9, '#365a71', null, 2, 0.67);
    piece(wing, h - 1, h, '#dfdace', '#c3c2b9', stone);
    for (let i = 0; i < count; i++) {
      for (const r of [radius - 1, (inset + radius) / 2 - 0.5]) {
        const left = line[i] + 0.24,
          right = line[i + 1] - 0.24;
        const back = r - (radius - inset) * 0.425;
        const corners = [arc(r, left), arc(r, right), arc(back, right), arc(back, left)];
        batch.top(
          corners.map((p) => up(site(...p), h + 0.075)),
          '#4b5e6a'
        );
      }
    }
  }

  // Keep the ends of the curved slab narrow. A glazed screen is inset
  // between projecting pale returns, with a small oval cap at the back.
  const slab = rounded(
    [
      [160, 23],
      [159, 8],
      [163, -11],
      [173, -28],
      [187, -43],
      [198, -49],
      [204, -45],
      [202, -37],
      [194, -21],
      [193, -8],
      [197, 1],
      [190, 8],
      [173, 18],
    ],
    7
  );
  piece(slab, 20.5, 71.9, '#385a70', null, 2, 0.51);
  piece(slab, 71.87, 73.65, '#e3e0d7', '#a6afb1', stone);
  const cap = ellipse((u, v) => [u, v], 194, -39.5, 5.7, 5.5);
  piece(cap, 73.6, 75.4, '#b8bcb5', '#e4e1d6');
  for (const [u, v, w, d] of [
    [161, 15, 2.4, 10],
    [192, -6, 2, 10],
    [196, -42, 2.4, 7],
  ]) {
    const ring = rect(site, u, v, w, d);
    prism(batch, ring, 20, 73.7, '#d5d4cb', '#ede8dc', stone);
    obstacles.add(offsetFootprint(ring, 0.45), 74.2);
  }
  // Reserve the projecting ribbons when registering the far mesh, even
  // though only the two closer tiers draw them.
  const contour = slab.map(([u, v]) => site(181 + (u - 181) * 1.016, -11 + (v + 11) * 1.016));
  obstacles.add(offsetFootprint(contour, 0.45), 74.2);
  if (tier > 0) {
    for (let y = 24; y < 71; y += tier === 2 ? 4.2 : 8.4) {
      for (let i = 0; i < contour.length; i++) {
        const a = contour[i],
          b = contour[(i + 1) % contour.length];
        batch.face([up(a, y), up(a, y + 0.35), up(b, y + 0.35), up(b, y)], '#b3c6ca', stone);
      }
    }
  }
}

function forecourt(batch, geo, site, lamps, plantings) {
  const tier = landmarkTier(batch);
  // The terrain drops more than ten metres between the north-west return
  // and the promenade. Drape each course independently of the level mall.
  const point = (u, v, dy) => {
    const p = site(u, v);
    // At the seawall the visible terrain clamps submerged DEM samples.
    // Match the street surface there so it cannot cut through the verge.
    return up(p, Math.max(groundY(geo, ...p), geo.roadTerrainAt(...p)) + dy);
  };
  const paving = litSurface.graniteMall;
  function strip(start, end, inner, outer, color, style = paving, dy = 0.24) {
    const spacing = end - start < 80 ? 2.6 : 4;
    const count = Math.ceil((end - start) / spacing);
    const rows = Math.ceil(Math.max(...[start, (start + end) / 2, end].map((u) => outer(u) - inner(u))) / 4);
    function edge(u) {
      return Array.from({ length: rows + 1 }, (_, i) => point(u, mix(inner(u), outer(u), i / rows), dy));
    }
    let last = edge(start);
    for (let i = 1; i <= count; i++) {
      const next = edge(mix(start, end, i / count));
      for (let j = 0; j < rows; j++) {
        batch.top([last[j], last[j + 1], next[j + 1], next[j]], color, style);
      }
      last = next;
    }
  }
  // Centre lines of the existing loop and seawall walk. Leave the
  // carriageway, crossing and the bridge stair at u=135 unobstructed.
  const road = (u) => 49.5 - 0.0487 * u;
  const walk = (u) => (u < 135 ? 66 - 0.022 * u : 63 - 0.052 * (u - 135));
  const step = (u) => road(u) - 3.55;
  const edge = (u) => road(u) + 3.55;
  const border = (u) => walk(u) - 2.35;
  // Use common edges instead of laying coplanar trim over the paving.
  strip(
    -109,
    106,
    () => 21,
    (u) => step(u) - 1.2,
    '#c8bca9'
  );
  strip(-109, 106, (u) => step(u) - 1.2, step, '#979588');
  strip(
    -115,
    -99,
    () => -22,
    () => 21,
    '#baaf9c',
    paving,
    0.37
  );
  strip(
    101,
    114,
    () => -37,
    () => 21,
    '#d3c7b3'
  );
  // Paving follows the recessed entrance. Leave space for the two tree beds.
  const apron = (u) => 38.6 + 3.5 * Math.cos(u * 0.062);
  strip(-43, 43, () => 27, apron, '#ad9c84', paving, 0.36);
  strip(-43, 43, (u) => apron(u) - 0.95, apron, '#e1d6b9', paving, 0.5);
  for (const [from, to, centre] of [
    [-102, -61, (u) => 43 - ((u + 101) * 0.34) / 6],
    [55, 101, (u) => 38 + ((u - 56) * 0.04) / 6],
  ]) {
    strip(
      from,
      to,
      (u) => centre(u) - 1.95,
      (u) => centre(u) + 1.95,
      '#ddd5be',
      paving,
      0.43
    );
    strip(
      from + 0.5,
      to - 0.5,
      (u) => centre(u) - 1.53,
      (u) => centre(u) + 1.53,
      '#647c48',
      0,
      0.53
    );
  }
  strip(
    -105,
    109,
    (u) => edge(u) + 1.45,
    (u) => border(u) - 2.6,
    '#88965e',
    0,
    0.32
  );
  strip(-105, 109, edge, (u) => edge(u) + 1.45, '#c5beaa', paving, 0.32);
  strip(-105, 109, (u) => border(u) - 2.6, border, '#c9c1ae', paving, 0.32);
  for (const u of [-79, -13, 6, 72]) strip(u - 2, u + 2, edge, border, '#d6c9b0', paving, 0.51);

  // The next forecourt bends with the ramp, inside its guardrail.
  const eastEdge = (u) => (u <= 245 ? 39 : 39 - (u - 245) * 0.64);
  strip(132, 269, (u) => -57 - 0.067 * (u - 132), eastEdge, '#c9baa1');
  strip(132, 260, (u) => eastEdge(u) - 6, eastEdge, '#998d7e', paving, 0.33);
  strip(142, 244, (u) => eastEdge(u) + 0.2, border, '#6a824e', 0);
  strip(142, 244, (u) => border(u) - 3, border, '#cdc5ae', paving, 0.31);
  strip(
    137,
    153,
    () => -48,
    () => -4,
    '#978c7c',
    paving,
    0.37
  );
  strip(
    137,
    153,
    () => 8,
    () => 30,
    '#988c7b',
    paving,
    0.37
  );
  // Carry the verge around the eastern return, stopping short of the
  // ramp and the pedestrian junction by the sea.
  const verge = [
    [245, 47],
    [254, 42],
    [262, 36],
    [269, 27],
    [275, 15],
    [279, 4],
    [280, -12],
    [278, -27],
    [274, -42],
    [271, -54],
  ];
  for (let i = 1; i < verge.length; i++) {
    const [u, v] = verge[i - 1],
      [r, w] = verge[i];
    const ds = Math.hypot(r - u, w - v);
    const offset = (k) => [mix(u, r, k), mix(v, w, k)];
    const n = Math.ceil(ds / 3);
    const cross = (k) => {
      const [x, z] = offset(k);
      return [point(x - 6, z - 3, 0.29), point(x + 1.2, z + 1, 0.29)];
    };
    let prev = cross(0);
    for (let j = 1; j <= n; j++) {
      const next = cross(j / n);
      batch.top([...prev, next[1], next[0]], '#6c844e');
      if (j % 2 === 1)
        plantings.push([...point(...offset((j - 0.5) / n), 0.25), 4.7 + Math.sin(i), 4 + (i % 3), 0.59]);
      prev = next;
    }
  }
  const beds = [
    [-100, -83],
    [-73, -23],
    [15, 63],
    [82, 104],
    [146, 239],
  ];
  for (const [a, b] of [
    [-103, -84],
    [-72, -19],
    [12, 66],
    [80, 103],
    [145, 237],
  ]) {
    // Pale stone seat wall and a slatted seat, facing the water.
    for (let u = a + 2; u < b; u += 10) {
      const v = border(u) - 3;
      const [, y] = point(u, v, 0.35);
      if (tier > 0) {
        prism(batch, rect(site, u, v, 2.8, 0.65), y - 0.25, y + 0.38, '#b4b4a4', '#c7c7b6');
        prism(batch, rect(site, u, v, 2.92, 0.73), y + 0.37, y + 0.5, '#866a4b', '#a27f58');
      }
      plantings.push([...point(u, v - 1.5, 0.42), 1.25, 9, 0.63]);
    }
  }
  for (const [a, b] of beds) {
    const start = (u) => (u > 135 ? eastEdge(u) + 2.5 : edge(u) + 2.1);
    const end = (u) => border(u) - 3.3;
    strip(a, b, start, end, '#576f46', 0, 0.42);
    for (let u = a + 1.8, i = 0; u < b; i++, u += 5.8) {
      const v = mix(start(u), end(u), 0.46 + 0.23 * Math.sin(u * 1.64));
      const [x, y, z] = point(u, v, 0.31);
      plantings.push([x, y, z, 5.6 + 1.27 * Math.cos(u), 3 + (i % 4), 0.51 + 0.16 * Math.sin(u)]);
      for (const dv of [-1.65, 1.65]) {
        plantings.push([...point(u + 1.2, v + dv, 0.38), 1.5 + 0.3 * Math.cos(u), 8 + (i % 3), 0.63]);
      }
    }
  }
  // Return planting along the service street and the two short entrance beds.
  for (const [u0, v0, du, dv, count] of [
    [-131, -21, 0.1, 6.1, 11],
    [-101, 43, 6, -0.34, 7],
    [56, 38, 6, 0.04, 8],
    [127, -45, 0.32, 6, 13],
    [145, -60, 6.6, -0.89, 17],
    [-95, -51.2, 6.5, -0.47, 9],
    [52, -62.8, 6.1, -0.55, 10],
  ]) {
    for (let i = 0; i < count; i++) {
      const u = u0 + i * du,
        v = v0 + i * dv;
      plantings.push([...point(u, v, 0.1), 5.8 + 1.2 * Math.sin(i * 2.1), 3 + (i % 5), 0.51]);
    }
  }
  for (let u = -97; u <= 239; u += 16) {
    if (u > 106 && u < 144) continue;
    const v = border(u) - 2.3;
    const [x, y, z] = point(u, v, 0.19);
    lamps.add(x, y + 3.66, z, '#ffe3ac', 0.95);
    if (tier === 0) continue;
    prism(batch, rect(site, u, v, 0.19, 0.19), y - 0.33, y + 3.61, '#445968', '#435a61');
    prism(
      batch,
      rect(site, u, v, 0.38, 0.38),
      y + 3.57,
      y + 4.03,
      '#f8e3b6',
      '#7a847f',
      litSurface.canopyLight
    );
  }
}

export function buildStraitsWaterfront(batch, geo, frame, lamps, obstacles, plantings) {
  drawLandmarkPart(
    batch,
    '东南侧弧形楼',
    (part, initial) => eastCourt(part, frame, initial ? obstacles : skipLandmarkRegistration),
    1.65
  );
  drawLandmarkPart(
    batch,
    '滨水前场',
    (part, initial) =>
      forecourt(
        part,
        geo,
        frame.site,
        initial ? lamps : skipLandmarkRegistration,
        initial ? plantings : skipLandmarkRegistration
      ),
    1.6
  );
}
