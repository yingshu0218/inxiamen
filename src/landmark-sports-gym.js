import { cylinder, groundY, litSurface, mix, prism } from './scenery-mesh.js';
import { rect, up } from './landmark-forms.js';
import { gymPoint as xy, sportsGym } from './downtown-landmark-layout.js';

export function buildSportsGym(batch, geo, lamps, obstacles, signs) {
  const base = Math.max(...sportsGym.map((q) => groundY(geo, ...q))) + .3;
  const p = (u, v, y) => up(xy(u, v), base + y);
  const drift = (u) => (u + 74) * .028;
  const roofV = (u,t) => drift(u) + t * (t < 0 ? 30.05 : 31.8) + 4.5;
  prism(batch, sportsGym, base - 2.75, base + 1.3, '#aaa99b', null, litSurface.graniteFacing);
  prism(batch, sportsGym, base + 1.3, base + 11.6, '#7999a2', '#c1c6bc', litSurface.railGlass, .64, 0, 22);
  for (const [a, b, rise] of [[-75.8, -21, 3.2], [-21, 21, 1.1], [21, 108, 3.45]]) {
    const point = (u, t) => p(u, roofV(u,t), 12.1 + rise * (1 - t * t));
    const material = rise > 2 ? '#dce1d8' : '#b8b9a9';
    for (let n = 0; n < 16; n++) {
      const left = mix(a, b, n / 16), right = mix(a, b, (n + 1) / 16);
      for (let j = 1; j <= 10; j++) {
        const t0 = 2 * (j - 1) / 10 - 1, t1 = 2 * j / 10 - 1;
        batch.top([point(left, t0), point(right, t0), point(right, t1), point(left, t1)], material,
          litSurface.railRoof, .68, [[left, t0 * 31], [right, t0 * 31], [right, t1 * 31], [left, t1 * 31]]);
      }
      for (const t of [-1, 1]) {
        const low = (u) => p(u, roofV(u,t), 11.36);
        batch.face([low(left), point(left, t), point(right, t), low(right)], '#e1e0d3', litSurface.railEave);
      }
    }
    for (const u of [a, b]) {
      for (let j = 1; j <= 12; j++) {
        const q = point(u, (j - 1) / 6 - 1), r = point(u, j / 6 - 1);
        batch.face([[q[0], base + 11.33, q[2]], q, r, [r[0], base + 11.33, r[2]]], '#d0d5ce');
      }
    }
  }
  // The lower central roof separates the large north and south hall volumes.
  for (const u of [-12,0,12]) {
    prism(batch,rect(xy,u,8.5,4.2,38),base+12.42,base+14.28,
      '#a9ada3','#bfc4b9',litSurface.crownMetal);
    prism(batch,rect(xy,u,8.5,2.4,28),base+14.28,base+14.51,
      '#bbc4bf','#7f9a9e',litSurface.railGlass);
  }
  for (const side of [-1, 1]) {
    for (let u = -67; u <= 104; u += 7.2) {
      const v = drift(u) + 4.4 + side * (side<0 ? 29.5 : 30.8);
      batch.face([p(u - 1.9, v, 1.35), p(u + .57, v + side * 1.12, 11.81),
        p(u + 3.0, v + side * .63, 11.81), p(u - .57, v, 1.35)], '#e2e0d1', litSurface.paleStone);
      if (Math.round((u + 67) / 7.2) % 3 === 0) lamps.add(...p(u, v + side * .65, 3.5), '#ffe8bf', 1.18);
    }
  }
  const apron = rect(xy, 105, 9.4, 7, 43);
  prism(batch, apron, base + 4.9, base + 5.72, '#c1c4bb', '#d2d6cb', litSurface.railEave);
  for (const v of [-9, 6, 21, 27]) {
    const [x, z] = xy(107.85, v);
    cylinder(batch, x, z, base, base + 5.04, .32, .24, '#c6c9bc', 10);
  }
  const eastCanopy=rect(xy,24,-26.6,32,8.5);
  prism(batch,eastCanopy,base+4.4,base+5.23,'#bcc2bb','#d0d5cc',litSurface.railEave);
  for(const u of [10,24,38]){
    const [x,z]=xy(u,-30.45);
    cylinder(batch,x,z,groundY(geo,x,z)-.35,base+4.55,.25,.19,'#c1c6be',8);
  }
  const approach=xy(24,-37.4);
  const pavement=groundY(geo,...approach)+.17;
  for(let i=0;i<5;i++){
    const h=mix(pavement,base+1.3,(i+1)/5);
    prism(batch,rect(xy,24,-36.8+i*1.72,22,1.8),h-.55,h,'#aaa896','#c7c3b4');
  }
  signs.push({ label: '综合健身馆', a: xy(108.56, 20), b: xy(108.56, -2),
    y: base + 5, height: .66, ink: '#4f676a' });
  obstacles.add(sportsGym, base + 15.55);
  obstacles.add(eastCanopy,base+5.23);
}
