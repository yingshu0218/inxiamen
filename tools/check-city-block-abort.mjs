import assert from 'node:assert/strict';
import {gzipSync,gunzipSync} from 'node:zlib';
import {Group,MeshBasicMaterial} from 'three';
import {createServer} from 'vite';

const origin=process.argv[2]??'http://127.0.0.1:5302';
const vite=await createServer({configFile:false,logLevel:'error',server:{
  ws:false,hmr:false,watch:null,middlewareMode:true,
},optimizeDeps:{noDiscovery:true}});
const realFetch=globalThis.fetch;
const realParse=JSON.parse;
try {
  globalThis.fetch=(url,opts)=>realFetch(new URL(url,origin),opts);
  const {readCityBase,createCityProvider}=await vite.ssrLoadModule('/src/streaming/city-provider.js');
  const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  const base=await readCityBase();
  const tile=base.manifest.tiles.find(t=>t.id==='-7_3');
  assert.equal(tile.near.records,329);
  const asset=await realFetch(new URL(tile.near.url,origin));
  assert(asset.ok);
  // Undici transparently decodes Content-Encoding, while a static server
  // can send the identical file as opaque bytes. Exercise both body forms.
  const received=Buffer.from(await asset.arrayBuffer());
  const packed=received[0]===31 && received[1]===139 ? received : gzipSync(received);
  const json=gunzipSync(packed).toString('utf8');
  const provider=await createCityProvider({
    bakeVolumes:true,group:new Group(),obstacles:{add(){}},geo:loadMainlandRoadGeography(),material:new MeshBasicMaterial()
  },base);
  const results={};
  const {readCourt}=await vite.ssrLoadModule('/src/streaming/court-base.js');
  const {default:grounds}=await vite.ssrLoadModule('/src/residential/grounds-index.json');
  const {default:courts}=await vite.ssrLoadModule('/src/streaming/court-base.json');
  const court=base.manifest.tiles.find(t=>courts.files[grounds[t.id]]);
  assert(court);
  const controller=new AbortController(), group=new Group();
  let courtReads=0;
  globalThis.fetch=async (url,opts)=>{
    assert.equal(url,'/geo/court-mesh/'+courts.files[grounds[court.id]]);
    assert.equal(opts.signal,controller.signal);
    controller.abort();
    return {ok:true,get body(){courtReads++;throw Error('late court body read');}};
  };
  await assert.rejects(readCourt(court,group,{},controller.signal,async()=>assert.fail('cancelled court build')),
    {name:'AbortError'});
  assert.equal(courtReads,0);
  assert.equal(group.children.length,0);
  results['court-late']={id:court.id,reads:courtReads};
  const {readVolume}=await vite.ssrLoadModule('/src/streaming/volume-packet.js');
  const {default:catalog}=await vite.ssrLoadModule('/src/streaming/volume-index.json');
  const meshUrl='/geo/city-blocks/mesh/'+catalog.files[tile.near.url];
  const mesh=await realFetch(new URL(meshUrl,origin));
  assert(mesh.ok);
  const bytes=Buffer.from(await mesh.arrayBuffer());
  const plain=bytes[0]===31 && bytes[1]===139 ? gunzipSync(bytes) : bytes;
  for(const phase of ['mesh-late','mesh-encoded','mesh-raw']){
    const controller=new AbortController();
    const requests=[];
    let reads=0;
    globalThis.fetch=async (url,opts)=>{
      requests.push(url);
      assert.equal(opts.signal,controller.signal);
      const decoded=phase==='mesh-encoded';
      const response=new Response(decoded?plain:gzipSync(plain),
        {headers:decoded?{'Content-Encoding':'gzip'}:{}});
      if(phase==='mesh-late')controller.abort();
      return {ok:true,headers:response.headers,get body(){reads++;return response.body;}};
    };
    const promise=readVolume(tile,'near',new MeshBasicMaterial(),controller.signal);
    if(phase==='mesh-late'){
      await assert.rejects(promise,{name:'AbortError'});
      assert.equal(reads,0);
    }else{
      const meshes=await promise;
      assert(meshes?.length>0,'packed path must succeed without falling back to cells');
      for(const m of meshes)m.geometry.dispose();
      assert.equal(reads,1);
    }
    assert.deepEqual(requests,[meshUrl]);
    results[phase]={reads};
  }
  for(const phase of ['before-response','after-packed-body','after-plain-body','during-inflate','active','active-plain']){
    const controller=new AbortController();
    let reads=0,decodedRecords=0,checkpoints=0;
    const realDecompress=globalThis.DecompressionStream;
    globalThis.fetch=async (url,opts)=>{
      assert.equal(url,tile.near.url);
      assert.equal(opts.signal,controller.signal);
      // Simulate a response body returned from the cache/testing shim despite abort.
      if(phase==='before-response')controller.abort();
      return {ok:true,async arrayBuffer(){
        reads++;
        if(phase.startsWith('after-'))controller.abort();
        if(phase==='after-plain-body' || phase==='active-plain')return new TextEncoder().encode(json).buffer;
        return packed;
      }};
    };
    if(phase==='during-inflate')globalThis.DecompressionStream=class extends realDecompress {
      constructor(...args){
        super(...args);
        queueMicrotask(()=>controller.abort());
      }
    };
    JSON.parse=function(text,...args){
      const value=realParse.call(this,text,...args);
      if(value?.id===tile.id && value.level==='near')decodedRecords+=value.records.length;
      return value;
    };
    try {
      const promise=provider.load(tile,'near',{signal:controller.signal,checkpoint:async()=>{checkpoints++;}});
      if(phase==='active' || phase==='active-plain'){
        const block=await promise;
        assert(block.group.children.length>0);
        assert.equal(decodedRecords,329);
        assert(checkpoints>0);
        block.dispose();
      } else {
        await assert.rejects(promise,{name:'AbortError'});
        assert.equal(reads,phase==='before-response'?0:1,phase);
        assert.equal(decodedRecords,0,phase);
        assert.equal(checkpoints,0,phase);
      }
      results[phase]={reads,decodedRecords,meshBuildCheckpoints:checkpoints};
    } finally {
      globalThis.DecompressionStream=realDecompress;
      JSON.parse=realParse;
    }
  }
  console.log(JSON.stringify({origin,revision:base.manifest.revision,tile:tile.id,url:tile.near.url,results},null,2));
} finally {
  globalThis.fetch=realFetch;
  await vite.close();
}
