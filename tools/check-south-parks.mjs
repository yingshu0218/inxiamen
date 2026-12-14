import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openWorld } from './streaming-headless-world.mjs';

const world = await openWorld(fileURLToPath(new URL('../', import.meta.url)));
try {
  const [{ venueViews }, { parkViews }, { railEnds, railSeamBlend, xiagangRailSeam }, { lawnLinks }, { trailProfile }] = await Promise.all([
    'src/route.js', 'src/parks/views.js', 'src/parks/south/rail-layout.js',
    'src/parks/south/shangli-layout.js', 'src/parks/linhai/scenery.js',
  ].map(world.load));
  const shore = world.scene.getObjectByName('上李水库 · 库尾草坪与岸路');
  const rails = world.scene.getObjectByName('铁路文化公园 · 鸿山两口与万石旧线');
  const xiagang = world.scene.getObjectByName('厦港街道与铁路文化公园西口');
  assert(shore && rails && xiagang);

  const geometry = [shore, rails].map(({name, geometry}) => {
    const { position, normal } = geometry.attributes;
    assert(position.array.every(Number.isFinite), `${name} positions`);
    assert(normal.array.every(Number.isFinite), `${name} normals`);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const box = [...geometry.boundingBox.min.toArray(), ...geometry.boundingBox.max.toArray()];
    const { center, radius } = geometry.boundingSphere;
    assert([...box, ...center.toArray(), radius].every(Number.isFinite), `${name} bounds`);
    return { name, vertices: position.count, box, radius };
  });

  const { Vector3, Raycaster } = world.three;
  world.scene.updateMatrixWorld(true);
  world.geo.group.updateMatrixWorld(true);
  const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 160);
  const portals = railEnds.map(end => {
    let samples = 0;
    let minAboveTerrain = Infinity;
    for (let station = 1; station < end.path.length - 1; station += 1.9) {
      const p = end.path.sample(station);
      const edge = 2.57 * (1 + railSeamBlend(end, station) * (xiagangRailSeam.width / 5.6 - 1));
      for (const offset of [-edge, 0, edge]) {
        const x = p.x - p.uz * offset;
        const z = p.z + p.ux * offset;
        const ground = world.geo.roadTerrainAt(x, z);
        down.ray.origin.set(x, 105, z);
        const deck = down.intersectObject(rails).find(hit => hit.point.y < ground + 1.2);
        assert(deck?.point.y > ground, `${end.id} deck at ${station} m, offset ${offset} m`);
        minAboveTerrain = Math.min(minAboveTerrain, deck.point.y - ground);
        samples++;
      }
    }
    const apertureOffsets = [-1.1, 0, 1.1];
    for (const offset of apertureOffsets) {
      const direction = new Vector3(end.ux, 0, end.uz);
      const origin = new Vector3(end.x - 7 * end.ux - offset * end.uz,
        end.floor + 2.45, end.z - 7 * end.uz + offset * end.ux);
      const through = new Raycaster(origin, direction, 0, 14);
      assert.equal(through.intersectObject(world.geo.group, true).length, 0, `${end.id} terrain in mouth`);
      assert.equal(through.intersectObject(rails).length, 0, `${end.id} geometry in mouth`);
    }
    return { id: end.id, length: end.path.length, samples, minAboveTerrain, apertureOffsets };
  });

  const west = railEnds.find(end => end.id === 'west');
  let formerOverlapSamples = 0;
  let minRailExposure = Infinity;
  for (let station = 5; station < west.path.length; station += 5) {
    const p = west.path.sample(station);
    for (const offset of [-.72, 0, .72]) {
      down.ray.origin.set(p.x - p.uz * offset, 105, p.z + p.ux * offset);
      assert.equal(down.intersectObject(xiagang).length, 0, `Old paving at west ${station}, ${offset}`);
      const hits = down.intersectObject(rails);
      assert(hits.length > 0, `No replaced surface at west ${station}, ${offset}`);
      if (offset !== 0) {
        const exposure = hits[0].point.y - hits.at(-1).point.y;
        assert(exposure > .075, `Masked rail at west ${station}, ${offset}`);
        minRailExposure = Math.min(minRailExposure, exposure);
      }
      formerOverlapSamples++;
    }
  }
  const approach = xiagangRailSeam.approach;
  const join = approach.sample(approach.length);
  const seam = [-1.3, 0, 1.3].map(offset => {
    const beside = (distance, mesh) => {
      down.ray.origin.set(join.x + join.ux * distance - join.uz * offset,
        105, join.z + join.uz * distance + join.ux * offset);
      return down.intersectObject(mesh)[0]?.point.y;
    };
    const step = Math.abs(beside(-.05, xiagang) - beside(.05, rails));
    assert(step < .03, `West surface seam at offset ${offset}: ${step} m`);
    return { offset, step };
  });

  const parkRows = trailProfile(world.geo).filter(path => path.kind === 'park').flatMap(path => path.rows);
  const links = lawnLinks.map(({ from, points }) => {
    const row = parkRows.find(row => Math.hypot(row.x - from[0], row.z - from[1]) < .03);
    assert(row, `Missing existing park path at ${from}`);
    down.ray.origin.set(row.x + (points[1][0] - row.x) * .01, 120, row.z + (points[1][1] - row.z) * .01);
    const seamGap = Math.abs(down.intersectObject(shore)[0]?.point.y - row.y);
    assert(seamGap < .03, `Park path seam ${from}`);
    return { from, seamGap };
  });

  const views = ['linhai-reservoir', 'linhai-dam', 'shangli-tail-lawn', 'railway-hongshan-west',
    'railway-wanshi-east', 'island-park-location-railway-culture'];
  for (const id of views) {
    assert(parkViews.some(view => view.id === id), `Missing park map entry ${id}`);
    assert(venueViews.some(view => view.id === id), `Missing venue view ${id}`);
  }
  const westPaving = { formerOverlapSamples, minRailExposure, seam };
  console.log(JSON.stringify({ geometry, portals, westPaving, links, views }, null, 2));
} finally {
  await world.close();
}
