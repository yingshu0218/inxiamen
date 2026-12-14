import { sampleCelestialTime } from './celestial-clock.js';
import { inRing } from './scenery-mesh.js';

export const celestialEvents = Object.freeze({
  sunrise:'日出', sunset:'日落', moonrise:'月出', moonset:'月落',
});

// Offshore viewpoints in scene coordinates. Score the open water along the
// event bearing because moonrise and moonset move between NE/SE and NW/SW.
const offshore = [
  [8200,-8000], [11000,-6200], [10400,-1500], [8700,4100], [6100,8200],
  [900,9400], [-4200,7700], [-7500,6700], [-10900,5500], [-12500,3200],
  [-10600,200], [-8200,-4300], [-6700,-6900], [-2000,-10800],
];

export function celestialView(day, event, { islands, bounds }) {
  if (!Object.hasOwn(celestialEvents, event) || !Number.isFinite(day[event])) return null;
  const eventMinute = day[event];
  const body = event.startsWith('sun') ? 'sun' : 'moon';
  const azimuth = sampleCelestialTime(day, eventMinute)[body].azimuthDeg * Math.PI / 180;
  const dx = Math.sin(azimuth), dz = -Math.cos(azimuth);
  const land = [islands.xiamen, islands.gulangyu, ...islands.neighbors];
  const inBounds = (x,z) => x >= bounds.xmin && x <= bounds.xmax && z >= bounds.zmin && z <= bounds.zmax;
  const isLand = (x,z) => land.some(ring => inRing(x,z,ring));
  let best, bestScore = -Infinity;
  for (const [x,z] of offshore) {
    if (!inBounds(x,z) || isLand(x,z)) continue;
    let open = 0;
    for (let distance=200; distance<=12000; distance+=200) {
      const px=x+dx*distance, pz=z+dz*distance;
      if (!inBounds(px,pz) || isLand(px,pz)) break;
      open=distance;
    }
    const score = open - .08*Math.hypot(x,z);
    if (score > bestScore) { best={x,z,open}; bestScore=score; }
  }
  if (!best) return null;
  const {x,z,open} = best;
  const range = 3000, y = 148;
  return {
    day, minute:Math.max(0,eventMinute-3), eventMinute,
    azimuth, openWaterMetres:open,
    station:{
      id:'sky-'+event, name:celestialEvents[event]+' · 厦门海上', x,z,
      view:{x,y,z}, lookAt:{x:x+dx*range,z:z+dz*range},
      focusHeight:y-54, fov:35, portraitFovBoost:13,
    },
  };
}
