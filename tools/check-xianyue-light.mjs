import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';
import {execFileSync} from 'node:child_process';
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,scenery,scene,three}=world;
try{
  const c=new three.PerspectiveCamera(50,16/9,.2,82000);
  scene.add(geo.group); const hits=[],fixtures=[],r=new three.Raycaster();
  for(const [x,y,z,hdg] of [[3965,26,-2870,-2.189],[4671,25,-3214,1.2]]){
    c.position.set(x,y,z);
    c.rotation.set(-.165,-hdg,0,'YXZ');
    let t=0;
    do{
      scenery.streaming.update(1/60,c,c.position,540,geo.roadTerrainAt(x,z));
      await new Promise(f=>setImmediate(f));
    }while(scenery.streaming.busy&&t++<6000);
    scene.updateMatrixWorld();c.updateMatrixWorld();
    const meshes=[];
    scene.traverseVisible(o=>{
      if(o.isMesh && !o.isInstancedMesh && o.geometry?.attributes.position && !o.isSkinnedMesh)meshes.push(o);
      if(!o.isPoints || !o.geometry.attributes.lampProfile)return;
      const {position:p,lampProfile:prof}=o.geometry.attributes;
      for(let i=0;i<p.count;i++){
        const a=p.getX(i),b=p.getZ(i);
        if(Math.hypot(a-x,b-z)<125)fixtures.push({x:a,y:p.getY(i),z:b,lift:p.getY(i)-geo.roadTerrainAt(a,b),gain:prof.getZ(i)});
      }
    });
    const roads=meshes.filter(o=>o.userData.drivable==='street');
    for(const f of fixtures)if(f.arm==null){
      r.set(new three.Vector3(f.x,f.y+.31,f.z),new three.Vector3(0,-1,0));
      r.far=.33;
      const arm=r.intersectObjects(roads,false)[0];
      f.arm=arm?+(arm.point.y-f.y).toFixed(2):false;
    }
    for(const u of [65,210,345,475,600,710,825,939]){
      const v=346;
      r.setFromCamera(new three.Vector2(u/480-1,1-v/270),c);r.far=140;
      const hit=r.intersectObjects(meshes,false)[0];
      if(!hit)continue;
      const {x:a,y:h,z:b}=hit.point;
      hits.push({pose:x,u,v,mesh:hit.object.name,kind:hit.object.geometry.attributes.surfaceData?.getX(hit.face.a),x:a,y:h,z:b,
         distance:hit.distance,terrain:h-geo.roadTerrainAt(a,b)});
    }
  }
  const pixels=JSON.parse(execFileSync('python3',['-c',`import sys,json
from PIL import Image
im=Image.open('public/scenery/night-lights.webp')
print(json.dumps([im.getpixel((int((h['x']/38000+.5)*im.width),int((h['z']/32000+.5)*im.height))) for h in json.load(sys.stdin)]))`],{input:JSON.stringify(hits)}));
  for(let i=0;i<hits.length;i++)hits[i].night=pixels[i];
  const ground=hits.filter(h=>h.mesh==='厦门本岛山地与平原');
  const range=Math.max(...ground.map(h=>h.distance));
  const stats={ground:ground.length,range,rasterR:ground.map(h=>h.night[0]),bulbs:fixtures.length,
    supported:fixtures.filter(f=>f.arm>0 && f.arm<.29 && f.gain>0).length};
  console.log(JSON.stringify({stats,hits,fixtures},null,2));
  assert.equal(ground.length,7);
  assert(range<220);
  assert.equal(stats.supported,stats.bulbs);
  assert(stats.bulbs>30);
}finally{await world.close();}
