import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openWorld } from './streaming-headless-world.mjs';

const root=process.argv[2]??new URL('../',import.meta.url).pathname;
const witness=name=>JSON.parse(readFileSync(new URL('./data/regression/'+name,import.meta.url)));
const joint=witness('5469-xiangan-joint-approach.json').versions['5469'].walks;
const also=witness('5469-xiangan-remaining-stairs.json').versions['5469'].walks;
const traceByStair={west:joint['shore-west-stair-w'],east:also['east-stair-low-w'],lookout:also['bay-stair-low-w'],
  'auxiliary-inland':also['auxiliary-stair-low-w']};
const world=await openWorld(root);
try {
  const {geo,scenery,three,load}=world;
  const [{FreeCamera},{expoPoint},{shoreCrossingStairs,shoreCrossingArms},{approachRoads}]=await Promise.all([
    load('src/free-camera.js'),load('src/xiangan-expo/layout.js'),load('src/xiangan-expo/approach/shore-crossing.js'),
    load('src/xiangan-expo/approach/layout.js'),
  ]);
  assert.equal(typeof geo.resolveFreeCameraStep,'function');
  const crossing=scenery.group.children.find(node=>node.name==='翔安国博场外 · 荻花洲天桥');
  assert(crossing);
  const hash=createHash('sha256');
  for(const column of [...Object.values(crossing.geometry.attributes),crossing.geometry.index]) {
    const data=column.array;
    hash.update(Buffer.from(data.buffer,data.byteOffset,data.byteLength));
  }
  const meshSHA256=hash.digest('hex');
  if(process.env.XM_SHORE_MESH_BASELINE)assert.equal(meshSHA256,process.env.XM_SHORE_MESH_BASELINE);
  scenery.group.updateMatrixWorld(true);
  const ray=new three.Raycaster(new three.Vector3(0,20,0),new three.Vector3(0,-1,0),0,30);
  function cast(x,z,estimated) {
    ray.ray.origin.set(x,20,z);
    return ray.intersectObject(crossing,false)
      .filter(hit=>hit.face.normal.y>.65)
      .reduce((best,hit)=>best===null||Math.abs(hit.point.y-estimated)<Math.abs(best-estimated)?hit.point.y:best,null);
  }
  function cameraAt(p, local=true) {
    const view=new three.PerspectiveCamera(58,960/695,.55,45000);
    const cam=new FreeCamera(view,local?geo:{...geo,resolveFreeCameraStep:undefined},scenery.obstacleHeight);
    cam.enter();
    cam.goTo({position:new three.Vector3(...p),heading:0,tilt:0,fov:58});
    cam.rate=.125;
    return cam;
  }
  function aim(cam, x, z, forward=1) {
    const {position:p}=cam;
    cam.angle.y=-Math.atan2((x-p.x)*forward,(p.z-z)*forward);
    cam.input={forward,right:0,up:0,boost:false};
  }
  function advance(cam,x,z,interval,stepLimit=10000,forward=1) {
    const step=[];
    aim(cam,x,z,forward);
    for(let i=0;i<stepLimit;i++){
      const remaining=Math.hypot(x-cam.position.x,z-cam.position.z);
      if(remaining<.00001)break;
      cam.move(Math.min(interval,remaining/(240*cam.rate)));
      step.push(cam.position.toArray());
    }
    return step;
  }
  function pathReport(path,reference,...boundaries) {
    let bad=0, missing=0, clear=Infinity, above=0;
    const unexpected=[];
    for(const [x,y,z] of path){
      let floor=cast(x,z,y-reference);
      if(floor===null && boundaries.some(([bx,bz])=>Math.hypot(x-bx,z-bz)<.002)) {
        floor=[[.0015,0],[-.0015,0],[0,.0015],[0,-.0015]]
          .map(([dx,dz])=>cast(x+dx,z+dz,y-reference)).find(hit=>hit!==null)??null;
        if(floor!==null)missing++;
      }
      if(floor===null){
        unexpected.push([x,y,z]);
        continue;
      }
      clear=Math.min(clear,y-floor);
      above=Math.max(above,y-floor);
      if(y-floor<.42||y-floor>2.26)bad++;
    }
    assert(unexpected.length===0 && bad===0,JSON.stringify({unexpected:unexpected.slice(0,6),missing,bad,clear,above,reference}));
    return {frames:path.length,missing,minClearance:clear,maxClearance:above};
  }
  function replayOriginal(stair) {
    const {foot,from,id}=stair, [fx,fz]=expoPoint(...foot),[hx,hz]=expoPoint(...from.slice(0,2));
    const witness=traceByStair[id];
    const start=witness?.eye??[fx,3.8,fz];
    const cam=cameraAt(start), baseline=cameraAt(start,false);
    const report={id,start,target:[hx,hz],observed:Boolean(witness)};
    const replay=[cam.position.toArray()],old=[];
    for(const [i,p] of (witness?.result.trace??[]).entries()){
      const prev=i===0?{x:start[0],z:start[2]}:witness.result.trace[i-1];
      const dx=p.x-prev.x,dz=p.z-prev.z,dt=Math.hypot(dx,dz)/30;
      if(!dt)continue;
      for(const player of [cam,baseline]){
        aim(player,player.position.x+dx,player.position.z+dz);
        player.move(dt);
      }
      assert(Math.abs(baseline.position.y-p.y)<.003,'Old motion differs at '+id+'/'+i);
      assert(Math.hypot(cam.position.x-p.x,cam.position.z-p.z)<.003,'Horizontal replay differs at '+id+'/'+i);
      replay.push(cam.position.toArray());old.push(baseline.position.toArray());
    }
    if(witness) {
      report.legacyEnd=old.at(-1);
      report.fixedEnd=replay.at(-1);
      report.observedReplay=pathReport(replay,1.7,[fx,fz]);
      assert(cam.position.y>9.14,JSON.stringify(report));
    }
    advance(cam,hx,hz,1/120);
    assert(Math.abs(cam.position.y-(from[2]+1.7))<.055,JSON.stringify({id,at:cam.position.toArray(),expected:from[2]+1.7}));
    report.head=cam.position.toArray();
    // Scan centre and both sides of each visible stair. Repeat at a larger
    // normal-speed frame delta to exercise a W update that spans several risers.
    report.width=[];
    const d=Math.hypot(hx-fx,hz-fz), rx=-(hz-fz)/d,rz=(hx-fx)/d;
    const approach=cameraAt([fx-(hx-fx)*2/d,3.8,fz-(hz-fz)*2/d]);
    advance(approach,hx,hz,1/60);
    assert(Math.abs(approach.position.y-(from[2]+1.7))<.055,JSON.stringify({id,approach:approach.position.toArray()}));
    for(const offset of [-stair.width*.3,0,stair.width*.3]){
      const x0=fx+rx*offset,z0=fz+rz*offset,x1=hx+rx*offset,z1=hz+rz*offset;
      const slow=cameraAt([x0,3.8,z0]);
      const up=advance(slow,x1,z1,1/120);
      assert(slow.position.y>9.40);
      const down=advance(slow,x0,z0,1/120,10000,-1);
      assert(Math.abs(slow.position.y-3.8)<.03,JSON.stringify({id,offset,up:up.slice(-4),down:down.slice(0,8),end:slow.position.toArray()}));
      const fast=cameraAt([x0,3.8,z0]);
      fast.rate=1;
      const quick=advance(fast,x1,z1,1/30);
      assert(Math.abs(fast.position.y-(from[2]+1.7))<.07,JSON.stringify({id,offset,fast:fast.position.toArray()}));
      report.width.push({offset,up:pathReport(up,1.7,[x1,z1]),down:pathReport(down.slice(0,-1),1.7),quick:pathReport(quick,1.7,[x1,z1])});
    }
    return report;
  }
  const stairs=shoreCrossingStairs.map(replayOriginal);
  function passage(name,stairIds,armIds){
    const first=shoreCrossingStairs.find(s=>s.id===stairIds[0]),last=shoreCrossingStairs.find(s=>s.id===stairIds[1]);
    const [fx,fz]=expoPoint(...first.foot);
    const cam=cameraAt([fx,3.8,fz]);
    advance(cam,...expoPoint(...first.from.slice(0,2)),1/120);
    const deck=[];
    for(const spec of armIds){
      const arm=shoreCrossingArms.find(a=>a.id===spec.id);
      for(const [u,v] of spec.reverse?arm.points.toReversed():arm.points){
        deck.push(...advance(cam,...expoPoint(u,v),1/120));
      }
    }
    const joins=[first,last].map(stair=>expoPoint(...stair.from.slice(0,2)));
    const result=pathReport(deck,1.7,...joins);
    assert(deck.length>100 && deck.every(p=>p[1]>9.5),name);
    const exitClearance=cam.position.y-last.from[2];
    advance(cam,...expoPoint(...last.foot),1/120);
    const ground=geo.roadTerrainAt(cam.position.x,cam.position.z)+.1;
    assert(Math.abs(cam.position.y-ground-exitClearance)<.03,JSON.stringify({name,end:cam.position.toArray()}));
    return {name,deck:result,end:cam.position.toArray()};
  }
  const routes=[
    passage('west-to-bay',['west','lookout'],[{id:'west'},{id:'lookout'}]),
    passage('bay-to-east',['lookout','east'],[{id:'lookout',reverse:true},{id:'east',reverse:true}]),
    passage('auxiliary-both-landings',['auxiliary-inland','auxiliary-bay'],[{id:'auxiliary'}]),
    passage('auxiliary-return',['auxiliary-bay','auxiliary-inland'],[{id:'auxiliary',reverse:true}]),
  ];

  function compareControl(name,start,end,rate=1,vertical=0){
    const cam=cameraAt(start),baseline=cameraAt(start,false);
    for(const test of [cam,baseline]){
      test.rate=rate;aim(test,...end);test.input.up=vertical;
    }
    const remaining=Math.hypot(end[0]-start[0],end[1]-start[2]);
    for(let s=0;s<remaining;){
      const dist=Math.min(remaining-s,240*rate/60);s+=dist;
      for(const test of [cam,baseline])test.move(dist/(240*rate));
      assert(cam.position.distanceTo(baseline.position)<1e-8,JSON.stringify({name,s,fixed:cam.position.toArray(),base:baseline.position.toArray()}));
    }
    return {name,start,end:cam.position.toArray()};
  }
  const controls=[];
  const controlsByRoad={'hongjiang-inner':[740,364],'hongjiang-outer':[742,381],'yangfan-inner':[974,346],'yangfan-outer':[985,351]};
  for(const [id,p] of Object.entries(controlsByRoad)){
    const road=approachRoads.find(r=>r.id===id),worldPoint=expoPoint(...p);
    const {s}=road.line.nearest(...worldPoint);
    const a=road.line.sample(s-14),b=road.line.sample(s+14);
    controls.push(compareControl(`under-${id}`,[a.x,3.8,a.z],[b.x,b.z]));
  }
  for(const stair of shoreCrossingStairs){
    const [fx,fz]=expoPoint(...stair.foot),[hx,hz]=expoPoint(...stair.from.slice(0,2));
    const len=Math.hypot(hx-fx,hz-fz),rx=-(hz-fz)/len,rz=(hx-fx)/len;
    for(const t of [.18,.52,.86]){
      const x=fx+(hx-fx)*t,z=fz+(hz-fz)*t;
      controls.push(compareControl(`cross-${stair.id}-${t}`,[x+rx*9,3.8,z+rz*9],[x-rx*9,z-rz*9],.125));
    }
    controls.push(compareControl(`flyby-${stair.id}`,[fx,22,fz],[hx,hz],1));
    const n=stair.width/2+.5;
    controls.push(compareControl(`alongside-${stair.id}`,[fx+rx*n,3.8,fz+rz*n],[hx+rx*n,hz+rz*n],.125));
  }
  const [x,z]=expoPoint(745,388),[ex,ez]=expoPoint(748,413);
  controls.push(compareControl('vertical crossing clear of walk mode',[x,5,z],[ex,ez],.125,1));
  const [wx,wz]=expoPoint(729,370),[vx,vz]=expoPoint(754,370);
  controls.push(compareControl('across both bridge edges at deck eye height',[wx,9.95,wz],[vx,vz],.125));
  console.log(JSON.stringify({meshSHA256,stairs,routes,controls},null,2));
}finally{await world.close();}
