// Capture the actual streamed display streets, separate from the fixed road base.
// Usage: node tools/export-island-alleys.mjs /tmp/alleys.bin [checkout]
// Optional third argument writes the fallback paving packet, to a new file.
import {floorWriter} from './pack-island-street-floors.mjs';
import {openWorld} from './streaming-headless-world.mjs';
import {closeSync, openSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {endianness} from 'node:os';
import assert from 'node:assert/strict';

const output = resolve(process.argv[2]);
const root = resolve(process.argv[3] ?? '.');
assert.equal(endianness(), 'LE');
const world = await openWorld(root, false, {packed:true});
const {three, geo, runway, load} = world;
const totals = {near:0, mid:0};
let fd;
try {
  const {airportFrame} = await load('src/airport-layout.js');
  const writer=process.argv[4] ? floorWriter() : null;
  const {LampBatch, ObstacleIndex, litSurface} = await load('src/scenery-mesh.js');
  const {buildLandmarks} = await load('src/scenery-landmarks.js');
  const {createStreetProvider, readStreetManifest} = await load('src/streaming/streets.js');
  const material = new three.MeshBasicMaterial();
  const roads = buildLandmarks(new three.Group(), geo, material, new LampBatch(), new ObstacleIndex(), [], material, []);
  const packed = await readStreetManifest(false);
  // When regenerating the fallback, its previous clearance id can already
  // be stale. Capture the actual near/mid meshes without installing that
  // fallback. Normal read-only audits still validate the installed packet.
  if (writer) packed.paving=undefined;
  const {provider} = await createStreetProvider({
    group:new three.Group(), geo, frame:airportFrame(runway), material, lamps:new LampBatch(), roads,
    darkness:0, climate:{}
  }, packed);
  const context = {signal:new AbortController().signal, checkpoint:async () => {}};
  fd = openSync(output, 'wx');
  for (const tile of provider.tiles) {
    const layers={near:[],mid:[]};
    for (const level of ['near', 'mid']) {
      if (!tile[level]) continue;
      const asset = await provider.load(tile, level, context);
      try {
        for (const mesh of asset.group.children) {
          if (!mesh.isMesh || mesh.name.includes('防撞墙') || mesh.material !== material) continue;
          writer?.capture(mesh.geometry,litSurface.sideLane,layers[level]);
          const {attributes, index} = mesh.geometry;
          const p = attributes.position;
          assert.equal(index.count % 3, 0);
          // Each block is float32: level, triangle count, then XYZ for each vertex.
          const block = new Float32Array(2 + index.count * 3);
          block[0] = Number(level === 'mid');
          block[1] = index.count / 3;
          let offset = 2;
          for (const i of index.array) {
            block[offset++] = p.getX(i);
            block[offset++] = p.getY(i);
            block[offset++] = p.getZ(i);
          }
          writeFileSync(fd, block);
          totals[level] += block[1];
        }
      } finally {
        asset.dispose();
      }
    }
    writer?.add(tile.id,layers);
  }
  writer?.finish(process.argv[4],packed.manifest);
  assert.ok(totals.near && totals.mid);
  console.log('Streamed street triangles', totals);
} finally {
  if (fd !== undefined) closeSync(fd);
  await world.close();
}
