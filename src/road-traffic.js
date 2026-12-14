import * as THREE from 'three';
import { MeshBatch, box, cylinder } from './scenery-mesh.js';
import { busBody } from './hubin-transit.js';
import { roadCircuits } from './road-traffic-routes.js';
import { createRoadVehicleLights, roadLightRange } from './road-vehicle-lights.js';
import { createRoadModel } from './road-traffic-model.js';

import { sedanPool, vehicleMatrix } from './city-sedan.js';

// Two-digit amber route boxes remain legible in the follow camera.
function routeDisplay(batch,number) {
  const segments={'0':'abcdef','2':'abdeg','3':'abcdg','5':'acdfg','8':'abcdefg','9':'abcdfg'};
  const bars={a:[0,.30,.18,.032],b:[.10,.22,.034,.13],c:[.10,.07,.034,.13],
    d:[0,0,.18,.032],e:[-.10,.07,.034,.13],f:[-.10,.22,.034,.13],g:[0,.15,.18,.032]};
  for(const side of [1,-1]) {
    const face=side>0?5.42:-5.47;
    box(batch,face,0,.035,1.1,2.59,3.0,'#242d2c','#242d2c');
    for(const [i,n] of [...number].entries())for(const segment of segments[n]) {
      const [z,y,w,h]=bars[segment];
      box(batch,face+side*.023,side*(.15-i*.30-z),.023,w,2.64+y,2.64+y+h,'#ffd679','#ffd679');
    }
  }
}

function stopMarkers(group,material,roads) {
  const batch=new MeshBatch();
  for(const r of roads.filter(r=>r.number)) for(const stop of r.stops) {
    if(r.key==='hubin' && stop.name==='广电中心')continue;
    const p=r.path.sample(stop.s), offset=r.curb+2.35;
    const x=p.x-p.uz*offset,z=p.z+p.ux*offset,y=p.y;
    const corners=[];
    for(const [along,across] of [[-6.4,1.46],[6.4,1.46],[6.4,3.34],[-6.4,3.34]]) {
      const q=r.path.sample(stop.s+along), d=r.curb+across;
      corners.push([q.x-q.uz*d,q.y+.15,q.z+q.ux*d]);
    }
    batch.top(corners,'#bfb9a8');
    const [a,b]=corners;
    batch.face([a,b,[b[0],b[1]-.16,b[2]],[a[0],a[1]-.16,a[2]]],'#aaa99b');
    cylinder(batch,x,z,y-.4,y+3.05,.065,.065,'#878f87',8);
    box(batch,x,z,1,.14,y+1.7,y+2.98,'#427962','#8caa91',0,0,Math.atan2(p.uz,p.ux));
  }
  batch.finish(group,material,'地面公交 · 分向站牌');
}

export function createRoadTraffic(group,geo,material,darkness = { value: 0 }) {
  const roads=roadCircuits(geo), model=createRoadModel(roads);
  stopMarkers(group,material,roads);
  const batches={},dummy=new THREE.Object3D();
  const sedans = {car:sedanPool(group,material,160,'岛内道路车流'),taxi:sedanPool(group,material,8,'巡游出租',true)};
  for(const kind of ['29','30','58']) {
    const batch=new MeshBatch();
    busBody(batch,'#418984');routeDisplay(batch,kind);
    const template=batch.finish(group,material,kind);
    template.removeFromParent();
    const pool=new THREE.InstancedMesh(template.geometry,material,8);
    pool.name=kind+'路常规公交';
    pool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pool.frustumCulled=false;
    pool.count=0;
    group.add(pool);
    batches[kind]=pool;
  }
  const vehicleLights = createRoadVehicleLights(group,darkness);
  const colors=['#ffffff','#efe1d5','#9caeb8','#b6c2a1','#dfbaab'];
  const tint=new THREE.Color();
  let visible=[];
  function update(seconds,eye,commuters = []) {
    model.update(seconds);
    visible=[];
    for(const pool of Object.values(sedans))pool.begin();
    for(const mesh of Object.values(batches)) mesh.count=0;
    const traffic = model.getAll();
    vehicleLights.begin(traffic.length+commuters.length);
    dummy.scale.set(1,1,1);
    for(const vehicle of traffic) {
      const {mode,x,z}=vehicle;
      const horizontal=eye ? (eye.x-x)**2+(eye.z-z)**2 : 0;
      if(horizontal>roadLightRange**2)continue;
      vehicleMatrix(dummy,vehicle);
      vehicleLights.add(vehicle,dummy.matrix,eye);
      if(horizontal>(mode==='car'?2500:4500)**2) continue;
      visible.push(vehicle);
      if(mode==='bus'){
        const mesh=batches[vehicle.lineNumber];
        mesh.setMatrixAt(mesh.count++,dummy.matrix);
      }else{
        const color=mode==='car'?tint.set(colors[Number(vehicle.id.slice(-2))%colors.length]):null;
        sedans[mode].add(dummy.matrix,eye,color);
      }
    }
    for(const car of commuters) {
      // Match the sedan transform in commute-traffic, also beyond its mesh radius.
      vehicleMatrix(dummy,car,.016,car.length/4.55);
      vehicleLights.add(car,dummy.matrix,eye);
    }
    vehicleLights.finish();
    for(const pool of Object.values(sedans))pool.finish();
    for(const mesh of Object.values(batches)) {
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    }
  }
  return {...model,update,getVisibleVehicles:()=>visible};
}
