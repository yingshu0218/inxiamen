// A reflection is filtered at the resolution of its own texture. Once the
// narrowest footprint at sea level spans many metres, a road marking or a
// treetop contributes less than a texel. Keep the full terrain, skyline,
// bridges and taller waterfront structures. Never filter a night capture.
export function mirrorFootprint(camera, width, height, darkness) {
  if (darkness > 0 || camera.position.y < 3000 || !camera.isPerspectiveCamera) return 0;
  const focal = Math.max(height, width / camera.aspect) / (2 * Math.tan(camera.getEffectiveFOV() * Math.PI / 360));
  const metres = camera.position.y / focal;
  return metres >= 10 ? Math.min(metres, 32) : 0;
}

// Cache the upper extent of immutable, upright architectural meshes. Using
// the top above sea level keeps elevated decks even if the deck is thin.
const tops = new WeakMap();
function lowSurface(mesh, metres) {
  if (mesh.material?.userData?.canopy || mesh.material?.userData?.cloudFoliage) return true;
  const g = mesh.geometry, p = g.attributes.position;
  if (!g.attributes.surfaceData || !p || mesh.isInstancedMesh || mesh.isSkinnedMesh) return false;
  const m = mesh.matrixWorld.elements;
  if (m[1] || m[9] || m[5] <= 0 || !g.boundingSphere) return false;
  const limit = (metres * 1.5 - m[13]) / m[5];
  const {center, radius} = g.boundingSphere;
  if (center.y - radius >= limit) return false;
  if (center.y + radius < limit) return true;
  if (p.itemSize !== 3 || p.normalized || p.isInterleavedBufferAttribute) return false;
  let top = tops.get(p);
  if (top?.version !== p.version) {
    let y = -Infinity;
    for (let i = 1; i < p.array.length; i += 3) y = Math.max(y, p.array[i]);
    top = {version: p.version, y};
    tops.set(p, top);
  }
  return top.y < limit;
}

export function captureSea(scene, metres, render) {
  if (!metres) return render();
  // Layers affect just this draw. Hiding a parent would also remove its
  // children, which may include the bridge towers or a roof-mounted sign.
  const omitted = [];
  try {
    scene.traverseVisible(mesh => {
      if (mesh.isMesh && mesh.layers.mask === 1 && lowSurface(mesh, metres)) {
        omitted.push(mesh);
        mesh.layers.mask = 0;
      }
    });
    return render();
  } finally {
    for (const mesh of omitted) mesh.layers.mask = 1;
  }
}
