// Check the geometry used by the renderer, including its streamed detail tiers.
import assert from 'node:assert/strict';
import { openWorld } from './streaming-headless-world.mjs';

const world = await openWorld('.', false, { packed: true });
try {
  const { load, geo, three } = world;
  const { MeshBatch, ObstacleIndex, LampBatch, groundY } = await load('src/scenery-mesh.js');
  const { buildTowers } = await load('src/landmark-towers.js');
  const { tourStops } = await load('src/route.js');
  const base = groundY(geo, -4171.8, 4633.05);
  const obstacles = new ObstacleIndex(),
    lamps = new LampBatch();
  const batch = new MeshBatch(),
    signs = [],
    plantings = [];
  const count = () => [lamps.positions.length, signs.length, plantings.length, obstacles.cells.size];
  const tips = [];
  const seaward = tourStops.find((view) => view.id === 'shimao').view;
  function checkLettering(part) {
    const mat = new three.MeshBasicMaterial({ side: three.DoubleSide });
    const mesh = part.finish(new three.Group(), mat, 'hotel');
    const start = new three.Vector3(seaward.x, seaward.y, seaward.z);
    // Cast through the entire glyph rectangle. The ends used to fold into
    // the hull near the sharp return of the hotel facade.
    for (const { label, a, b, y, height } of signs) {
      for (const t of [0, 0.15, 0.25, 0.5, 0.75, 0.85, 1])
        for (const k of [0, 0.25, 0.5, 0.75, 1]) {
          const point = new three.Vector3(a[0] + (b[0] - a[0]) * t, y + height * k, a[1] + (b[1] - a[1]) * t);
          const ray = new three.Raycaster(start, point.clone().sub(start).normalize());
          const hit = ray.intersectObject(mesh, false)[0];
          const gap = hit?.distance - start.distanceTo(point);
          assert(gap > 0.09 && gap < 3, label + ' is clipped or detached ' + gap);
        }
    }
    mat.dispose();
    mesh.geometry.dispose();
  }
  function check(part, name) {
    const p = Float32Array.from(part.positions);
    assert(p.length && [p, part.normals, part.uvs, part.surfaces].every((a) => a.every(Number.isFinite)));
    if (name === '东南侧弧形楼') {
      for (let j = 0; j < p.length; j += 3) {
        assert(
          obstacles.heightAt(p[j], p[j + 2]) >= p[j + 1],
          'unprotected projecting edge ' + p.slice(j, j + 3)
        );
      }
    }
    const tri = new three.Triangle(),
      centre = new three.Vector3();
    for (let i = 0; i < part.indices.length; i += 3) {
      tri.a.fromArray(p, part.indices[i] * 3);
      tri.b.fromArray(p, part.indices[i + 1] * 3);
      tri.c.fromArray(p, part.indices[i + 2] * 3);
      assert(tri.getArea() > 1e-7, name + ' collapsed triangle ' + i / 3);
      // The far tier contains just the ground courses, without lamps or seats.
      if (name === '滨水前场' && part.landmarkTier === 0) {
        const { x, y, z } = tri.getMidpoint(centre);
        assert(y > geo.roadTerrainAt(x, z) + 0.02, 'terrain breaks through paving at ' + [x, z]);
      }
    }
    let peak = 0;
    for (let i = 3; i < p.length; i += 3) if (p[i + 1] > p[peak + 1]) peak = i;
    return p.slice(peak, peak + 3);
  }
  batch.landmarkRegister = (name, draw) => {
    const sizes = [];
    const tower = name === '西塔' || name === '东塔';
    const lampIndex = lamps.positions.length;
    for (let tier = 0; tier <= 2; tier++) {
      const part = new MeshBatch(),
        previous = count();
      part.landmarkTier = tier;
      draw(part, tier === 0);
      if (tier) assert.deepEqual(count(), previous);
      sizes.push(part.indices.length / 3);
      const [x, y, z] = check(part, name);
      if (!tower) continue;
      if (name === '东塔' && tier === 2) checkLettering(part);
      const [cx, cz] = name === '西塔' ? [-4224.5, 4576.3] : [-4119.1, 4689.8];
      assert((x - cx) * 0.6805 + (z - cz) * 0.73275 < -20, 'luff must face north-west');
      assert(Math.abs(y - base - 300) < 0.05, name + ' crest ' + (y - base));
      const [lx, ly, lz] = lamps.positions.slice(lampIndex, lampIndex + 3);
      assert(ly > y && ly - y < 1 && Math.hypot(lx - x, lz - z) < 2);
      const ceiling = obstacles.heightAt(x, z);
      assert(ceiling > ly && ceiling - y < 2);
      assert(obstacles.heightAt(cx + 16, cz + 17) < base + 284, 'air above the shoulder is blocked');
      tips.push([x, y, z]);
    }
    console.log(name, sizes, tower ? 'crest above datum ' + (tips.at(-1)[1] - base).toFixed(3) : '');
  };
  buildTowers(batch, geo, lamps, obstacles, signs, plantings);
  check(batch, '裙楼');
  assert.equal(tips.length, 6);
  assert.equal(signs.map((s) => s.label).join(''), 'CONRAD');
  assert(signs.every(({ a, b }) => (b[0] - a[0]) * 0.6805 + (b[1] - a[1]) * 0.73275 > 0));
  assert(plantings.length > 80 && plantings.every(([x, , z]) => !geo.waterAt(x, z)));
  assert(obstacles.heightAt(-4172, 4633) < 48);
  assert(obstacles.heightAt(-4040, 4760) > 60);
  const views = tourStops.filter((stop) => stop.id.startsWith('shimao'));
  assert.equal(views.length, 4);
  for (const view of views)
    for (const aspect of [16 / 9, 1, 9 / 16, 390 / 844]) {
      const t = Math.min(1, Math.max(0, (0.98 - aspect) / 0.5));
      const camera = new three.PerspectiveCamera(view.fov + view.portraitFovBoost * t, aspect, 0.55, 82000);
      const eye = (key) => view.view[key] * (1 - t) + view.portraitView[key] * t;
      const x = eye('x'),
        y = eye('y'),
        z = eye('z');
      assert(y > Math.max(groundY(geo, x, z), obstacles.heightAt(x, z)) + 2);
      camera.position.set(x, y, z);
      camera.lookAt(view.x, view.focusHeight, view.z);
      camera.updateMatrixWorld();
      if (view.id === 'shimao')
        for (const tip of tips) {
          const point = new three.Vector3(...tip).project(camera);
          assert(Math.abs(point.x) < 0.99 && Math.abs(point.y) < 0.99 && point.z < 1);
        }
    }
  console.log('views', views.length, 'plantings', plantings.length, 'lights', lamps.positions.length / 3);
} finally {
  await world.close();
}
