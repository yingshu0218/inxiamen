// CPU acceptance using the normal scenery builder, tour poses and the rendered pavement index.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {statSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {openWorld} from './streaming-headless-world.mjs';

const root=resolve(process.argv[2]??'.'), started=performance.now();
const mobile=process.argv.includes('--mobile');
const roofOutput=process.argv.find(s=>s.startsWith('--roof-grid='))?.slice(12);
const world=await openWorld(root,false);
const {geo,scene,runway,load,three}=world;
const requests=[], slices=[];
const originalFetch=globalThis.fetch;
let delay=0, held=null;
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
globalThis.fetch=async(url,options)=>{
  const size=statSync(root+'/public'+url).size;
  requests.push({url,size});
  if(held && !held.signal && /\/city-blocks\/(mesh|cells)\//.test(url)){
    const gate=held;
    gate.url=url;gate.signal=options.signal;
    const response=await originalFetch(url,{});
    // Simulate a cache/proxy delivering a response even after its signal is cancelled.
    await gate.wait;
    gate.delivered=true;
    return new Proxy(response,{get(target,key){
      if(['body','arrayBuffer','json','text','blob'].includes(key) && gate.signal.aborted)gate.reads++;
      const value=Reflect.get(target,key,target);
      return typeof value==='function'?value.bind(target):value;
    }});
  }
  if(delay)await sleep(delay);
  options?.signal?.throwIfAborted();
  return originalFetch(url,options);
};
function measure(group) {
  const arrays=new Set(),parts=new Map(),geometries=new Set();
  let triangles=0;
  group.traverse(o=>{
    const g=o.geometry;
    if(!g)return;
    for(const a of Object.values(g.attributes))arrays.add((a.data??a).array);
    if(g.index)arrays.add(g.index.array);
    if(o.instanceMatrix)arrays.add(o.instanceMatrix.array);
    if(o.instanceColor)arrays.add(o.instanceColor.array);
    const n=o.isMesh?(g.index?.count??g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1):0;
    triangles+=n;
    const name=o.name.startsWith('滨海街巷')?'滨海街巷':o.name||'(unnamed)';
    parts.set(name,(parts.get(name)??0)+n);geometries.add(g);
  });
  return {triangles,geometries:geometries.size,bytes:[...arrays].reduce((n,a)=>n+a.byteLength,0),
    top:[...parts].sort((a,b)=>b[1]-a[1]).slice(0,15)};
}
try{
  const [{createScenery},routes,{createIslandPanorama},{createIslandRoadNetwork},{pavementHeightAt}]
    =await Promise.all(['scenery','route','island-panorama','island-road-network','road-pavement'].map(n=>load('src/'+n+'.js')));
  const at=performance.now(), scenery=await createScenery({scene,geo,runway,mobile});
  const stream=scenery.streaming;
  const report={startupMs:performance.now()-at,loadWorldMs:performance.now()-started,
    startupRequests:requests.slice(),startup:measure(scenery.group),streamAtStart:stream?.stats()};
  const net=createIslandRoadNetwork(geo);
  function physics(){
    const heights=[];
    const pavement=createHash('sha256'), roofs=createHash('sha256');
    let roadSamples=0,supported=0,roofSamples=0,occupied=0;
    for(const key of ['xianyue-east','xianyue-west','qianpu-local-loop','ruijing-software-jfc','hubin-east']){
      const route=net.corridor(key);
      for(let s=0;s<route.length;s+=7){
        const p=route.sample(s),floor=pavementHeightAt(geo,p.x,p.z,p.y);
        if(floor!==null)supported++;
        pavement.update([p.x,p.y,p.z,floor].map(v=>v===null?'null':v.toFixed(4)).join(',')+'\n');
        roadSamples++;
      }
    }
    for(let x=-7300;x<8000;x+=61)for(let z=-9100;z<5300;z+=67){
      const h=scenery.obstacleHeight(x,z);
      heights.push(h);
      roofs.update(h.toFixed(3)+'\n');roofSamples++;
      if(h>0)occupied++;
    }
    if(roofOutput)writeFileSync(roofOutput,Buffer.from(Float64Array.from(heights).buffer));
    return {roadSamples,supported,pavementSHA256:pavement.digest('hex'),roofSamples,occupied,roofSHA256:roofs.digest('hex')};
  }
  report.physics=physics();
  if(stream && !process.argv.includes('--startup-only')){
    let up=0,down=0,walls=0,degenerate=0;
    for(const mesh of scenery.group.children.filter(m=>m.name.startsWith('厦门街区天际线'))){
      const pos=mesh.geometry.attributes.position,ids=mesh.geometry.index.array;
      for(let i=0;i<ids.length;i+=3){
        const [a,b,c]=[ids[i],ids[i+1],ids[i+2]];
        if(pos.getY(a)!==pos.getY(b) || pos.getY(a)!==pos.getY(c)){walls++;continue;}
        const normal=(pos.getZ(b)-pos.getZ(a))*(pos.getX(c)-pos.getX(a))-
          (pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a));
        if(normal>0)up++;else if(normal<0)down++;else degenerate++;
      }
    }
    report.farFaces={up,down,walls,degenerate};
    assert(up>0 && down===0,'far roof winding');
    const camera=new three.PerspectiveCamera(55,mobile?.56:1.6,.55,82000);
    const heightPx=mobile?840:900;
    const spots=[...routes.tourStops,...routes.venueViews,...routes.airportViews];
    const pano=createIslandPanorama(geo.islands.xiamen,geo.bounds);
    let elapsed=0;
    const peak={bytes:report.startup.bytes,triangles:report.startup.triangles};
    const {geometryUsage}=await load('src/streaming/scheduler.js');
    function pose(id){
      if(id.startsWith('orbit')){
        const seconds=Number(id.slice(5))||0;
        const p=pano.sample(seconds,camera.aspect);
        camera.position.copy(p.position);
        camera.lookAt(pano.centre.x,75,pano.centre.z);
        camera.fov=pano.frameFov(camera.aspect);
      }else{
        const v=spots.find(s=>s.id===id);
        assert(v?.view,id);
        const base=v.groundRelative?geo.heightAt(v.x,v.z):0;
        const portrait=three.MathUtils.clamp((.98-camera.aspect)/.5,0,1);
        camera.position.set(v.view.x,base+v.view.y,v.view.z);
        if(v.portraitView){const n=v.portraitView;camera.position.lerp(new three.Vector3(n.x,base+n.y,n.z),portrait);}
        camera.position.y=Math.max(camera.position.y,geo.heightAt(camera.position.x,camera.position.z)+2);
        const target=v.lookAt??v,focus=v.portraitFocus??{};
        const mix=(a,b)=>three.MathUtils.lerp(a,b??a,portrait);
        camera.lookAt(mix(target.x,focus.x),base+mix(v.focusHeight??0,focus.y),mix(target.z,focus.z));
        camera.fov=Math.min(94,(v.fov??55)+portrait*(v.portraitFovBoost??14));
      }
      camera.updateProjectionMatrix();
    }
    function tick(){
      elapsed+=1/60;
      scenery.update(1/60,elapsed,0,camera.position,884,(14*60+44)*60+elapsed,null,'2026-11-27');
      const t=performance.now();
      scenery.updateView(1/60,camera,heightPx);
      slices.push(performance.now()-t);
      if(slices.length%12===1){
        const transient=stream.stats(),drawn=geometryUsage(scenery.group);
        peak.bytes=Math.max(peak.bytes,drawn.bytes+transient.warmBytes+transient.readyBytes);
        peak.triangles=Math.max(peak.triangles,drawn.triangles);
      }
    }
    async function settle(id){
      pose(id);
      const begin=requests.length,t=performance.now();
      let quiet=0,frames=0;
      for(;frames<1600 && quiet<18;frames++){
        tick();
        await sleep(2);
        quiet=stream.busy?0:quiet+1;
      }
      assert(frames<1600,'stream did not settle at '+id);
      const stats=stream.stats();
      assert.equal(stats.errors,0);
      assert(stats.bytes<=stats.bytesLimit && stats.resident<=stats.residentLimit);
      const fetched=requests.slice(begin);
      return {id,position:camera.position.toArray(),fov:camera.fov,frames,wallMs:performance.now()-t,
        requests:fetched.length,fileBytes:fetched.reduce((s,r)=>s+r.size,0),
        total:measure(scenery.group),stream:stats};
    }
    const shots=[];
    for(const id of ['orbit0','orbit90','orbit150','gaoqi-t3','qianpu-cailing','xianyue-hemei','neicuoao','qianpu-cailing','orbit210','qianpu-cailing'])
      shots.push(await settle(id));
    report.views=shots;
    assert.equal(shots[0].stream.levels.near,0);
    assert(shots.some(s=>s.stream.levels.near>0));
    assert(shots.at(-1).stream.hits>0,'short return should reuse detail');
    pose('orbit210');
    for(let f=0;f<385;f++)tick();
    report.cacheAfterOrbitIdle=stream.stats();
    assert.equal(report.cacheAfterOrbitIdle.resident,0);
    // Deliberately cut away with work in flight; some transports may finish despite abort().
    scenery.releaseView();
    delay=12;
    pose('gaoqi-t3');tick();await sleep(1);tick();
    pose('neicuoao');tick();await sleep(1);tick();
    pose('qianpu-cailing');tick();await sleep(1);
    delay=0;
    report.afterRapidCuts=await settle('qianpu-cailing');
    assert(report.afterRapidCuts.stream.aborted>0);
    async function lateResponse(exit){
      scenery.releaseView();
      const gate={reads:0};gate.wait=new Promise(resolve=>{gate.release=resolve;});
      held=gate;
      pose('qianpu-cailing');
      const deadline=performance.now()+5000;
      while(!gate.signal && performance.now()<deadline){tick();await sleep(2);}
      assert(gate.signal,'an ordinary near/mid request is pending');
      if(exit)scenery.releaseView();else {pose('orbit90');tick();}
      assert(gate.signal.aborted,'the original signal must reach the loader');
      gate.release();held=null;
      // Give the late response time to leave the provider even after reset().
      await sleep(0);
      for(let i=0;i<30 && stream.busy;i++){if(!exit)tick();await sleep(2);}
      const s=stream.stats();
      assert.equal(s.byProvider.ordinary.active,0);
      assert(gate.delivered,'late response was delivered');
      assert.equal(gate.reads,0,'cancelled response body must remain unread');
      return {url:gate.url,signalAborted:gate.signal.aborted,bodyReads:gate.reads,active:s.byProvider.ordinary.active};
    }
    report.lateResponses={map:await lateResponse(false),lobby:await lateResponse(true)};
    report.physicsAfterCuts=physics();
    assert.deepEqual(report.physics,report.physicsAfterCuts);
    scenery.dispose();
    await sleep(25);
    report.afterExit=stream.stats();
    report.sampledScenePeak={everyFrames:12,...peak};
    assert.equal(report.afterExit.resident,0);assert.equal(report.afterExit.pending,0);
    slices.sort((a,b)=>a-b);
    report.viewStepMs={p50:slices[slices.length>>1],p95:slices[Math.floor(slices.length*.95)],max:slices.at(-1)};
    report.allRequests={count:requests.length,fileBytes:requests.reduce((n,r)=>n+r.size,0)};
  }
  console.log(JSON.stringify(report,null,2));
}finally{await world.close();}
