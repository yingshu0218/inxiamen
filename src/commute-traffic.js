import * as THREE from 'three';
import { sedanPool, vehicleMatrix } from './city-sedan.js';
import { roadLightRange } from './road-vehicle-lights.js';
import { projectedPixels } from './streaming/distance.js';
import { createCommuteModel, makeCommuteSections, maxLaneCars } from './commute-model.js';

const colors=['#e9dcd2','#a3adba','#eeeeea','#b4c1a9','#cdb6ab','#a3aab2'].map(value=>new THREE.Color(value));
// Keep all four Xianyue lanes in the shared instance pool even at saturation.
const budget=4*maxLaneCars, baseRange=2450;
const baseProjection=projectedPixels(1.8,baseRange,55,900);

export function createCommuteTraffic(group,geo,roads,material) {
  const model=createCommuteModel(makeCommuteSections(roads,geo));
  const pool=sedanPool(group,material,budget,'桥头与干道通勤车流');
  const dummy=new THREE.Object3D();
  let visible=[], drawRange=baseRange;
  function updateView(camera,heightPx) {
    if(!camera.isPerspectiveCamera || !heightPx)return;
    const scale=projectedPixels(1.8,baseRange,camera.fov,heightPx)/baseProjection;
    drawRange=baseRange*THREE.MathUtils.clamp(scale,.65,1.4);
  }
  function update(seconds,date,eye) {
    model.update(seconds,date);
    // One pool serves all crossings. Movement exists outside the mesh radius
    // so following a different target never changes queue formation.
    const range2=drawRange*drawRange;
    // Both the lamp shader and the instance pool already exclude vehicles
    // beyond this 3D radius. Do not construct remote poses for either.
    const lightRows=model.getVehicles(eye,roadLightRange,true);
    const candidates=lightRows.filter(car=>
      !eye || (car.x-eye.x)**2+(car.z-eye.z)**2+(car.altitude-eye.y)**2<range2);
    if(eye && candidates.length>budget) {
      const distance=car=>(car.x-eye.x)**2+(car.z-eye.z)**2;
      candidates.sort((a,b)=>distance(a)-distance(b));
    }
    visible=candidates.slice(0,budget);
    pool.begin();
    for(const car of visible) {
      const serial=car.serial;
      pool.add(vehicleMatrix(dummy,car,.016,car.length/4.55),eye,colors[serial%colors.length]);
    }
    pool.finish();
    return lightRows;
  }
  return {...model,update,updateView,getVisibleVehicles:()=>visible,bodyBudget:budget};
}
