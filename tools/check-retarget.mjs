import {openWorld} from './streaming-headless-world.mjs';
import assert from 'node:assert/strict';
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,scenery,three}=world;
const stream=scenery.streaming;
const camera=new three.PerspectiveCamera(52,1920/974,.55,82000);
const source=globalThis.fetch;
let requests=[];
globalThis.fetch=async (url,options)=>{
  requests.push(url);
  return source(url,options);
};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const orbit=[-6515.76,5200,10427.63,-.35559,-.55065,46.2628];
const street=[-2334.48,69.08,-607.82,-.1607,1.24212,52];
const court=[-2079,102,292,-.424538,.5635775,55];
const east=[14175.336,5200,-4330.84,-.35559,1.78981,46.2628];
const run=[];
function tick(){
  stream.update(1/60,camera,camera.position,974,geo.heightAt(camera.position.x,camera.position.z));
}
async function settle(key,[x,y,z,rx,ry,fov],reset=false){
  requests=[];
  const old=stream.stats();
  if(reset)scenery.releaseView();else stream.retarget();
  camera.position.set(x,y,z);
  camera.rotation.set(rx,ry,0,'YXZ');
  camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  const top=scenery.obstacleHeight(-2170,148);
  let frame=0,settled=0;
  while(frame++<950 && settled<10){
    tick();
    assert.equal(scenery.obstacleHeight(-2170,148),top);
    await sleep(2);
    settled=stream.busy?0:settled+1;
    const s=stream.stats();
    assert(s.resident<=s.residentLimit && s.bytes<=s.bytesLimit && s.errors===0);
  }
  assert(frame<950,key);
  const s=stream.stats();
  const {levels,bytes,transitions,streamCosts,peakWithReadyBytes,peakBlocks}=s;
  run.push({key,frame,levels,bytes,transitions,streamCosts,peakWithReadyBytes,peakBlocks,
    loads:s.started-old.started,discards:s.evicted-old.evicted,requests:requests.length});
  return run.at(-1);
}
try{
  await settle('orbit',orbit);
  await settle('street',street);
  const reused=await settle('court',court);
  await settle('east',east);
  await settle('street-reset',street,true);
  const clean=await settle('court-reset',court,true);
  await settle('street-return',street);
  // Interrupt a traversal with unfinished fetches and quit while queued.
  camera.position.set(8600,200,-8970);
  for(let i=0;i<5;i++){tick();await sleep(1);}
  stream.retarget();
  camera.position.set(...street.slice(0,3));tick();
  scenery.releaseView();
  await sleep(35);
  const s=stream.stats();
  console.log(JSON.stringify({run,exit:{resident:s.resident,pending:s.pending,ready:s.ready,bytes:s.bytes,errors:s.errors}},null,2));
  assert.equal(s.resident+s.pending+s.ready+s.bytes+s.errors,0);
  assert(reused.transitions.retained>32 && reused.requests<clean.requests*.7);
  assert.equal(reused.levels.near+reused.levels.mid,clean.levels.near+clean.levels.mid);
}finally{await world.close();}
