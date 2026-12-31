import catalog from './launch-base.json' with {type:'json'};
import terrain from './terrain-base.json' with {type:'json'};
import streets from './street-base.json' with {type:'json'};
import bay from './bay-road.json' with {type:'json'};
import skyline from './skyline.json' with {type:'json'};

// Older browsers, changed source generations and partial deployments all keep
// the original sampling path. The packs are an optimisation, never a dependency.
async function packet(url, size) {
  const response = await fetch(url);
  if (!response.ok) throw Error('资源包不可用');
  let bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] === 31 && bytes[1] === 139) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  if (bytes.length !== size) throw Error('资源包尺寸不符');
  return bytes;
}

export async function readHeightFields() {
  if (catalog.terrain !== terrain.url || !globalThis.DecompressionStream) return null;
  const {url, lengths} = catalog.grids;
  const bytes = await packet(url, lengths.reduce((a,b) => a+b, 0));
  let offset = 0;
  return lengths.map(length => {
    const start = offset;
    offset += length;
    return bytes.buffer.slice(start, offset);
  });
}

export async function readResidentTrees() {
  if (!globalThis.DecompressionStream || catalog.terrain !== terrain.url ||
      catalog.roads !== streets.file || catalog.bay !== bay.file || catalog.skyline !== skyline.url) return null;
  const {url, counts} = catalog.groves;
  const size = counts.reduce((a,b) => a+b, 0) * 3;
  const planes = await packet(url, size * 8);
  const values = new Float32Array(size * 2), bytes = new Uint8Array(values.buffer);
  let at = 0;
  for (let lane = 0; lane < 12; lane++)
    for (let j = lane; j < bytes.length; j += 12) bytes[j] = planes[at++];
  let offset = 0;
  return counts.map(count => {
    const start = offset;
    offset += 3 * count;
    return {p: values.subarray(start, offset), v: values.subarray(size + start, size + offset)};
  });
}
