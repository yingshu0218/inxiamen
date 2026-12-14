import layout from './jimei-civic-square-layout.json' with { type: 'json' };
import { localFrame } from './landmark-forms.js';
import { inRing, mix } from './scenery-mesh.js';

export const civicSquarePoint = localFrame(layout.origin, layout.angle);
const cosine = Math.cos(layout.angle);
const sine = Math.sin(layout.angle);

export function civicSquareLocal(x, z) {
  const east = x - layout.origin[0], south = z - layout.origin[1];
  return [east * cosine + south * sine, -east * sine + south * cosine];
}

const levels = [
  [-95, 16.1], [-25, 14.4], [40, 12.9], [150, 12.45], [315, 11.6],
  [365, 11.1], [401, 8.15], [451, 7.7], [585, 6.85], [622, 6.4],
  [695, 5.85], [749, 4.65], [770, 3.65], [794, 2.85],
];

function axialLevel(v) {
  const i = levels.findIndex(([end]) => end > v);
  if (i < 0) return levels.at(-1)[1];
  if (!i) return levels[0][1];
  const [a, bottom] = levels[i - 1], [b, top] = levels[i];
  return mix(bottom, top, (v - a) / (b - a));
}

function distanceToRing(u, v, ring) {
  if (inRing(u, v, ring)) return 0;
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length];
    const du = c - a, dv = d - b;
    const t = Math.max(0, Math.min(1, ((u - a) * du + (v - b) * dv) / (du * du + dv * dv)));
    best = Math.min(best, (u - a - t * du) ** 2 + (v - b - t * dv) ** 2);
  }
  return Math.sqrt(best);
}

// Follow only the surveyed public axis. Release the grade before nearby parcels
// and blend back to the existing terrain outside the connected public surface.
const publicGround = [
  layout.main,
  [[-49, 367], [126, 374], [117, 431], [131, 593], [122, 614], [-38, 591]],
  [[-35, 560], [142, 600], [136, 747], [100, 773], [40, 783], [3, 780], [-32, 739]],
  [[-39, 756], [7, 753], [57, 751], [93, 744], [135, 752], [172, 750],
    [176, 771], [145, 776], [99, 771], [60, 779], [10, 796], [-42, 789]],
];

export function gradeJimeiCivicSquare(x, z, original) {
  const [u, v] = civicSquareLocal(x, z);
  if (u < -150 || u > 210 || v < -48 || v > 815) return original;
  const distance = Math.min(...publicGround.map(ring => distanceToRing(u, v, ring)));
  const t = Math.min(1, distance / 24);
  return mix(axialLevel(v), original, t * t * (3 - 2 * t));
}
