import { DynamicDrawUsage, Frustum, Matrix4, Mesh, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaceAttribute } from './render-memory.js';
import { MeshBatch } from './scenery-mesh.js';
import { projectedPixels } from './streaming/distance.js';

const landmarks = new WeakMap();
const frustum = new Frustum();
const viewProjection = new Matrix4();
const eye = new Vector3();
export const skipLandmarkRegistration = { add() {}, push() {} };

export function drawLandmarkPart(batch, name, draw, scale, options) {
  if (batch.landmarkRegister) return batch.landmarkRegister(name, draw, scale, options);
  return draw(batch, true);
}

export const landmarkTier = batch => batch.landmarkTier ?? 2;

export function registerLandmarkDetail(parent, material, name, draw, { scale = 1, shadows = true } = {}) {
  function make(tier) {
    const batch = new MeshBatch();
    batch.landmarkTier = tier;
    const result = draw(batch, tier === 0);
    const mesh = batch.finish(parent, material, name);
    if (mesh) {
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      mesh.geometry.computeBoundingBox();
    }
    return { mesh, result };
  }

  const { mesh, result } = make(0);
  if (!mesh) return result;
  const entries = landmarks.get(parent) ?? [];
  landmarks.set(parent, entries);
  const bounds = mesh.geometry.boundingBox.clone().expandByScalar(6);
  entries.push({ far: mesh, detail: null, tier: 0, scale, bounds, make });
  return result;
}

// Keep the far silhouette as a single draw per site. Local upgrades remove
// only their index ranges from this geometry, so adjacent far spans stay visible.
export function mergeLandmarkSilhouette(parent, name, first) {
  const entries = landmarks.get(parent)?.slice(first).filter(entry => entry.far?.castShadow);
  if (!entries || entries.length < 2) return;
  const geometry = mergeGeometries(entries.map(entry => entry.far.geometry));
  geometry.setAttribute('surfaceData',surfaceAttribute(geometry.attributes.surfaceData.array));
  geometry.computeBoundingSphere();
  const mesh = new Mesh(geometry, entries[0].far.material);
  mesh.name = name + ' · 远景';
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  geometry.index.setUsage(DynamicDrawUsage);
  const silhouette = { geometry, original: geometry.index.array.slice(), entries, dirty: false };
  let offset = 0;
  for (const entry of entries) {
    const end = offset + entry.far.geometry.index.count;
    entry.range = [offset, end];
    entry.silhouette = silhouette;
    entry.far.geometry.dispose();
    entry.far.removeFromParent();
    entry.far = null;
    offset = end;
  }
}

export const landmarkPartCount = parent => landmarks.get(parent)?.length ?? 0;

function syncSilhouettes(entries) {
  for (const { silhouette } of entries) {
    if (!silhouette?.dirty) continue;
    const { geometry, original } = silhouette;
    let drawCount = 0;
    for (const part of silhouette.entries) {
      if (part.detail) continue;
      const [start, end] = part.range;
      geometry.index.array.set(original.subarray(start, end), drawCount);
      drawCount += end - start;
    }
    geometry.setDrawRange(0, drawCount);
    geometry.index.clearUpdateRanges();
    if (drawCount) geometry.index.addUpdateRange(0, drawCount);
    geometry.index.needsUpdate = true;
    silhouette.dirty = false;
  }
}

// The streamed city and the landmark silhouettes use the same final view.
// The smallest visible details determine residency even for long crossings.
export function updateLandmarkDetail(parent, camera, renderHeight, { maxBuilds = 1 } = {}) {
  const entries = landmarks.get(parent);
  if (!entries?.length || !(renderHeight > 0)) return;
  camera.getWorldPosition(eye);
  viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(viewProjection, camera.coordinateSystem);
  const pixelScale = projectedPixels(1, 1, camera.getEffectiveFOV(), renderHeight);
  const pending = [];
  for (const entry of entries) {
    const reach = entry.scale * pixelScale / Math.max(1, entry.bounds.distanceToPoint(eye));
    const visible = frustum.intersectsBox(entry.bounds);
    const near = reach >= (entry.tier === 2 ? .64 : .82);
    const middle = reach >= (entry.tier > 0 ? .18 : .25);
    const tier = near ? 2 : middle ? 1 : 0;
    if (tier === entry.tier) continue;
    if (!tier || (!visible && tier < entry.tier)) {
      setDetail(entry, null, 0);
    } else if (visible) {
      pending.push({ entry, tier, priority: tier * reach });
    }
  }
  pending.sort((a, b) => b.priority - a.priority);
  for (const { entry, tier } of pending.slice(0, maxBuilds)) {
    const { mesh } = entry.make(tier);
    if (mesh) setDetail(entry, mesh, tier);
  }
  syncSilhouettes(entries);
}

// The city group can be reused after returning to the lobby. Keep its far
// geometry and shared materials available for the next flight.
export function releaseLandmarkDetail(parent) {
  const entries = landmarks.get(parent);
  if (!entries) return;
  for (const entry of entries) {
    if (entry.detail) setDetail(entry, null, 0);
  }
  syncSilhouettes(entries);
}

function setDetail(entry, mesh, tier) {
  const replacingFar = Boolean(entry.detail) !== Boolean(mesh);
  if (entry.detail) {
    entry.detail.removeFromParent();
    entry.detail.geometry.dispose();
  }
  entry.detail = mesh;
  entry.tier = tier;
  if (entry.silhouette) entry.silhouette.dirty ||= replacingFar;
  else entry.far.visible = !mesh;
}
