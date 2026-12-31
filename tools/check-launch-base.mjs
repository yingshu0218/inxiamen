import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readHeightFields, readResidentTrees } from '../src/streaming/launch-base.js';
import catalog from '../src/streaming/launch-base.json' with {type:'json'};
import { decodePlanes } from '../src/streaming/byte-planes.js';
import { encodeCityPacket } from './encode-city-packet.mjs';
import streets from '../src/streaming/street-base.json' with {type:'json'};
import skyline from '../src/streaming/skyline.json' with {type:'json'};

// Validate both published transport layouts, including a buffer view with
// a non-zero offset and callers still supplying a plain v1 packet.
for (const url of [skyline.url, '/geo/street-stream/' + streets.file]) {
  const compressed = readFileSync('public' + url);
  const hash = createHash('sha256').update(compressed).digest('hex').slice(0,12);
  assert.ok(url.endsWith('-' + hash + '.gz'));
  const packed = gunzipSync(compressed);
  const raw = Buffer.from(decodePlanes(packed));
  assert.equal(decodePlanes(raw), raw);
  assert.equal(JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE())).version, 1);
  const encoded = encodeCityPacket(raw);
  assert.ok(packed.equals(encoded));
  const padded = Buffer.concat([Buffer.alloc(3), packed]).subarray(3);
  assert.ok(raw.equals(decodePlanes(padded)));
}
// Two 8-byte regions with distinct strides, separated by padding.
const sample = Buffer.alloc(52);
sample.write('XMP1');
[2, 0, 8, 2, 12, 8, 4].forEach((v, i) => sample.writeUInt32LE(v, 4 + i * 4));
assert.equal(decodePlanes(sample).byteLength, 20);
for (const [at, value] of [[4, 0], [4, 0xffffffff], [12, 0xffffffff], [16, 0], [16, 33], [20, 0], [24, 7]]) {
  const invalid = Buffer.from(sample);
  invalid.writeUInt32LE(value, at);
  assert.throws(() => decodePlanes(invalid));
}

const files = new Map();
for (const {url} of [catalog.grids, catalog.groves]) {
  const packed = readFileSync('public' + url);
  const hash = createHash('sha256').update(packed).digest('hex').slice(0, 12);
  assert.ok(url.endsWith('-' + hash + '.gz'));
  files.set(url, packed);
}
const fetch = globalThis.fetch;
try {
  for (const encoded of [true, false]) {
    globalThis.fetch = async url => new Response(encoded ? gunzipSync(files.get(url)) : files.get(url));
    const grids = await readHeightFields();
    const cells = await readResidentTrees();
    assert.ok(grids && cells, 'Refresh cached geometry using node tools/pack-launch.mjs');
    for (const [i, name] of ['terrain', 'landcover', 'xiamen-relief'].entries()) {
      assert.deepEqual(Buffer.from(grids[i]), readFileSync('public/geo/' + name + '.bin'));
    }
    assert.deepEqual(cells.map(({p}) => p.length / 3), catalog.groves.counts);
    for (const {p,v} of cells) {
      assert.equal(p.length, v.length);
      assert.ok(p.length && p.every(Number.isFinite) && v.every(Number.isFinite));
    }
  }
  for (const status of [503, 200]) {
    globalThis.fetch = async () => new Response('unavailable', {status});
    await assert.rejects(readHeightFields());
    await assert.rejects(readResidentTrees());
  }
} finally {
  globalThis.fetch = fetch;
}
console.log('Verified launch packets, decoded HTTP responses and failure handling');
