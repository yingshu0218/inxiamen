import {openWorld} from './streaming-headless-world.mjs';
import assert from 'node:assert/strict';
import sources from '../src/residential/grounds-index.json' with {type:'json'};
import catalog from '../src/streaming/court-base.json' with {type:'json'};

const world=await openWorld(process.cwd(),true,{packed:true});
const {load,geo,three,scenery}=world, stream=scenery.streaming;
const clock=globalThis.performance,fetch=globalThis.fetch,warning=console.warn;
try{
  const {venueViews}=await load('src/route.js');
  const stop=venueViews.find(v=>v.id==='ordinary-hongwen-lanes');
  const camera=new three.PerspectiveCamera(stop.fov,960/540,.2,82000);
  camera.position.copy(stop.view);
  camera.lookAt(stop.x,geo.heightAt(stop.x,stop.z)+stop.focusHeight,stop.z);
  camera.updateMatrixWorld();
  const tile='3_-1', file=sources[tile];
  const blocked='/geo/court-mesh/'+catalog.files[file];
  const requests=[];
  let offset=0,frame=0,warnings=0;
  const direction=camera.getWorldDirection.bind(camera);
  camera.getWorldDirection=out=>{offset+=5;return direction(out);};
  globalThis.performance={now:()=>clock.now()+offset};
  globalThis.fetch=async (url,options)=>{
    if(url.includes('3_-1-'))requests.push([frame,url]);
    if(url===blocked)return new Response(null,{status:404});
    return fetch(url,options);
  };
  console.warn=(...args)=>{
    if(args[0]==='从原始住宅地面恢复')warnings++;
    else warning(...args);
  };
  const expected=new three.Group(),normal=new three.MeshBasicMaterial();
  const {addResidentialGround}=await load('src/residential/grounds.js');
  await addResidentialGround({id:tile,grid:[3,-1]},expected,{geo,material:normal},new AbortController().signal,async()=>{});
  requests.length=0;
  const reference=expected.children[0].geometry, trace=[];
  let found,trees;
  for(frame=1;frame<=250;frame++){
    offset+=1000;
    stream.update(.13,camera,camera.position,540,geo.heightAt(stop.view.x,stop.view.z));
    await new Promise(resolve=>setTimeout(resolve,4));
    const s=stream.stats();
    assert(s.pending+s.ready<=2 && s.resident<=s.residentLimit && !s.errors);
    if(frame===1 || frame%10===0)trace.push([frame,s.started,s.attached,s.overdueSteps]);
    scenery.group.traverse(o=>{
      if(!o.name.startsWith('住宅院落 · 车行') || o.geometry.index.count!==reference.index.count)return;
      if(o.geometry.attributes.position.getX(0)!==reference.attributes.position.getX(0))return;
      found=o.geometry;
      trees=o.parent.children.find(t=>t.name==='住宅院落 · 沿街乔灌木')?.geometry.instanceCount;
    });
    if(found)break;
  }
  assert(found && trees>0,'Expected Hongwen fallback and its trees');
  assert.equal(warnings,1);
  assert(requests.some(([,s])=>s==='/geo/residential-grounds/'+file));
  assert.deepEqual(found.index.array,reference.index.array);
  for(const [key,a] of Object.entries(reference.attributes))assert.deepEqual(found.attributes[key].array,a.array,key);
  const {byProvider,overdueSteps,peakWithReadyBytes}=stream.stats();
  console.log(JSON.stringify({frame,trees,triangles:found.index.count/3,warnings,requests,trace,overdueSteps,byProvider,peakWithReadyBytes},null,2));
}finally{
  globalThis.performance=clock;globalThis.fetch=fetch;console.warn=warning;
  scenery.releaseView();await world.close();
}
