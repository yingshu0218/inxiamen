import { Vector3 } from 'three';

// YXZ Euler rotation in radians. Preserve roll on a cockpit handoff, too.
export function encodeCamera({ position, heading, angle, fov }) {
  const values = [position.x, position.y, position.z, Math.atan2(Math.sin(heading), Math.cos(heading)), angle.x, angle.z, fov];
  return values.map((v, i) => +v.toFixed(i < 3 ? 3 : 7)).join(',');
}

export function decodeCamera(text) {
  if (!text || text.length > 150) return;
  const fields = text.split(',');
  if (fields.length !== 7 || fields.some(v => !/^-?\d{1,5}(?:\.\d{1,8})?(?:e-7)?$/.test(v))) return;
  const [x,y,z,heading,tilt,roll,fov] = fields.map(Number);
  if (Math.abs(x)>42000 || z < -35000 || z>32500 || y < 0 || y>15000 ||
      Math.abs(heading)>3.1415927 || Math.abs(tilt)>1.5707964 || Math.abs(roll)>3.1415927 ||
      fov < 5 || fov>175) return;
  return { position:new Vector3(x,y,z), heading, tilt, roll, fov };
}

export function cameraLink(href, camera, place) {
  const url = new URL(href);
  for (const key of ['view','still','sky','traffic','airline','place','map']) url.searchParams.delete(key);
  url.searchParams.set('tour','free');
  if (place) url.searchParams.set('place',place);
  url.searchParams.set('cam',encodeCamera(camera));
  return url;
}
