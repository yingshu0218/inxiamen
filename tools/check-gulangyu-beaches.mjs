// CPU verification through the same geography, landmarks and street stream as flight.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {openWorld} from './streaming-headless-world.mjs';

const world=await openWorld(process.cwd());
const {geo,scene,scenery,three,load}=world;
const {PerspectiveCamera,Raycaster,Vector3}=three;
const rounded=value=>+value.toFixed(5);
const shoreName='鼓浪屿 · 园路、岸边石阶与印斗石';
const match=/滨海街巷|园路、岸边石阶与印斗石|菽庄花园|港后路/;

async function loadView(view) {
  const camera=new PerspectiveCamera(view.fov,16/9,.55,82000);
  camera.position.set(view.view.x,view.view.y,view.view.z);
  camera.lookAt(view.x,view.focusHeight,view.z);
  scenery.releaseView();
  for(let i=0;i<450;i++){
    scenery.updateView(1/60,camera,720);
    await new Promise(resolve=>setTimeout(resolve,3));
    if(i>75&&!scenery.streaming.busy)break;
  }
  assert(!scenery.streaming.busy,view.id);
  scene.updateMatrixWorld(true);
}

function surfaces() {
  const meshes=[];
  scene.traverseVisible(mesh=>{
    if(!mesh.isMesh||!match.test(mesh.name))return;
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    assert([bounds.min,bounds.max].every(p=>p.toArray().every(Number.isFinite)),mesh.name);
    meshes.push({mesh,bounds});
  });
  return (x,z)=>{
    const ray=new Raycaster(new Vector3(x,43,z),new Vector3(0,-1,0),0,47);
    const hits=[];
    for(const {mesh,bounds} of meshes){
      if(x<bounds.min.x||x>bounds.max.x||z<bounds.min.z||z>bounds.max.z)continue;
      for(const hit of ray.intersectObject(mesh,false))hits.push({site:mesh.name,y:rounded(hit.point.y)});
    }
    return [...new Map(hits.map(hit=>[hit.site+' '+hit.y,hit])).values()].sort((a,b)=>a.y-b.y);
  };
}

