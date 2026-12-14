// Anchor an orthographic shadow map in its own texel grid.
// Three's directional shadow camera looks down -Z with world Y as its up vector.
export function snapShadowTarget(target, direction, camera, mapSize) {
  const horizontal = Math.hypot(direction.x, direction.z);
  if (horizontal < 1e-6) return;
  const rx = direction.z / horizontal, rz = -direction.x / horizontal;
  const ux = direction.y * rz, uy = horizontal, uz = -direction.y * rx;
  const width = (camera.right - camera.left) / mapSize.x;
  const height = (camera.top - camera.bottom) / mapSize.y;
  const u = target.x * rx + target.z * rz;
  const v = target.x * ux + target.y * uy + target.z * uz;
  const du = Math.round(u / width) * width - u;
  const dv = Math.round(v / height) * height - v;
  target.x += du * rx + dv * ux;
  target.y += dv * uy;
  target.z += du * rz + dv * uz;
}
