import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {setImmediate as nextFrame} from 'node:timers/promises';
import {openWorld} from './streaming-headless-world.mjs';

const world=await openWorld(resolve(process.argv[2]??'.'));
const {geo,scene,scenery,three,load}=world;
const [{expoBridgeProfile,expoBridges,expoGroundRoutes,expoPavedRuns},
  {expoArchitectureSites},{FreeCamera}]=await Promise.all([
  load('src/parks/yuanbo-ground/layout.js'),
  load('src/parks/yuanbo-architecture/layout.js'),
  load('src/free-camera.js'),
]);
const round=n=>+n.toFixed(3);
const fail=[];
const check=(condition,message)=>{if(!condition)fail.push(message);};
const oldPoint=[-6247.547,-12186.126];
const oldEyeHeight=8.84;
const eyeAbovePaving=3.4;
const {PerspectiveCamera,Raycaster,Vector3,Box3}=three;
const camera=new PerspectiveCamera(65,960/695,.55,140000);
const free=new FreeCamera(camera,geo,scenery.obstacleHeight);
free.enter();
const place=(x,y,z,dx,dz)=>{
  free.goTo({position:new Vector3(x,y,z),heading:Math.atan2(dx,-dz),tilt:-.065,fov:65});
  free.apply();
};
const moveFrame=async()=>{
  scenery.updateView(1/60,camera,695);
  await nextFrame();
};
const warm=async()=>{
  for(let i=0;i<320;i++){
    await moveFrame();
    const s=scenery.streaming.stats();
    if(i>20&&!s.pending&&!s.ready&&!s.queued)break;
  }
  scene.updateMatrixWorld(true);
};
const groundPrefix='厦门园林博览苑 · 岸线与跨岛游路';
const structurePrefixes=['厦门园林博览苑 · 杏林阁与主展岛','园博苑 ·','杏林书院'];
const down=new Vector3(0,-1,0),ray=new Raycaster();
function meshesAt(prefixes){
  const found=[];
  scene.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.geometry||!prefixes.some(prefix=>mesh.name.startsWith(prefix)))return;
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    found.push({mesh,bounds:new Box3().copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)});
  });
  return found;
}
function hitsAt(meshes,x,y,z,direction,far=Infinity){
  ray.set(new Vector3(x,y,z),direction);
  ray.far=far;
  return ray.intersectObjects(meshes.filter(({bounds:b})=>x>=b.min.x&&x<=b.max.x&&z>=b.min.z&&z<=b.max.z)
    .map(({mesh})=>mesh),false);
}
function padAt(rows,s){
  const i=Math.max(1,rows.findIndex(r=>r.s>=s-1e-7));
  const a=rows[i-1],b=rows[i],t=(s-a.s)/(b.s-a.s);
  return Object.fromEntries(['x','z','y','rx','rz'].map(k=>[k,a[k]+(b[k]-a[k])*t]));
}
const crossing=(p,v)=>[p.x+p.rx*v,p.z+p.rz*v];

try{
  const path=expoGroundRoutes.find(r=>r.id==='north-education-park');
  const approaches=expoBridges.flatMap(b=>{const r=expoBridgeProfile(geo,b);return [r[0],r.at(-1)];});
  const runs=expoPavedRuns(geo,path,approaches);
  assert.equal(runs.length,1,'Education path must have an unbroken bank-to-bank run');
  const rows=runs[0],legLength=rows.at(-1).s;
  const n=Math.ceil(legLength/2);
  const cases=Array.from({length:n+1},(_,i)=>({s:legLength*i/n,p:padAt(rows,legLength*i/n)}));

  // Keep the 5428 hit as a positive control on a streamed, preserved building.
  place(oldPoint[0]-22,oldEyeHeight,oldPoint[1]-1,22,1);
  await warm();
  const oldObstacle=scenery.obstacleHeight(...oldPoint);
  const oldRoof=hitsAt(meshesAt(structurePrefixes),oldPoint[0],26,oldPoint[1],down,16)
    .map(hit=>hit.point.y).find(y=>y>oldEyeHeight);
  const academy=expoArchitectureSites.find(site=>site.id==='garden-expo-academy');
  check(oldObstacle>oldEyeHeight+1,'The original real academy wing must still obstruct the old line');
  check(Number.isFinite(oldRoof),'The actual roof over the old line must remain visible');
  check(academy?.buildings.some(b=>b.id==='east-north-wing'),'The academy wing is absent from the source');

  const padding=[-3.5,-2.35,0,2.35,3.5];
  const resolved=[];
  let paved=0,probes=0,blocked=0,meshObstructions=0,minClearance=Infinity;
  let terrainSlope=0,previous,routeMeshes,buildings;
  for(const [i,{s,p}] of cases.entries()){
    if(i%10===0||i===n){
      const look=cases[Math.min(n,i+4)].p;
      place(p.x,p.y+eyeAbovePaving,p.z,look.x-p.x,look.z-p.z);
      for(let f=0;f<3;f++)await moveFrame();
      scene.updateMatrixWorld(true);
      routeMeshes=meshesAt([groundPrefix]);
      buildings=meshesAt(structurePrefixes);
      check(routeMeshes.length>0&&buildings.length>0,'Expected streamed geometry is missing near station '+round(s));
    }
    if(previous)terrainSlope=Math.max(terrainSlope,Math.abs((p.y-previous.p.y)/(s-previous.s)));
    previous={s,p};
    for(const offset of padding){
      const [x,z]=crossing(p,offset);
      const hasPaving=Math.abs(offset)<=2.35;
      if(hasPaving){
        check(hitsAt(routeMeshes,x,p.y+2,z,down,2.28).some(hit=>Math.abs(hit.point.y-p.y)<.13),
          'Missing centre or shoulder pavement at '+round(s)+' / '+offset);
        paved++;
      }
      const floor=Math.max(geo.roadTerrainAt(x,z),scenery.obstacleHeight(x,z));
      const clearance=p.y+eyeAbovePaving-floor;
      if(clearance<1.6){
        blocked++;
        check(false,'Insufficient low flight clearance at '+round(s)+' / '+offset);
      }
      if(hitsAt(buildings,x,p.y+6.1,z,down,5.75).length){
        meshObstructions++;
        check(false,'A roof or structure overhangs the low route at '+round(s)+' / '+offset);
      }
      minClearance=Math.min(minClearance,clearance);
      probes++;
    }
    if(i%10===0||i===n)resolved.push({station:round(s),eye:camera.position.toArray().map(round),
      heading:round(free.heading),obstacle:round(scenery.obstacleHeight(p.x,p.z))});
  }
  const stream=scenery.streaming.stats();
  console.log(JSON.stringify({old:{xz:oldPoint,eyeY:oldEyeHeight,obstacleY:round(oldObstacle),
    roofY:oldRoof===undefined?null:round(oldRoof),building:'杏林书院东北厢房'},
    educationLength:round(legLength),width:path.width,stations:cases.length,lowFlightProbes:probes,
    pavedProbes:paved,offsets:padding,blocked,meshObstructions,minFlightClearance:round(minClearance),
    maximumProfileSlope:round(terrainSlope),replay:resolved,stream:{errors:stream.errors,byProvider:stream.byProvider},fail},null,2));
  if(fail.length)process.exitCode=1;
}finally{
  scenery.dispose();
  await world.close();
}
