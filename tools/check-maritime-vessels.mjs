import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { createVesselFactory, vesselForward, vesselProfiles, vesselWaterline } from '../src/maritime-vessels.js';

const material=new MeshStandardMaterial({vertexColors:true});
const factory=createVesselFactory(material);
const tolerance=.001;
const close=(a,b)=>assert(Math.abs(a-b)<tolerance,`${a} != ${b}`);
assert.deepEqual(vesselForward,[0,0,-1]);
assert.equal(vesselWaterline,0);

const checks={};
for (const [type,variants] of Object.entries(vesselProfiles)) {
  checks[type]=variants.map(({length,beam,draft,height,farAt},variant)=>{
    const ship=factory.create(type,{variant}), twin=factory.create(type,{variant,lod:'far'});
    const [lod,twinLod]=[ship.children[0],twin.children[0]];
    const geometries=lod.levels.map(({object},i)=>{
      assert.equal(object.material,material);
      const g=object.geometry;
      assert.equal(g,twinLod.levels[i].object.geometry);
      g.computeBoundingBox();
      const p=g.attributes.position.array;
      const n=g.attributes.normal.array;
      assert(p.every(Number.isFinite) && n.every(Number.isFinite));
      assert(g.index.array.every(v=>v>=0 && v<g.attributes.position.count));
      const {min,max}=g.boundingBox;
      close(min.z,-length/2);close(max.z,length/2);
      close(min.y,-draft);close(max.y,height);
      assert(max.x-min.x>=beam*.90 && max.x-min.x<beam*1.12);
      // The mast/bridge, waterline and full-length hull survive the far cut.
      assert(p.some((value,i)=>i%3===1 && value===0));
      return g.index.count/3;
    });
    const [near,far]=geometries;
    assert(far/near<.30);
    const visible=()=>lod.levels.map(level=>level.object.visible);
    factory.setDetail(ship,'far');assert.deepEqual(visible(),[false,true]);assert.equal(lod.autoUpdate,false);
    factory.setDetail(ship,'near');assert.deepEqual(visible(),[true,false]);
    factory.setDetail(ship,'auto');assert.equal(lod.autoUpdate,true);
    const scene=new Group();scene.add(ship,twin);
    const camera=new PerspectiveCamera();
    camera.position.z=farAt+1;camera.updateMatrixWorld();
    lod.update(camera);assert.deepEqual(visible(),[false,true]);
    camera.position.z=farAt*.95;camera.updateMatrixWorld();
    lod.update(camera);assert.deepEqual(visible(),[false,true]);
    camera.position.z=farAt*.85;camera.updateMatrixWorld();
    lod.update(camera);assert.deepEqual(visible(),[true,false]);
    ship.rotation.y=-Math.PI/2;
    const bow=new Vector3(...vesselForward).applyEuler(ship.rotation);
    close(bow.x,1);close(bow.z,0);
    return {variant,length,beam,draft,height,farAt,nearTriangles:near,farTriangles:far,
      reductionPercent:Math.round((1-far/near)*100),visibleHullMeshes:1,sharedGeometry:true};
  });
}
assert.throws(()=>factory.create('cruise'),RangeError);
assert.throws(()=>factory.create('cargo',{variant:2}),RangeError);
assert.throws(()=>factory.setDetail(new Group()),RangeError);
console.log(JSON.stringify(checks,null,2));
