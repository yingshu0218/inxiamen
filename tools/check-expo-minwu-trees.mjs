import {resolve} from 'node:path';
import {setImmediate as nextFrame} from 'node:timers/promises';
import {openWorld} from './streaming-headless-world.mjs';

const root=resolve(process.argv[2]??'.');
const before=process.argv.includes('--before');
const world=await openWorld(root);
const {scene,geo,scenery,three,load}=world;
const [{expoBridgeProfile,expoBridges,expoGroundRoutes,expoPavedRuns},{FreeCamera}]=await Promise.all([
  load('src/parks/yuanbo-ground/layout.js'),load('src/free-camera.js'),
]);
const {PerspectiveCamera,Raycaster,Vector3,Box3}=three;
const round=n=>+n.toFixed(3);
const fail=[];
const check=(condition,message)=>{if(!condition)fail.push(message);};
const camera=new PerspectiveCamera(63,960/695,.55,140000);
const free=new FreeCamera(camera,geo,scenery.obstacleHeight);
free.enter();
free.rate=.125;
const bridge=expoBridges.find(b=>b.id==='minwu');
const rows=expoBridgeProfile(geo,bridge);
const first=rows[0],last=rows.at(-1),span=bridge.line.length;
const {ux,uz}=bridge.line.sample(0);
const place=(d,y,direction)=>free.goTo({
  position:new Vector3(first.x+d*ux,y,first.z+d*uz),
  heading:Math.atan2(direction*ux,-direction*uz),tilt:-.065,fov:63,
});
const frame=async()=>{
  free.apply();
  scenery.updateView(1/60,camera,695);
  await nextFrame();
};
const plan=(d,x,z)=>[(x-first.x)*ux+(z-first.z)*uz-d, -(x-first.x)*uz+(z-first.z)*ux];
const down=new Vector3(0,-1,0),ray=new Raycaster();
const pavement=[];
function collectPavement(){
  pavement.length=0;
  scene.updateMatrixWorld(true);
  scene.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.geometry||!/岸线与跨岛游路|集美市民广场/.test(mesh.name))return;
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    pavement.push({mesh,bounds:new Box3().copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)});
  });
}
function hit(x,z,y,epsilon){
  ray.set(new Vector3(x,y+epsilon,z),down);
  ray.far=epsilon*2;
  return ray.intersectObjects(pavement.filter(({bounds:b})=>x>=b.min.x&&x<=b.max.x&&z>=b.min.z&&z<=b.max.z)
    .map(({mesh})=>mesh),false).find(h=>Math.abs(h.point.y-y)<epsilon)?.point.y;
}
function at(r,s){
  const i=Math.max(1,r.findIndex(p=>p.s>=s-1e-8)),a=r[i-1],b=r[i],t=(s-a.s)/(b.s-a.s);
  return Object.fromEntries(['x','z','y','rx','rz'].map(k=>[k,a[k]+(b[k]-a[k])*t]));
}
function localTrees(){
  const local=[];
  let total=0;
  scene.traverse(mesh=>{
    const centres=mesh.geometry?.getAttribute('treeCenter');
    if(!centres)return;
    const forms=mesh.geometry.getAttribute('form');
    total+=centres.count;
    for(let i=0;i<centres.count;i++){
      const x=centres.getX(i),z=centres.getZ(i);
      if(x< -6610||x> -6500||z< -12330||z> -12203)continue;
      const [station,offset]=plan(0,x,z);
      local.push({x,y:round(centres.getY(i)),z,height:forms.getX(i),kind:forms.getY(i),
        station:round(station),offset:round(offset)});
    }
  });
  return {local,total};
}

