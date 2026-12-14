import sites from './public-service-sites.json' with { type: 'json' };
import { groundY, inRing, litSurface, mix, prism, signedArea } from './scenery-mesh.js';
import { localFrame, rect, up } from './landmark-forms.js';

const paint = {
  police: ['#d6d3c9', '#777a6c', litSurface.office],
  garage: ['#c6beb0', '#cdd2d0', litSurface.paleStone],
  'fire-office': ['#8f4e42', '#a29787', litSurface.office],
  'hospital-main': ['#e0d9c8', '#d3d0ba', litSurface.hallWindow],
  'hospital-annex': ['#b9c3bc', '#d7d4c7', litSurface.railGlass],
};

function placePaving(batch, geo, ring, color) {
  batch.top(ring.map(p => up(p, groundY(geo, ...p) + .18)), color, litSurface.railPlaza);
}

function garageDoors(batch, ring, floor) {
  const [a, b] = signedArea(ring) > 0 ? ring : [ring[1], ring[0]];
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  const point = (t, offset) => [mix(a[0], b[0], t) + dz * offset / length, mix(a[1], b[1], t) - dx * offset / length];
  for (const [from, to] of [[.10,.44],[.56,.90]]) {
    const left = point(from,.12), right = point(to,.12);
    batch.face([up(left,floor+.18), up(left,floor+4), up(right,floor+4), up(right,floor+.18)], '#793c37');
    const trackLeft = point(from,.13), trackRight = point(to,.13);
    for (const y of [1.1,2.1,3.1]) {
      batch.face([up(trackLeft,floor+y), up(trackLeft,floor+y+.07), up(trackRight,floor+y+.07), up(trackRight,floor+y)], '#b37664');
    }
  }
}

function roofServices(batch, ring, top) {
  const perimeter = signedArea(ring) > 0 ? ring : ring.toReversed();
  let edgeLength = 0, edgeStart, edgeEnd;
  for (const [i, a] of perimeter.entries()) {
    const b = perimeter[(i+1)%perimeter.length];
    const length = Math.hypot(b[0]-a[0], b[1]-a[1]);
    if (length <= edgeLength) continue;
    edgeLength = length;
    edgeStart = a;
    edgeEnd = b;
  }
  const angle = Math.atan2(edgeEnd[1]-edgeStart[1], edgeEnd[0]-edgeStart[0]);
  const frame = localFrame(edgeStart, angle);
  const strip = rect(frame,edgeLength*.52,4,edgeLength*.42,3);
  if (strip.every(([x,z]) => inRing(x,z,ring))) {
    prism(batch,strip,top,top+.44,'#a2aaa4','#bcc5c1',litSurface.railEave);
  }
}

export function buildPublicServices(batch, geo, lamps, obstacles) {
  for (const site of sites) {
    for (const {rings:[ring,...holes], height, role} of site.buildings) {
      const terrain = ring.map(p => groundY(geo, ...p));
      const low = Math.min(...terrain), base = Math.max(...terrain), top = base + height;
      const [wall, roof, style] = paint[role];
      prism(batch, ring, low - .8, base + .5, '#a9a394', null, 0, 0, 0, 0, holes);
      prism(batch, ring, base + .5, top - .7, wall, null, style, .28, 0, 0, holes);
      prism(batch, ring, top - .7, top, wall, roof, litSurface.railEave, 0, 0, litSurface.railRoof, holes);
      if (role === 'garage') garageDoors(batch, ring, base);
      if (role === 'police') {
        const frame = localFrame([site.x,site.z],-.287);
        const court = rect(frame,-5,13,22,22);
        prism(batch,court,top,top+.18,'#8d926f','#667e61');
        prism(batch,rect(frame,-5,-16,24,12),top,top+.48,'#aaa68f','#ccc5ae');
        prism(batch,rect(frame,8,-17,6,11),top,top+1.64,'#cbcac1','#dfded1');
        prism(batch,rect(frame,-18,4,3,14),base+3.3,base+3.8,'#405c79','#b8c7cc');
      }
      if (role === 'hospital-main') {
        roofServices(batch, ring, top);
      }
      obstacles.add(ring, top, holes);
    }
  }

  placePaving(batch,geo,[[-3205,-1255],[-3198,-1257],[-3186,-1219],[-3195,-1216]],'#a5aa9f');

  // Keep the forecourt inside the site and clear of the public carriageway.
  placePaving(batch,geo,[[-513,-7276],[-464,-7271],[-455,-7259],[-483,-7262],[-517,-7267]],'#b6ac99');
  placePaving(batch,geo,rect(localFrame([-511,-7225],.55),0,0,18,34),'#598473');
  placePaving(batch,geo,[[-3381,735],[-3334,721],[-3326,728],[-3377,743]],'#b7bab5');
}
