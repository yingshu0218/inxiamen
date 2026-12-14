import {openWorld} from './streaming-headless-world.mjs';
import {writeFileSync as write,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {unpackVolume} from '../src/streaming/volume-packet.js';
import terrain from '../src/streaming/terrain-base.json' with {type:'json'};

const root='public/geo/city-blocks/mesh/';
mkdirSync(root,{recursive:true});
const world=await openWorld(process.cwd(),false,{packed:true});
try{
  const {geo,load,three}=world;
  const {readCityBase,createCityProvider}=await load('src/streaming/city-provider.js');
  const base=await readCityBase();
  const material=new three.MeshBasicMaterial();
  const provider=await createCityProvider({geo,bakeVolumes:true,material,obstacles:{},group:new three.Group()},base);
  const catalog={terrain:terrain.url,files:{}};
  const signal=new AbortController().signal;
  const stats={revision:base.manifest.revision,terrain:terrain.url,files:0,triangles:0,parts:0,bytes:0,gzip:0,peakBytes:0,covered:{near:0,mid:0}};
  for(const tile of provider.tiles){
    for(const level of ['near','mid']){
      if(tile[level].records<20)continue;
      const source=tile[level].url;
      const {group,dispose}=await provider.load(tile,level,{signal,checkpoint:async()=>{}});
      let size=0;
      const blocks=[];
      function append({array:a,itemSize,normalized}){
        const offset=size;
        blocks.push(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
        const pad=(-a.byteLength)&3;
        if(pad)blocks.push(Buffer.alloc(pad));
        size+=a.byteLength+pad;
        return [a.constructor.name,offset,a.length,itemSize,normalized];
      }
      const parts=group.children.map(({geometry:g,name})=>{
        stats.triangles+=g.index.count/3;
        return {name,sphere:[...g.boundingSphere.center.toArray(),g.boundingSphere.radius],
          index:append(g.index),attributes:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,append(a)]))};
      });
      const json=Buffer.from(JSON.stringify({version:1,source,parts,bytes:size}));
      const prefix=Buffer.alloc((json.length+7)&~3,32);
      prefix.writeUInt32LE(prefix.length-4);json.copy(prefix,4);
      const packed=gzipSync(Buffer.concat([prefix,...blocks]),{level:3});
      const plain=gunzipSync(packed);
      const meshes=unpackVolume(plain.buffer.slice(plain.byteOffset,plain.byteOffset+plain.length),source,material);
      assert.equal(meshes.length,parts.length);
      for(const [i,m] of meshes.entries()){
        const {geometry:g}=group.children[i];
        assert.deepEqual(m.geometry.boundingSphere,g.boundingSphere);
        assert.deepEqual(m.geometry.index.array,g.index.array);
        for(const [key,a] of Object.entries(g.attributes)){
          const b=m.geometry.attributes[key];
          assert.deepEqual(b.array,a.array);
          assert.equal(b.itemSize,a.itemSize);
          assert.equal(b.normalized,a.normalized);
        }
      }
      const file=tile.id+'-'+level+'-'+createHash('sha256').update(packed).digest('hex').slice(0,12)+'.gz';
      write(root+file,packed);catalog.files[source]=file;
      stats.files++;stats.covered[level]+=tile[level].records;
      stats.gzip+=packed.length;stats.bytes+=plain.length;stats.peakBytes=Math.max(stats.peakBytes,plain.length);
      stats.parts+=parts.length;
      dispose();
    }
  }
  write('src/streaming/volume-index.json',JSON.stringify(catalog,null,2)+'\n');
  console.log(JSON.stringify(stats,null,2));
}finally{await world.close();}