try{
  place(-8,first.y+2.55,1);
  for(let i=0;i<100;i++)await frame();
  collectPavement();
  const trees=localTrees(),badRoot=trees.local.find(t=>t.x===-6558&&t.z===-12275);
  const retained=trees.local.find(t=>t.x===-6568&&t.z===-12281);
  check(Boolean(badRoot)===before,'Expected accurate removal of the one 5433 trunk');
  check(retained?.height===9,'The northwest bank tree must survive');
  const crossingTrees=trees.local.filter(t=>t.station>span-10&&t.station<span+13&&Math.abs(t.offset)<2.5);
  check(crossingTrees.length===(before?1:0),'Unexpected trunk in the bridge-to-bank corridor');
  const north=expoGroundRoutes.find(r=>r.id==='north-square-arrival');
  const south=expoGroundRoutes.find(r=>r.id==='north-education-park');
  const northRows=expoPavedRuns(geo,north,[first,last]).at(-1);
  const southRows=expoPavedRuns(geo,south,[first,last])[0];
  const northEnd=northRows.at(-1).s;
  const surfaces=[];
  function section(id,route,start,end,halfWidth){
    const steps=Math.ceil(end-start);
    for(let i=0;i<=steps;i++){
      const s=start+(end-start)*i/steps,p=at(route,s);
      for(const ratio of [-.94,-.5,0,.5,.94]){
        const x=p.x+p.rx*halfWidth*ratio,z=p.z+p.rz*halfWidth*ratio;
        const y=hit(x,z,p.y,.16);
        check(y!==undefined,'Missing full-width paving at '+[id,round(s),ratio]);
        surfaces.push({id,s:round(s),ratio,x:round(x),z:round(z),y:y===undefined?null:round(y)});
      }
    }
  }
  section('square-apron',northRows,northEnd-12,northEnd-.2,north.width/2);
  section('minwu',rows,.2,span-.2,bridge.width/2);
  section('education-apron',southRows,.2,24,south.width/2);
  for(const [key,a,b] of [['square',northRows.at(-1),first],['education',last,southRows[0]]]){
    check(Math.hypot(a.x-b.x,a.z-b.z)<.01&&Math.abs(a.y-b.y)<.01,key+' bridge seam must be flush');
  }

  const motion=[];
  for(const direction of [1,-1]){
    const start=direction===1?-8:span+7.5,end=direction===1?span+7.5:-8;
    place(start,first.y+2.55,direction);
    const stride=.5,steps=Math.ceil(Math.abs(end-start)/stride);
    const trail=[];
    let minPavementClearance=Infinity,minTreeDistance=Infinity;
    free.input.forward=1;
    for(let i=0;i<=steps;i++){
      free.apply();
      const p=free.position,station=plan(0,p.x,p.z)[0],offset=plan(0,p.x,p.z)[1];
      if(i%24===0){
        await frame();
        collectPavement();
      }
      const y=hit(p.x,p.z,p.y-2.25,2.1);
      const nearestTree=Math.min(...trees.local.map(t=>Math.hypot(t.x-p.x,t.z-p.z)));
      check(y!==undefined&&p.y-y>=1.15,'Lost the paving on the W path at '+round(station));
      if(y!==undefined)minPavementClearance=Math.min(minPavementClearance,p.y-y);
      minTreeDistance=Math.min(minTreeDistance,nearestTree);
      if(i%24===0||i===steps)trail.push({station:round(station),offset:round(offset),
        eye:p.toArray().map(round),surface:y===undefined?null:round(y)});
      if(i<steps)free.move(1/60);
    }
    free.input.forward=0;
    check(before||minTreeDistance>3.5,'W movement comes too close to a tree root');
    motion.push({direction:direction===1?'square to education':'education to square',steps,
      minPavementClearance:round(minPavementClearance),minTreeDistance:round(minTreeDistance),trail});
  }
  console.log(JSON.stringify({before,span:round(span),bridgeEnds:[first,last].map(p=>[p.x,round(p.y),p.z]),
    pavedProbes:surfaces.length,surfaces,treeBuffers:trees,oldTrunk:badRoot??null,retained,withinShoulders:crossingTrees,
    motion,streamErrors:scenery.streaming.stats().errors,fail},null,2));
  if(fail.length)process.exitCode=1;
}finally{
  scenery.dispose();
  await world.close();
}
