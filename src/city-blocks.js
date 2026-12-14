import { MeshBatch, ObstacleIndex } from './scenery-mesh.js';
import { drawCityVolume } from './city-volume-mesh.js';

export const cityBlockManifestUrl = '/geo/city-blocks/manifest.json';
const noCollision = {add(){}};

async function fetchAsset(url, signal, cache) {
  signal?.throwIfAborted();
  const response = await fetch(url, {signal, cache});
  if (signal?.aborted) {
    if (!response.bodyUsed) response.body?.cancel().catch(() => {});
    signal.throwIfAborted();
  }
  if (!response.ok) throw new Error('建筑分块读取失败 ' + url);
  return response;
}

export async function readCityBlockManifest(signal) {
  const response = await fetchAsset(cityBlockManifestUrl,signal,'no-store');
  signal?.throwIfAborted();
  const contents = await response.text();
  signal?.throwIfAborted();
  const data = JSON.parse(contents);
  if (data.version!==1 || !Array.isArray(data.tiles)) throw new Error('建筑分块目录版本不匹配');
  return data;
}

export function cityTilesWithin(manifest,x,z,radius) {
  return manifest.tiles.filter(({bounds:[west,north,east,south]})=>{
    const dx=Math.max(west-x,0,x-east), dz=Math.max(north-z,0,z-south);
    return dx*dx+dz*dz<=radius*radius;
  });
}

export async function readCityPacket(url,signal) {
  const response=await fetchAsset(url,signal);
  signal?.throwIfAborted();
  const contents=new Uint8Array(await response.arrayBuffer());
  signal?.throwIfAborted();
  let decoded;
  if (contents[0]===0x1f && contents[1]===0x8b) {
    const body=new Blob([contents]).stream().pipeThrough(new DecompressionStream('gzip'),{signal});
    decoded=await new Response(body).text();
  } else decoded=new TextDecoder().decode(contents);
  signal?.throwIfAborted();
  return JSON.parse(decoded);
}

async function readPacked(item,id,level,signal) {
  const value=await readCityPacket(item.url,signal);
  if (value.version!==1 || value.id!==id || value.level!==level) throw new Error('建筑分块内容与目录不符');
  return value.records;
}

export function readCityBlock(tile,level,signal) {
  const item=tile[level];
  if (!item) throw new Error('建筑分块缺少层级 ' + level);
  return readPacked(item,tile.id,level,signal);
}

// A lightweight upper bound for vegetation and the first frame. A resident
// collision tile takes precedence, including its mapped holes and alleys.
export async function readCityOccupancy(manifest,signal) {
  const step=manifest.occupancy.stepM;
  const records=await readPacked(manifest.occupancy,'roof-grid','occupancy',signal);
  signal?.throwIfAborted();
  const rows=new Map(records);
  return (x,z)=>{
    const runs=rows.get(Math.floor(z/step));
    if (!runs) return 0;
    const col=Math.floor(x/step);
    let left=0,right=runs.length;
    while(left<right){
      const mid=(left+right)>>1, [start,end,height]=runs[mid];
      if (col<start) right=mid;
      else if(col>=end) left=mid+1;
      else return height;
    }
    return 0;
  };
}

export async function createCityBlockMesh(parent,geo,material,records,level,signal) {
  signal?.throwIfAborted();
  const batch=new MeshBatch();
  let deadline=performance.now()+7;
  for(const volume of records){
    drawCityVolume(batch,volume,geo,noCollision,level);
    if(performance.now()>deadline){
      await new Promise(resolve=>setTimeout(resolve,0));
      signal?.throwIfAborted();
      deadline=performance.now()+7;
    }
  }
  signal?.throwIfAborted();
  const mesh=batch.finish(parent,material,'厦门普通街区 · '+level);
  if (mesh) {
    mesh.castShadow=level!=='far';
    mesh.receiveShadow=level!=='far';
  }
  return mesh;
}

export function addCityBlockCollisions(index,records) {
  for (const {rings:[outer,...holes],height} of records) index.add(outer,height,holes);
}

export function createCityBlockCollisionIndex(records) {
  const index=new ObstacleIndex();
  addCityBlockCollisions(index,records);
  return index;
}

export function disposeCityBlockMesh(mesh) {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
}
