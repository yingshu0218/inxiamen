import {openWorld} from './streaming-headless-world.mjs';
import {regionalTerrain} from '../src/regional-terrain.js';
import assert from 'node:assert/strict';
const {geo,load,scene,close}=await openWorld(process.cwd(),false,{packed:process.argv.includes('--packed')});
try{
  const {loadArrivalTerrain}=await load('src/arrival-terrain.js');
  const controller=regionalTerrain(geo,scene,()=>{},()=>loadArrivalTerrain(geo));
  const home={x:0,y:100,z:0};
  controller.update(home,true,false,true,0);
  assert.equal(controller.stats().loads,0);
  const a=controller.ensure(),b=controller.ensure();
  assert.equal(a,b);
  const terrain=await a;
  const {geometry:g}=terrain, {bounds}=geo;
  const regional=terrain.userData.geography;
  const pos=g.attributes.position, indices=g.index.array;
  const rim=new Set(),counts=[0,0,0,0];
  let maxError=0,probes=0,maxFloorError=0,baseBytes=0;
  geo.group.traverse(obj=>{
    if(!obj.geometry)return;
    const g=obj.geometry;
    baseBytes+=g.index.array.byteLength;
    for(const a of Object.values(g.attributes))baseBytes+=a.array.byteLength;
    assert(!g.attributes.uv);
  });
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i);
    const sides=[x===bounds.xmin,x===bounds.xmax,z===bounds.zmin,z===bounds.zmax];
    if(x>=bounds.xmin&&x<=bounds.xmax&&z>=bounds.zmin&&z<=bounds.zmax){
      assert(sides.some(Boolean));
      rim.add(x+','+z);
      sides.forEach((v,j)=>{if(v)counts[j]++;});
      maxError=Math.max(maxError,Math.abs(y-geo.rimHeightAt(x,z)));
    }
  }
  assert.deepEqual(counts,[641,641,761,761]);
  assert.equal(rim.size,2800);
  assert(maxError<.0001);
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const x=pos.getX(a),z=pos.getZ(a);
    const u=pos.getX(b)-x,v=pos.getZ(b)-z,p=pos.getX(c)-x,q=pos.getZ(c)-z;
    assert(u*q-v*p<0);
    const cx=x+(u+p)/3,cz=z+(v+q)/3;
    assert(cx<=bounds.xmin||cz<=bounds.zmin||cx>=bounds.xmax||cz>=bounds.zmax);
    const y=Math.max(0,(pos.getY(a)+pos.getY(b)+pos.getY(c))/3);
    maxFloorError=Math.max(maxFloorError,Math.abs(y-regional.heightAt(cx,cz)));
    probes++;
  }
  assert(maxFloorError<.0001);
  const loaded=controller.stats();
  controller.update(home,true,false,true,1);
  assert(!controller.stats().visible);
  controller.update({...home,y:2000},true,false,true,3000);
  assert(controller.stats().visible);
  controller.update(home,false,true,false,4000);
  assert.equal(controller.stats().loads,1);
  controller.update(home,true,false,true,5000);
  controller.update(home,true,false,true,13001);
  assert.equal(controller.stats().unloads,1);
  assert.equal(controller.region,geo);
  controller.dispose();
  const stale=regionalTerrain(geo,scene,()=>{},async()=>terrain);
  const late=stale.ensure();
  stale.clear();
  await late;
  assert.equal(stale.stats().visible,false);
  assert.equal(stale.stats().unloads,1);
  console.log(JSON.stringify({baseBytes,loaded,unloaded:controller.stats(),counts,rim:rim.size,maxError,probes,maxFloorError},null,2));
}finally{await close();}
