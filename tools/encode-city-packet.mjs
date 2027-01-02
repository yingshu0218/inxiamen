import {strict as assert} from 'node:assert';
import {decodePlanes} from '../src/streaming/byte-planes.js';

// Put neighbouring vertices' corresponding bytes together before gzip.
// No quantisation: coordinates, normals and collision heights must survive
// an exact round trip, including the Float64 street clearance boundaries.
export function encodeCityPacket(bytes) {
  const start = 4 + bytes.readUInt32LE(0);
  const meta = JSON.parse(bytes.subarray(4, start));
  assert.equal(meta.version, 1);
  assert.equal(meta.size, bytes.length - start);
  const ranges = [];
  function add([offset, count], width, components = 1) {
    if (count * width >= 256) ranges.push([start + offset, count * width, width * components]);
  }
  if (meta.meshes) {
    const sizes = {Float64Array:8, Float32Array:4, Uint32Array:4, Int16Array:2, Uint16Array:2, Uint8Array:1};
    function field([type, offset, count], components) {
      assert.ok(Object.hasOwn(sizes, type));
      add([offset, count], sizes[type], components);
    }
    // Adjacent road quads reuse exact corners and normals. Leave them
    // interleaved so deflate can copy whole repeated vertices.
    for (const mesh of meta.meshes) {
      if (mesh.attributes.uv) field(...mesh.attributes.uv);
      field(mesh.index);
    }
  } else if (meta.mask && meta.tiles) {
    // The fallback alleys store unique vertices per tile, unlike the
    // repeated quads of the main road network.
    for (const tile of meta.tiles) {
      add(tile.xyz, 4, 3);
      add(tile.uv, 4, 2);
      add(tile.index, 2);
    }
  } else {
    add(meta.cells, 4);
    add(meta.shapes, 4);
    for (const region of meta.regions) {
      add(region.positions, 4, 3);
      add(region.colors, 1, 3);
      add(region.indices, region.short ? 2 : 4);
    }
    for (const tile of meta.tiles) add(tile[4], 4, 2);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  if (!ranges.length) return bytes;
  const header = Buffer.alloc(8 + ranges.length * 12);
  header.write('XMP1');
  header.writeUInt32LE(ranges.length, 4);
  const out = Buffer.from(bytes);
  let pos = 8;
  for (const range of ranges) {
    const [at, size, stride] = range;
    for (const value of range) pos = header.writeUInt32LE(value, pos);
    let write = at;
    for (let lane = 0; lane < stride; lane++) {
      let last = 0;
      for (let k = at + lane; k < at + size; k += stride) {
        out[write++] = bytes[k] - last;
        last = bytes[k];
      }
    }
  }
  const result = Buffer.concat([header, out]);
  assert(bytes.equals(decodePlanes(result)), 'City packet round trip changed geometry');
  return result;
}
