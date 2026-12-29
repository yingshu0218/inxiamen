import {packetFinish} from '../src/residential/court-finish.js';
import {openWorld} from './streaming-headless-world.mjs';
import {storeCourt,prepareCourtCatalog} from './court-output.mjs';
import {existsSync,statSync,mkdirSync,readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import sources from '../src/residential/grounds-index.json' with {type:'json'};
import streets from '../src/streaming/street-base.json' with {type:'json'};
import terrain from '../src/streaming/terrain-base.json' with {type:'json'};

const root='public/geo/court-mesh/',audit=process.argv.includes('--check');
const catalog={roads:streets.file,terrain:terrain.url,files:{}};
const manifest='src/streaming/court-base.json';
const existing=existsSync(manifest)?JSON.parse(read(manifest)).files:{};
const saveCatalog=audit?null:prepareCourtCatalog(manifest);
const output={created:0,reused:0};
if(!audit)mkdirSync(root,{recursive:true});
const world=await openWorld(process.cwd(),false,{packed:true});
const {scene,geo,runway,three,load}=world;
try{
  const {createScenery}=await load('src/scenery.js');
  const {addResidentialGround}=await load('src/residential/grounds.js');
  const {readCourt,unpackCourt}=await load('src/streaming/court-base.js');
  const signal=new AbortController().signal;
  const stats={tiles:0,triangles:0,trees:0,sourceBytes:0,bytes:0,gzip:0,vertices:0,rawMs:0,decodeMs:0,meshMs:0,rawYields:0};
  const rows=[];
  const checkpoint=async()=>{stats.rawYields++;};
  function compare(a,b){
    assert.equal(a.children.length,b.children.length);
    for(const [i,m] of a.children.entries()){
      const {geometry:g}=m,other=b.children[i],t=other.geometry;
      assert.equal(other.name,m.name);assert.equal(other.material,m.material);
      assert.equal(other.receiveShadow,m.receiveShadow);assert.equal(other.castShadow,m.castShadow);
      assert.equal(t.instanceCount,g.instanceCount);assert.deepEqual(t.boundingSphere,g.boundingSphere);
      assert.deepEqual(t.boundingBox,g.boundingBox);
      assert.deepEqual(t.index.array,g.index.array);
      assert.deepEqual(Object.keys(t.attributes),Object.keys(g.attributes));
      for(const [name,attr] of Object.entries(g.attributes)){
        const o=t.attributes[name];
        assert.equal(o.itemSize,attr.itemSize);assert.equal(o.normalized,attr.normalized);
        assert.equal(o.isInstancedBufferAttribute,attr.isInstancedBufferAttribute);
        assert.deepEqual(o.array,attr.array);
      }
    }
  }
  async function bakeCourts(context,tiles){
    for(const tile of tiles){
      const source=sources[tile.id];
      if(!source)continue;
      const orig=new three.Group(),copy=new three.Group();
      const t0=performance.now();
      await addResidentialGround(tile,orig,context,signal,checkpoint);
      const rawMs=performance.now()-t0;
      const [surface,grove]=orig.children;
      const g=surface.geometry,attrs=g.attributes;
      const count=attrs.position.count,indices=g.index.count,trees=grove?.geometry.instanceCount??0;
      const blocks=[];
      let bytes=0;
      function put(a,stride=0){
        const src=Buffer.from(a.buffer,a.byteOffset,a.byteLength);
        if(stride){
          const out=Buffer.alloc(src.length);
          let at=0;
          for(let i=0;i<stride;i++){
            let last=0;
            for(let j=i;j<src.length;j+=stride){
              out[at++]=src[j]-last;last=src[j];
            }
          }
          blocks.push(out);
        }else blocks.push(src);
        const pad=(-a.byteLength)&3;
        if(pad)blocks.push(Buffer.alloc(pad));
        bytes+=a.byteLength+pad;
      }
      put(attrs.position.array,12);put(attrs.color.array);
      const kind=new Uint8Array(count);
      for(let i=0;i<count;i++)kind[i]=packetFinish(attrs.surfaceData.getX(i));
      put(kind);put(g.index.array,g.index.array.BYTES_PER_ELEMENT);
      if(grove){put(grove.geometry.attributes.treeCenter.array);put(grove.geometry.attributes.form.array);}
      const sphere=[...g.boundingSphere.center.toArray(),g.boundingSphere.radius];
      const json=Buffer.from(JSON.stringify({version:2,source,name:surface.name,grove:grove?.name,count,indices,trees,sphere,bytes}));
      const prefix=Buffer.alloc((json.length+7)&~3,32);
      prefix.writeUInt32LE(prefix.length-4);json.copy(prefix,4);
      // A packet produced by another zlib version can have a different
      // compressed digest. Reuse it only for a byte-identical decoded mesh.
      const raw=Buffer.concat([prefix,...blocks]);
      const previous=existing[source];
      const saved=previous && existsSync(root+previous) ? read(root+previous) : null;
      const packed=saved && gunzipSync(saved).equals(raw) ? saved : gzipSync(raw,{level:5});
      const file=tile.id+'-'+createHash('sha256').update(packed).digest('hex').slice(0,12)+'.gz';
      const plain=gunzipSync(packed);
      const buffer=plain.buffer.slice(plain.byteOffset,plain.byteOffset+plain.length);
      const t1=performance.now();
      await unpackCourt(buffer,source,context,copy);
      const decodeMs=performance.now()-t1;
      compare(orig,copy);
      if(audit){
        assert.deepEqual(read(root+file),packed);
        const live=new three.Group();
        const t2=performance.now();
        assert(await readCourt(tile,live,context,signal,async()=>{}));
        stats.meshMs+=performance.now()-t2;
        compare(orig,live);
        live.children.forEach(m=>m.geometry.dispose());
      }else output[storeCourt(root+file,packed)]++;
      stats.rawMs+=rawMs;stats.decodeMs+=decodeMs;
      stats.tiles++;stats.triangles+=indices/3;stats.vertices+=count;stats.trees+=trees;
      const sourceBytes=statSync('public/geo/residential-grounds/'+source).size;
      stats.sourceBytes+=sourceBytes;stats.gzip+=packed.length;stats.bytes+=plain.length;
      rows.push({id:tile.id,sourceBytes,gzip:packed.length,trees,triangles:indices/3,rawMs,decodeMs});
      catalog.files[source]=file;
      for(const group of [orig,copy])group.children.forEach(m=>m.geometry.dispose());
    }
    assert.equal(stats.tiles,Object.keys(sources).length);
    if(audit){
      const tile=tiles.find(t=>sources[t.id]),group=new three.Group(),controller=new AbortController();
      await assert.rejects(readCourt(tile,group,context,controller.signal,async()=>controller.abort()),{name:'AbortError'});
      assert.equal(group.children.length,0);
      stats.aborted=true;
      const {addResidentialFrontage}=await load('src/residential-frontage.js');
      const raw=new three.Group(),fetch=globalThis.fetch,warning=console.warn;
      await addResidentialGround(tile,raw,context,signal,async()=>{});
      const recovered=[];
      try{
        const wrong=tiles.find(t=>sources[t.id] && tile.id!==t.id);
        for(const issue of ['404','truncated','otherTile']){
          const out=new three.Group();
          let attempts=0,warnings=0;
          console.warn=(...args)=>{
            if(args[0]==='从原始住宅地面恢复')warnings++;
            else warning(...args);
          };
          globalThis.fetch=async url=>{
            if(!url.startsWith('/geo/court-mesh/'))return fetch(url);
            attempts++;
            if(issue==='404')return new Response(null,{status:404});
            if(issue==='truncated')return new Response(gzipSync(new Uint8Array(2)));
            return fetch('/geo/court-mesh/'+catalog.files[sources[wrong.id]]);
          };
          await addResidentialFrontage(tile,'near',out,context,{signal,checkpoint:async()=>{}});
          assert.equal(attempts,1);assert.equal(warnings,1);
          compare(raw,{children:out.children.filter(m=>m.name.startsWith('住宅院落'))});
          recovered.push(issue);
          out.children.forEach(m=>m.geometry.dispose());
        }
      }finally{globalThis.fetch=fetch;console.warn=warning;}
      stats.recovered=recovered;
    }
  }
  await createScenery({scene,geo,runway,bakeCourts});
  if(audit)assert.deepEqual(JSON.parse(read(manifest)),catalog);
  else stats.output={...output,catalog:saveCatalog(catalog)};
  console.log(JSON.stringify({...stats,rows},null,2));
}finally{await world.close();}
