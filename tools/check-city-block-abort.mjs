import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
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
  const packed=await asset.arrayBuffer();
  const json=gunzipSync(packed).toString('utf8');
  const provider=await createCityProvider({
    group:new Group(),obstacles:{add(){}},geo:loadMainlandRoadGeography(),material:new MeshBasicMaterial()
  },base);
  const results={};
  for(const phase of ['before-response','after-packed-body','after-plain-body','during-inflate','active']){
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
        if(phase==='after-plain-body')return new TextEncoder().encode(json).buffer;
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
      if(phase==='active'){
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
