import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { openWorld } from './streaming-headless-world.mjs';

const controls=JSON.parse(readFileSync(new URL('./data/regression/008-street-controls.json',import.meta.url)));
const shoreControls=JSON.parse(readFileSync(new URL('./data/regression/5406-route-joint-grid-controls.json',import.meta.url)));
const world=await openWorld(process.cwd());
const {geo,scene,scenery,three,load}=world;
const {PerspectiveCamera,Raycaster,Vector3}=three;
const summary={eyes:{},duplicateCentres:[],stairSeam:{},shoreJunctions:{},gate:{},sourceWayCount:0};
async function position(eye,target,fov){
  const camera=new PerspectiveCamera(fov,1.625,.15,82000);
  camera.position.set(...eye);camera.lookAt(...target);camera.updateMatrixWorld(true);
  scenery.releaseView();
  for(let i=0;i<500 && (i<65||scenery.streaming.busy);i++){
    scenery.updateView(1/60,camera,720);await new Promise(r=>setTimeout(r,3));
  }
  assert(!scenery.streaming.busy);
  scene.updateMatrixWorld(true);
  const meshes=[];
  scene.traverseVisible(mesh=>{
    if(mesh.isMesh && /滨海街巷|鼓浪屿 · 园路、岸边石阶/.test(mesh.name))meshes.push(mesh);
  });
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,130);
  return (x,z)=>{
    ray.ray.origin.set(x,120,z);
    return ray.intersectObjects(meshes,false).filter(h=>h.face.normal.y>.05);
  };
}
try{
  const {islandViews}=await load('src/route.js');
  const scope=await load('src/gulangyu-street-survey.json');
  summary.sourceWayCount=scope.default.profiles.length;
  const overview=await position([-6519,180,3744],[-6455,30,3670],55);
  for(const entry of controls.dupControls){
    const [x,z]=entry.midpoint;
    const hits=overview(x+.003,z+.002);
    assert.equal(hits.length,1,entry.midpoint.toString());
    summary.duplicateCentres.push({point:entry.midpoint,height:hits[0].point.y,mesh:hits[0].object.name});
  }
  for(const id of ['bishan-steps','sanming-walls','anhai-court-lane','ganghou-lane']){
    const matches=islandViews.filter(row=>row.id===id);
    assert.equal(matches.length,1);
    const v=matches[0];
    assert.equal(v.parent,'island');
    const eye=[v.view.x,v.view.y,v.view.z],target=[v.x,v.focusHeight,v.z];
    const hits=await position(eye,target,v.fov);
    const clearance=eye[1]-Math.max(geo.heightAt(eye[0],eye[2]),scenery.obstacleHeight(eye[0],eye[2]));
    assert(clearance>1.4,id);
    summary.eyes[id]={eye,target,clearance};
    if(id==='bishan-steps'){
      let samples=0;
      for(let z=3462.19;z<3463.27;z+=.075)for(let x=-6412.26;x< -6410.69;x+=.063){
        assert.equal(hits(x,z).length,1,`笔山路接缝 ${x} ${z}`);
        samples++;
      }
      summary.stairSeam={samples,singleLayer:samples,oldWitnessY:hits(-6411,3462)[0].point.y};
      for(const [key,p] of Object.entries({middle:[-6410.64,3446.84],west:[-6411.99,3446.82],east:[-6409.29,3446.86]}))
        summary.gate[key]={xz:p,wall:scenery.obstacleHeight(...p),ground:geo.heightAt(...p)};
      assert.equal(summary.gate.middle.wall,0);
      for(const pier of [summary.gate.west,summary.gate.east])assert(pier.wall>pier.ground+1.5);
    }
    if(id==='sanming-walls'){
      const [x,z]=controls.spots['organ-wall-opening'];
      for(const offset of [-1,0,1])assert.equal(scenery.obstacleHeight(x+offset*.8955,z-offset*.4449),0);
      for(const offset of [-2,2])assert(scenery.obstacleHeight(x+offset*.8955,z-offset*.4449)>geo.heightAt(x,z)+1);
    }
    if(id==='anhai-court-lane')assert.equal(scenery.obstacleHeight(-6202.2,3581.4),0);
    if(id==='ganghou-lane')for(const key of ['ganghou-public-junction','yanping-shore-junction']){
      const [x,z]=controls.spots[key];
      const levels=new Set(hits(x+.004,z-.003).map(h=>h.point.y.toFixed(3)));
      assert.equal(levels.size,1,key);
      assert.equal(scenery.obstacleHeight(x,z),0,key);
    }
  }
  for(const [id,grid] of Object.entries(shoreControls.tracks)){
    // The inland stair junction has its own road-interior grid above.
    if(id==='bishan_stairs_new_join')continue;
    const [x,z]=grid.points[Math.floor(grid.points.length/2)];
    const y=geo.heightAt(x,z);
    const hits=await position([x-20,y+65,z+25],[x,y,z],60);
    for(const [px,pz] of grid.points)assert.equal(hits(px,pz).length,1,`${id} ${px},${pz}`);
    summary.shoreJunctions[id]={samples:grid.points.length,singleLayer:grid.points.length};
  }
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(summary,null,2)+'\n');
  console.log(`已复核 ${summary.duplicateCentres.length} 个旧重面中心、${summary.stairSeam.samples} 个笔山接缝点和四个地图机位。`);
}finally{await world.close();}
