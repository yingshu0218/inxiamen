import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {cameraLink,decodeCamera,encodeCamera} from '../src/camera-link.js';
import {FreeCamera} from '../src/free-camera.js';
import {districtSigns} from '../src/old-town-signs.js';
import {Vector3} from 'three';
import {MeshBatch} from '../src/scenery-mesh.js';

const free=new FreeCamera();
for (const tilt of [-1.52,0,1.47]) {
  free.goTo({position:new Vector3(-234.5451,37.1234,867),heading:49.55552,tilt,roll:.12,fov:57.33});
  free.zoom(38);
  const url=cameraLink('http://127.0.0.1/?tour=panorama&view=west&still=1&time=night&streamStats&map=city&sky=dawn',free,'test');
  const pose=decodeCamera(url.searchParams.get('cam'));
  assert.ok(pose.position.distanceTo(free.position)<.001);
  assert.ok(Math.abs(Math.cos(free.heading)-Math.cos(pose.heading))<1e-6);
  assert.equal(pose.tilt,tilt);
  assert.ok(Math.abs(pose.fov-free.fov)<1e-6);
  free.goTo(pose);
  assert.equal(encodeCamera(free),url.searchParams.get('cam'));
  assert.deepEqual([...url.searchParams.keys()],['tour','time','streamStats','place','cam']);
}
for(const text of ['',null,'0,0,0,0,0,0,NaN','0,,0,0,0,0,55','0,0,0,0,0,0,180','0,0,0,0,0,0','49000,0,0,0,0,0,50','0,1,1,0,2,0,55','0,1,1,0,0,0,1e99'])assert.equal(decodeCamera(text),undefined);
const vite=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'});
try {
  const {buildTalentCenter}=await vite.ssrLoadModule('/src/talent-center/scenery.js');
  const {talentPortals,talentBus,talentTowers,talentBlocks}=await vite.ssrLoadModule('/src/talent-center/layout.js');
  const signs=[];
  buildTalentCenter(new MeshBatch(),{heightAt:()=>8,roadTerrainAt:()=>8},{add(){}},{add(){}},signs);
  const luminance=color=>color.match(/\w\w/g).reduce((sum,c,i)=>sum+[.2126,.7152,.0722][i]*(((parseInt(c,16)/255)+.055)/1.055)**2.4,0);
  assert.equal(signs.length,9);
  const report=signs.map(({label,a,b},i)=>{
    const [,bg,ink]=districtSigns.find(([name])=>name===label);
    const contrast=(luminance(ink)+.05)/(luminance(bg)+.05);
    const center=i<2?talentBlocks[i].rings[0].reduce(([x,z],[u,v])=>[x+u/4,z+v/4],[0,0]):[...talentTowers,...talentPortals,talentBus][i-2].center;
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const outward=((a[1]-center[1])*dx-(a[0]-center[0])*dz)/Math.hypot(dx,dz);
    assert.ok(contrast>=7 && outward>0,label);
    return {label,bg,ink,contrast:+contrast.toFixed(2),outward:+outward.toFixed(2)};
  });
  console.log(JSON.stringify({roundTrips:3,rejected:9,signs:report},null,2));
}finally{await vite.close();}
