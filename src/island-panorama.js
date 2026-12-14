import { Vector3 } from 'three';

export const panoramaName = '厦门岛全景环绕';
export const panoramaDuration = 240;
export const panoramaViews = { start: 0, south: 30, east: 90, north: 150, west: 210 };

export function createIslandPanorama(coast, bounds) {
  const xs = coast.map(p => p[0]), zs = coast.map(p => p[1]);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const z = (Math.min(...zs) + Math.max(...zs)) / 2;
  const radius = Math.min(13800, x-bounds.xmin-200, bounds.xmax-x-200,
    z-bounds.zmin-200, bounds.zmax-z-200);
  const position = new Vector3();
  function sample(seconds, aspect) {
    const angle = ((seconds % panoramaDuration) / panoramaDuration - .125) * 2 * Math.PI;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const portrait = Math.min(1, Math.max(0, (1-aspect)/.6));
    const y = 5200 + 3900*portrait;
    position.set(x+radius*sin, y, z+radius*cos);
    const tilt = -Math.atan2(y-75, radius);
    const up = Math.cos(tilt), down = -Math.sin(tilt);
    let halfHeight = 0;
    for (const [px,pz] of coast) {
      const rx = px-x, rz = pz-z;
      const sideways = rx*cos-rz*sin, along = rx*sin+rz*cos;
      const depth = (radius-along)*up+(y-75)*down;
      halfHeight = Math.max(halfHeight, Math.abs(sideways)/(aspect*depth), Math.abs(along*down)/depth);
    }
    const fov = Math.max(38, 2*Math.atan(halfHeight/.86)*180/Math.PI);
    return { position, heading: -angle, tilt, fov, name: panoramaName };
  }
  let lastAspect, safeFov;
  function frameFov(aspect) {
    if (aspect !== lastAspect) {
      lastAspect = aspect;
      safeFov = Math.max(...Array.from({length:240}, (_,seconds) => sample(seconds, aspect).fov));
    }
    return safeFov;
  }
  return { radius, centre:{x,z}, sample, frameFov };
}
