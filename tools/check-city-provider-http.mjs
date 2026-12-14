import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { Group,MeshBasicMaterial } from 'three';

const origin=process.argv[2]??'http://127.0.0.1:5302';
const vite=await createServer({configFile:false,logLevel:'error',server:{
  ws:false,hmr:false,watch:null,middlewareMode:true,
},optimizeDeps:{noDiscovery:true}});
const realFetch=globalThis.fetch, requests=[];
try {
  globalThis.fetch=async (url,options)=>{
    const response=await realFetch(new URL(url,origin),options);
    requests.push({path:url,bytes:Number(response.headers.get('content-length')),status:response.status});
    return response;
  };
  const { readCityBase,createCityProvider }=await vite.ssrLoadModule('/src/streaming/city-provider.js');
  const { ObstacleIndex }=await vite.ssrLoadModule('/src/scenery-mesh.js');
  const { cityTilesWithin }=await vite.ssrLoadModule('/src/city-blocks.js');
  const { loadMainlandRoadGeography }=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  const group=new Group(),obstacles=new ObstacleIndex(),geo=loadMainlandRoadGeography(),material=new MeshBasicMaterial();
  const base=await readCityBase();
  const started=performance.now();
  const provider=await createCityProvider({group,geo,material,obstacles},base);
  const recorded=[...requests];
  const allDrawCount=()=>group.children.reduce((total,item)=>{
    const g=item.geometry;
    return total+(Number.isFinite(g.drawRange.count)?g.drawRange.count:g.index.count)/3;
  },0);
  const originalFar=allDrawCount();
  assert.equal(obstacles.heightAt(365,6060),0,'Removed Tianquan volume was in the startup collision packet');
  const startup={
    requests:recorded,
    compressedBytes:recorded.reduce((sum,row)=>sum+row.bytes,0),
    unpackedPayloadBytes:base.bytes.length,
    farTriangles:originalFar,
    farMeshGroups:group.children.length,
    exactColliders:new Set([...obstacles.cells.values()].flat()).size,
    farCpuMs:Math.round(performance.now()-started),
  };
  const tiles=cityTilesWithin(base.manifest,-1956,-5295,500);
  const tile=tiles.toSorted((a,b)=>b.bodies-a.bodies)[0];
  assert(tile);
  const controller=new AbortController();
  const samples={};
  for(const level of ['near','mid']){
    const block=await provider.load(tile,level,{signal:controller.signal,checkpoint:async()=>{}});
    const acquired=block.group.children.reduce((n,item)=>n+item.geometry.index.count/3,0);
    provider.setLevel(tile,level);
    provider.flush();
    const remainingFar=allDrawCount();
    assert(remainingFar<originalFar);
    block.dispose();
    provider.setLevel(tile,'far');
    provider.flush();
    assert.equal(allDrawCount(),originalFar);
    samples[level]={acquired,farTrianglesHidden:originalFar-remainingFar};
  }
  assert.equal(recorded.length,2);
  assert(!requests.some(x=>/\/(city-layout.bin|island-footprints.bin|residential-blocks.json)$/.test(x.path)));
  assert(requests.every(x=>x.status===200));

  console.log(JSON.stringify({origin,revision:base.manifest.revision,startup,tile:tile.id,
    levels:samples,firstRequestsAndUpgrades:requests},null,2));
} finally {
  globalThis.fetch=realFetch;
  await vite.close();
}
