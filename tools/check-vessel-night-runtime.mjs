import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { Group, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three';
const vite=await createServer({configFile:false,logLevel:'error',server:{ws:false,middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
const clock=seconds=>new Date(seconds*1000).toISOString().slice(11,19);
try{
 const {maritime}=await vite.ssrLoadModule('/src/scenery-life.js');
 const {maritimeViews}=await vite.ssrLoadModule('/src/maritime-routes.js');
 const group=new Group(), darkness={value:1}, run=maritime(group,{},new MeshBasicMaterial(),[],darkness);
 const display=ship=>ship.children.find(c=>c.isPoints);
 const byName=name=>group.getObjectByName(name);
 const ferry=byName('ferry-resident-1');
 const berth=byName('maritime-haitian-berth-16');
 const before={};
 const step=(seconds)=>{run(seconds,null,seconds);group.updateMatrixWorld(true)};
 for(let second=18*3600;second<23*3600;second+=5) {
    step(second);
    const f=run.ferry.getTimetable().find(row=>row.id===ferry.name);
    const light=display(ferry);
    const mode=light.userData.mode;
    assert.equal(mode,!f.stop?'power-underway': f.active && f.scheduledSeconds-second<=120?'boarding':'berthed');
    assert.equal(light.geometry.attributes.position.count,mode==='power-underway'?4:mode==='boarding'?12:6);
    if(!before[mode])before[mode]={time:clock(second),status:f.status,stop:f.stop,emitters:light.geometry.attributes.position.count};
    if(berth.visible && berth.userData.navigation){
      const b=display(berth), state=berth.userData.navigation.status;
      assert.equal(b.userData.mode,state==='moored'?'berthed':'power-underway');
      if(!before['cargo-'+state])before['cargo-'+state]={time:clock(second),mode:b.userData.mode,emitters:b.geometry.attributes.position.count};
    }
 }
 ['power-underway','boarding','berthed','cargo-approaching','cargo-moored','cargo-departing'].forEach(k=>assert(before[k],k));
 const oldFerryGeometry={};
 step(18*3600+120);
 const heading=ferry.rotation.clone();
 ferry.position.set(0,0,0);
 ferry.rotation.set(0,0,0);
 ferry.updateMatrixWorld(true);
 const hull=ferry.children.find(o=>o.isMesh);
 const lampCoords=display(ferry).geometry.attributes.position;
 for(const [i,pos] of [0,1,2,3].map(i=>[i,new Vector3().fromBufferAttribute(lampCoords,i)])){
   const eye=[new Vector3(-180,9,-20),new Vector3(180,9,-20),new Vector3(0,9,180),new Vector3(0,9,-180)][i];
   const reach=pos.distanceTo(eye);
   const ray=new Raycaster(eye,pos.sub(eye).normalize(),0,reach-.006);
   oldFerryGeometry[['port','starboard','stern','mast'][i]]=ray.intersectObject(hull,false).length===0;
 }
 assert(Object.values(oldFerryGeometry).every(Boolean),JSON.stringify(oldFerryGeometry));
 ferry.rotation.copy(heading);
 const elapsed=[];
 for (const [id,name] of [['dongdu-cargo-water','maritime-east-harbour-cargo'],
   ['dongdu-passenger-water','maritime-dongdu-passenger'],['wuyuan-sailing-water','maritime-wuyuan-sail-1'],
   ['haitian-berthing','maritime-haitian-berth-16']]) {
  const definition=maritimeViews.find(v=>v.id===id);
  const camera=new PerspectiveCamera(definition.fov,16/9,.5,22000);
  camera.position.copy(definition.view);camera.lookAt(definition.x,definition.focusHeight,definition.z);camera.updateMatrixWorld();
  const node=byName(name), candidates=[];
  for(let minute=1100;minute<1350;minute++) {
   step(minute*60);
   if(!node.visible)continue;
   const distance=camera.position.distanceTo(node.position);
   const p=node.position.clone().project(camera);
   if(p.z>0&&p.z<1&&Math.abs(p.x)<.75&&Math.abs(p.y)<.75)candidates.push({time:clock(minute*60),distance:Math.round(distance),status:node.userData.navigation.status});
  }
  assert(candidates.length,id);
  const sorted=candidates.sort((a,b)=>a.distance-b.distance);
  elapsed.push({id,closest:sorted[0],atPreset:candidates.find(x=>x.time==='20:30:00')??null,berthed:sorted.find(x=>x.status==='moored')??null});
 }
 console.log(JSON.stringify({sample:'production maritime provider, software geometry, no WebGL',states:before, legacyFerryClearDirections:oldFerryGeometry,visibleAtEveningViews:elapsed},null,2));
}finally{await vite.close();}