try {
  const [{islandViews},{islandOpenSand,gulangyuParks,gulangyuBeaches},{beachAccess},{measuredPath}]=await Promise.all([
    load('src/route.js'),load('src/gulangyu-coastal-ground.js'),load('src/gulangyu-beach-scenery.js'),load('src/measured-path.js'),
  ]);
  const cases=[['meihua-back',-6940,3938,false],['meihua-sand',-6940,3965,true],['meihua-tide',-6940,3986,true],
    ['gangzaihou-sand',-6248,4198,true],['gangzaihou-back',-6230,4160,false],['dadeji-sand',-5557,4141,true],
    ['dadeji-mixed',-5630,4329,false],['dadeji-outer-reef',-5642,4341,false],['fuding-reef',-5507.4,4087.5,false],
    ['yindou',-5545,4419,false],['shuzhuang-north-gate',-6131.81,4140.92,false],['guanhai-private-gate',-5905.92,4399.29,false]];
  const controls=Object.fromEntries(cases.map(([id,x,z,expected])=>{
    assert.equal(islandOpenSand(x,z),expected,id);
    return [id,{point:[x,z],openSand:expected,height:rounded(geo.heightAt(x,z)),shoreDistance:rounded(geo.coastDistance(x,z))}];
  }));
  const inspections=['meihua-beach','gangzaihou-beach','dadeji-beach','gangzaihou-sand-entry','dadeji-sand-entry','meihua-gulangshi'];
  const views=inspections.map(id=>{
    const v=islandViews.find(row=>row.id===id);
    assert(v,id);
    for(const eye of [v.view,v.portraitView])assert(eye.y>geo.heightAt(eye.x,eye.z)+1,id);
    return {id,eye:v.view,target:[v.x,v.focusHeight,v.z]};
  });
  const harbor=beachAccess.gangzaihou;
  assert.deepEqual(gulangyuParks.paths.find(path=>path.osm===641097251).points.at(-1),harbor.join);
  assert.deepEqual(gulangyuParks.paths.find(path=>path.osm===641097252).points[0],harbor.parkBranch);
  assert.deepEqual(harbor.points[0],harbor.join);
  const nearestPlant=Math.min(...gulangyuBeaches.plants.gangzaihou.map(([x,z])=>Math.hypot(x-harbor.join[0],z-harbor.join[1])));
  assert.deepEqual(gulangyuParks.paths.find(path=>path.osm===198040139).points,beachAccess.dadeji.points.slice(0,3));
  const results={};
  for(const [id,entry] of Object.entries(beachAccess)){
    await loadView(islandViews.find(v=>v.id===id+'-sand-entry'));
    const hits=surfaces();
    const path=measuredPath(entry.points);
    const samples=[];
    for(let s=.35;s<path.length-.35;s+=.53){
      const p=path.sample(s),ground=geo.heightAt(p.x,p.z);
      const all=hits(p.x,p.z).filter(hit=>hit.y>=ground-.12&&hit.y<ground+2.6);
      assert(all.length,`${id} has a missing paved point at ${s.toFixed(2)} m`);
      const pavement=all.at(-1), obstacle=scenery.obstacleHeight(p.x,p.z);
      if(id==='gangzaihou'){
        const ramp=all.some(hit=>hit.site===shoreName);
        const legacy=all.some(hit=>hit.site!==shoreName);
        assert(!(ramp&&legacy),`Duplicate harbor paving at ${s.toFixed(2)} m`);
      }
      assert(obstacle<Math.max(ground,pavement.y)+1.75,`${id} has a blocking obstacle at ${s.toFixed(2)} m`);
      samples.push({s:rounded(s),point:[rounded(p.x),rounded(p.z)],ground:rounded(ground),pavement,obstacle:rounded(obstacle)});
    }
    assert(samples[0].pavement.site.startsWith('滨海街巷')&&samples.at(-1).pavement.site===shoreName,id);
    const foot=entry.points.at(-1);
    assert(islandOpenSand(...foot),id);
    results[id]={metres:rounded(path.length),end:foot,old:samples.filter(p=>p.pavement.site.startsWith('滨海街巷')).length,
      added:samples.filter(p=>p.pavement.site===shoreName).length,samples};
    if(id==='gangzaihou'){
      const joinHits=hits(...harbor.join);
      const firstRamp=samples.findIndex(row=>row.pavement.site===shoreName);
      assert(joinHits.length&&joinHits.every(hit=>hit.site!==shoreName),'The shared node contains a second shore pavement');
      results[id].handoff={point:harbor.join,hits:joinHits,nearestAddedPlantMetres:rounded(nearestPlant),
        transitionDeltaY:rounded(samples[firstRamp].pavement.y-samples[firstRamp-1].pavement.y)};
    }
  }
  const boulders=surfaces()(-5630,4329);
  assert(boulders.some(hit=>hit.site===shoreName&&hit.y>geo.heightAt(-5630,4329)+.15),'Mixed Dadeji witness has no modeled rock');
  controls['dadeji-mixed'].rendered=boulders;
  await loadView(islandViews.find(v=>v.id==='meihua-gulangshi'));
  const landmark=surfaces()(...gulangyuBeaches.gulangshi.center);
  assert(landmark.some(hit=>hit.site===shoreName&&hit.y>geo.heightAt(...gulangyuBeaches.gulangshi.center)+2),'Gulangshi landmark is not in the live terrain');
  await loadView(islandViews.find(v=>v.id==='gangzaihou-beach'));
  const garden=surfaces()(-6131.81,4140.92);
  assert(garden.every(hit=>hit.site!==shoreName),'Public access geometry runs through the restricted north gate');
  const report={controls,views,paths:results,gulangshi:landmark,shuzhuangNorthGate: garden};
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({controls,views,paths:Object.fromEntries(Object.entries(results).map(([id,path])=>[id,{metres:path.metres,old:path.old,added:path.added}]))},null,2));
} finally { await world.close(); }
