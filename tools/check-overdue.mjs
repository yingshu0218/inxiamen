import {openWorld} from './streaming-headless-world.mjs';
import assert from 'node:assert/strict';
import {createSpatialStream} from '../src/streaming/scheduler.js';
import {Group,PerspectiveCamera} from 'three';
import files from '../src/residential/grounds-index.json' with {type:'json'};
import catalog from '../src/streaming/court-base.json' with {type:'json'};

// Delay planning past its full per-frame budget even on a fast test host.
// A blocked main thread cannot submit frames, so simulate slow foreground
// callbacks, without inserting any wall-clock sleeps in the test machine.
const clock=globalThis.performance;
const wait=()=>new Promise(r=>setTimeout(r,3));
async function run(provider,station,frames,elapsed,pressure=true) {
  const parent=new Group(),stream=createSpatialStream(parent,[provider]);
  const camera=new PerspectiveCamera(55,16/9,.2,82000);
  camera.position.set(station.x,station.y,station.z);
  let offset=0;
  const direction=camera.getWorldDirection.bind(camera);
  camera.getWorldDirection=out=>{if(pressure)offset+=5;return direction(out);};
  const attached=[],steps=[];
  let peak=0,previous='';
  try{
    globalThis.performance={now:()=>clock.now()+offset};
    for(let i=1;i<=frames;i++){
      offset+=elapsed;
      stream.update(.13,camera,camera.position,540,0);
      await wait();
      const s=stream.stats();
      assert(s.pending+s.ready<=2 && s.errors===0);
      assert(s.overdueSteps<=i);
      peak=Math.max(peak,s.pending+s.ready);
      const state=[s.started,s.ready,s.attached,s.aborted].join('/');
      if(state!==previous)steps.push([i,state]);
      if(s.attached>attached.length)attached.push(i);
      previous=state;
      if(s.levels.near===provider.tiles.length)break;
    }
    const s=stream.stats();
    const names=[];
    parent.traverse(node=>{if(node.name.startsWith('住宅院落'))names.push(node.name);});
    assert.equal(s.levels.near,provider.tiles.length);
    assert.equal(s.attached,provider.tiles.length);
    if(pressure)assert(s.overdueSteps>0);
    return {peak,frames:s.frame,overdue:s.overdueSteps,attached,names,steps};
  }finally{globalThis.performance=clock;stream.dispose();}
}
const sample={id:'test',tiles:[1,2,3].map(id=>({id,bounds:[-8,-8,8,8],near:true})),
  async load(tile,level,{checkpoint}){
    for(let i=0;i<4;i++)await checkpoint();
    return {group:new Group(),dispose(){}};
  }};
const origin={x:0,y:120,z:0};
const slow=await run(sample,origin,50,180);
const medium=await run(sample,origin,120,20);
const fast=await run(sample,origin,30,16,false);
assert.equal(fast.overdue,0);
assert.equal(slow.overdue,18);
const world=await openWorld(process.cwd(),false,{packed:true});
const {load,geo,three}=world;
const fetch=globalThis.fetch,warning=console.warn;
try{
  const {createCityProvider,readCityBase}=await load('src/streaming/city-provider.js');
  const {venueViews}=await load('src/route.js');
  const context={material:new three.MeshStandardMaterial(),groveMaterial:new three.MeshBasicMaterial(),
    group:new three.Group(),obstacles:{},geo};
  const base=await readCityBase();
  const provider=await createCityProvider(context,base);
  const target=venueViews.find(v=>v.id==='ordinary-hongwen-lanes');
  const id='3_-1';
  const tile=provider.tiles.find(tile=>tile.id===id);
  const blocked='/geo/court-mesh/'+catalog.files[files[id]];
  const requests=[];
  globalThis.fetch=async (url,options)=>{
    requests.push(url);
    if(url===blocked)return new Response(null,{status:404});
    return fetch(url,options);
  };
  let warnings=0;
  console.warn=(...args)=>{
    if(args[0]==='从原始住宅地面恢复')warnings++;
    else warning(...args);
  };
  const failed=await run({...provider,tiles:[tile]},target.view,66,1000);
  assert.equal(warnings,1);
  assert.ok(requests.includes('/geo/residential-grounds/'+files[id]));
  assert.equal(failed.names.length,2);
  console.log(JSON.stringify({slow,medium,fast,blocked,requests,failed},null,2));
}finally{globalThis.fetch=fetch;console.warn=warning;await world.close();}
