// Exercise the shipping meshes as well as the raw-cell fallback. A roof is
// identified by its own house, never by a nearby tile or a similar finish.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
import { Group } from 'three';
import catalog from '../src/residential/roof-relief.json' with {type:'json'};
import meshIndex from '../src/streaming/volume-index.json' with {type:'json'};

const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
const load=path=>vite.ssrLoadModule('/src/'+path+'.js');
const file=url=>readFileSync('public'+url);
const json=url=>JSON.parse(file(url));
const oldFetch=globalThis.fetch;
try {
  const {decodeRoofRelief,readRoofRelief}=await load('residential/roof-relief');
  const {appearanceSeed,drawCityVolume}=await load('city-volume-mesh');
  const {MeshBatch,litSurface}=await load('scenery-mesh');
  const {unpackVolume}=await load('streaming/volume-packet');
  const {createCityProvider,readCityBase}=await load('streaming/city-provider');
  const blob=file(catalog.url), bytes=gunzipSync(blob);
  assert(catalog.url.includes(createHash('sha256').update(blob).digest('hex').slice(0,12)));
  const {tiles}=JSON.parse(bytes.subarray(4,4+bytes.readUInt32LE()));
  const relief=decodeRoofRelief(bytes);
  const geo={islands:json('/geo/islands.json'),heightAt:()=>5};
  const manifest=json('/geo/city-stream/manifest.json');
  assert(relief.supports(manifest,4096));
  assert(!relief.supports(manifest,2048));
  assert(!relief.supports({...manifest,revision:'other'}));
  assert(!relief.supports({...manifest,tiles:[{id:'missing'}]}));
  assert.throws(()=>decodeRoofRelief(bytes.subarray(0,-1)),/住宅屋面/);
  let requests=0;
  globalThis.fetch=async url=>{requests++;return new Response(file(url));};
  assert.equal(await readRoofRelief(2048),null);
  assert.equal(requests,0);
  const base=await readCityBase();
  const scene=async roofRelief=>{
    const group=new Group(),obstacles={};
    const provider=await createCityProvider({geo,group,obstacles,roofRelief},base);
    return {group,obstacles,stats:provider.baseStats()};
  };
  const before=await scene(null), after=await scene(relief);
  assert.deepEqual(after.stats,before.stats);
  for(const [i,mesh] of after.group.children.entries()){
    const g=before.group.children[i].geometry;
    assert.deepEqual(mesh.geometry.index.array,g.index.array);
    assert.deepEqual(mesh.geometry.attributes.position.array,g.attributes.position.array);
  }
  // The additional UVs are only for the initial view of a streaming tile.
  // Body order and corner counts agree with the immutable skyline ranges.
  const headerLength=new DataView(base.bytes.buffer).getUint32(0,true);
  const sky=JSON.parse(new TextDecoder().decode(base.bytes.subarray(4,4+headerLength)));
  const regions=new Map(sky.regions.map(({id},i)=>[id,after.group.children[i].geometry]));
  const counts={homes:0,near:0,mid:0,far:0,packed:0,midAliases:0,probes:0};
  for(const [i,[region,start,end]] of sky.tiles.entries()){
    const g=regions.get(region), uv=g.attributes.homeUV;
    let k=g.index.array[start];
    for(const row of tiles[manifest.tiles[i].id]){
      const target=Array.isArray(row),corners=target ? row[0] : row;
      if(target)counts.far++;
      for(let n=0;n<corners;n++,k+=3){
        assert.equal(uv.getX(k),0);
        assert.equal(uv.getX(k+1),0);
        assert.equal(uv.getY(k)>0,target);
        assert.equal(uv.getY(k+1)>uv.getY(k),target);
        assert.equal(uv.getX(k+2)>0 && uv.getY(k+2)>0,target);
      }
    }
    assert.equal(k,end===g.index.count ? uv.count : g.index.array[end]);
  }
  for(const tile of manifest.tiles){
    const rows=tiles[tile.id];
    if(!rows.some(Array.isArray))continue;
    for(const tier of ['near','mid']){
      const source=tile[tier].url;
      const records=JSON.parse(gunzipSync(file(source))).records;
      const wanted=new Set();
      for(const [i,b] of records.entries()){
        if(!Array.isArray(rows[i]))continue;
        const key=Math.fround(appearanceSeed(b.x,b.z));
        assert(!wanted.has(key));
        wanted.add(key);
        if(tier==='near'){
          counts.homes++;
          if(rows[i].length===9)counts.midAliases++;
          assert.equal(before.obstacles.baseHeightAt(b.x,b.z),after.obstacles.baseHeightAt(b.x,b.z));
          counts.probes++;
        }
      }
      function check(meshes){
        const shade=relief.forTile(tile.id,tier),walls=new Set(),roofs=new Set();
        for(const {geometry:g} of meshes){
          const {position,uv,normal,color,surfaceData}=g.attributes;
          const p=position.array.slice(),index=g.index.array.slice(),c=color.array.slice();
          const d=surfaceData.array.slice(),q=uv.array.slice();
          shade(g);
          assert.deepEqual(position.array,p);
          assert.deepEqual(g.index.array,index);
          for(let i=0;i<position.count;i++){
            const seed=d[i*2+1],target=wanted.has(seed);
            const flat=surfaceData.getX(i)===litSurface.residentialRoof;
            if(flat){
              assert(target);
              assert.equal(Math.abs(normal.getY(i)),1);
              assert(uv.getX(i)>0 && uv.getX(i)<1 && uv.getY(i)>0 && uv.getY(i)<1);
              roofs.add(seed);
            }else{
              assert.equal(d[i*2],surfaceData.getX(i));
              assert.equal(q[i*2],uv.getX(i));
              assert.equal(q[i*2+1],uv.getY(i));
              if(target && d[i*2]===5)roofs.add(seed);
            }
            if(c[3*i]!==color.array[3*i] || c[3*i+1]!==color.array[3*i+1] || c[3*i+2]!==color.array[3*i+2]){
              assert(target);
              if(normal.getY(i)===0)walls.add(seed);
            }
          }
          g.dispose();
        }
        assert.deepEqual(roofs,wanted,tile.id+' '+tier+' roofs');
        assert.deepEqual(walls,wanted,tile.id+' '+tier+' walls');
      }
      const packed=meshIndex.files[source];
      if(packed){
        const raw=gunzipSync(file('/geo/city-blocks/mesh/'+packed));
        check(unpackVolume(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),source,null));
        counts.packed+=wanted.size;
      }
      const group=new Group();
      let batch=new MeshBatch();
      for(const b of records){
        drawCityVolume(batch,b,geo,{add(){}},tier);
        if(batch.indices.length>=12000){batch.finish(group,null,'');batch=new MeshBatch();}
      }
      batch.finish(group,null,'');
      check(group.children);
      counts[tier]+=wanted.size;
    }
  }
  assert(counts.homes && counts.packed && counts.near===counts.homes && counts.mid===counts.homes && counts.far===counts.homes);
  relief.texture.dispose();
  console.log(JSON.stringify({...counts,download:blob.length,texture:relief.texture.image.data.byteLength}));
} finally {
  globalThis.fetch=oldFetch;
  await vite.close();
}
