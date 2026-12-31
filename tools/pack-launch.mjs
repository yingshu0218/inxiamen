// Bake only resident trees. Courtyard packets and changing light stay live.
import assert from 'node:assert/strict';
import {readFileSync as read, writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {endianness} from 'node:os';
import {openWorld} from './streaming-headless-world.mjs';

assert.equal(endianness(), 'LE');
const json = path => JSON.parse(read(path));
const source = name => json('src/streaming/' + name + '.json');
const catalog = {
  terrain: source('terrain-base').url, roads: source('street-base').file,
  bay: source('bay-road').file, skyline: source('skyline').url,
};
function save(name, bytes) {
  const packet = gzipSync(bytes, {level: 9});
  const hash = createHash('sha256').update(packet).digest('hex').slice(0, 12);
  const url = '/geo/' + name + '-' + hash + '.gz';
  console.log(url, bytes.length, '->', packet.length);
  write('public' + url, packet);
  return url;
}
const grids = ['terrain.bin', 'landcover.bin', 'xiamen-relief.bin'].map(file => read('public/geo/' + file));
catalog.grids = {url: save('height-fields', Buffer.concat(grids)), lengths: grids.map(b => b.length)};

// The headless build uses the original inputs, even with an older cache present.
const world = await openWorld(process.cwd(), true, {packed: true});
try {
  const counts = [], positions = [], forms = [];
  world.scene.traverse(mesh => {
    if (mesh.name !== '山坡与庭院 · 树冠') return;
    const {treeCenter, form} = mesh.geometry.attributes;
    assert(treeCenter.count && treeCenter.count === form.count);
    counts.push(treeCenter.count);
    positions.push(Buffer.from(treeCenter.array.buffer, treeCenter.array.byteOffset, treeCenter.array.byteLength));
    forms.push(Buffer.from(form.array.buffer, form.array.byteOffset, form.array.byteLength));
  });
  assert(counts.length);
  const raw = Buffer.concat([...positions, ...forms]);
  // Channel-major byte planes preserve all float bits, including height and colour.
  const planes = Buffer.alloc(raw.length);
  let at = 0;
  for (let lane = 0; lane < 12; lane++)
    for (let j = lane; j < raw.length; j += 12) planes[at++] = raw[j];
  catalog.groves = {url: save('resident-trees', planes), counts};
  console.log(counts.length, 'cells,', counts.reduce((a,b) => a+b), 'trees');
  write('src/streaming/launch-base.json', JSON.stringify(catalog) + '\n');
} finally {
  await world.close();
}
