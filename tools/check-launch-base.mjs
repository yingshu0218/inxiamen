import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readHeightFields, readResidentTrees } from '../src/streaming/launch-base.js';
import catalog from '../src/streaming/launch-base.json' with {type:'json'};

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
