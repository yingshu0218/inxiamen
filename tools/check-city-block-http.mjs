import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { Group,MeshBasicMaterial } from 'three';

const origin=process.argv[2]??'http://127.0.0.1:5302';
const vite=await createServer({configFile:false,logLevel:'error',server:{
  ws:false,hmr:false,watch:null,middlewareMode:true,
},optimizeDeps:{noDiscovery:true}});
const realFetch=globalThis.fetch, requests=[];
try{
  globalThis.fetch=async (url,options)=>{
    const r=await realFetch(new URL(url,origin),options);
    requests.push({path:url,bytes:Number(r.headers.get('content-length')),status:r.status});
    return r;
  };
  const {
    readCityBlockManifest, readCityOccupancy, cityTilesWithin, readCityBlock,
    createCityBlockMesh, createCityBlockCollisionIndex, disposeCityBlockMesh,
  }=await vite.ssrLoadModule('/src/city-blocks.js');
  const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  const {arrivalStops}=await vite.ssrLoadModule('/src/airliner-arrival.js');
  const manifest=await readCityBlockManifest();
  const approximate=await readCityOccupancy(manifest);
  const start=arrivalStops.find(s=>s.id==='787');
  const selected=cityTilesWithin(manifest,start.x,start.z,1200);
  const pack=await Promise.all(selected.map(t=>readCityBlock(t,'near')));
  const firstSelection={x:start.x,z:start.z,tiles:pack.length,bodies:pack.flat().length,
    requestedBytes:requests.reduce((n,r)=>n+r.bytes,0),requests:[...requests]};
  assert(selected.length<manifest.tiles.length);
  const markers={};
  const parent=new Group(), geo=loadMainlandRoadGeography(), material=new MeshBasicMaterial();
  for(const [key,[x,z]] of Object.entries({dianqian:[-1956,-5295],tianquan:[365,6060],nanhu:[-2600,35]})){
    const tile=cityTilesWithin(manifest,x,z,15).toSorted((a,b)=>b.bodies-a.bodies)[0];
    assert(tile,key);
    const counts={};
    for(const level of ['far','mid','near']){
      const records=await readCityBlock(tile,level);
      const mesh=await createCityBlockMesh(parent,geo,material,records,level);
      counts[level]=mesh.geometry.index.count/3;
      disposeCityBlockMesh(mesh);
    }
    const collision=await readCityBlock(tile,'collision');
    const exact=createCityBlockCollisionIndex(collision);
    markers[key]={block:tile.id,triangles:counts,approximateRoofM:approximate(x,z),exactRoofM:exact.heightAt(x,z)};
  }
  assert.equal(parent.children.length,0);
  assert.equal(markers.tianquan.exactRoofM,0);
  assert(requests.every(x=>x.status===200));
  assert(!requests.some(x=>/\/(city-layout.bin|island-footprints.bin|residential-blocks.json)$/.test(x.path)));
  console.log(JSON.stringify({base:origin,revision:manifest.revision,firstSelection,markers,totalApiRequests:requests.length},
    null,2));
}finally{
  globalThis.fetch=realFetch;
  await vite.close();
}
