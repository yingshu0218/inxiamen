import { fitWheelPlane } from './road-pavement.js';
import * as THREE from 'three';
import { sedanPool, vehicleMatrix } from './city-sedan.js';
import { createRoadVehicleLights } from './road-vehicle-lights.js';

const perRoad=24;
const colors=['#e2d9bc','#68777a','#b28267','#c3bca8','#73928f'].map(c=>new THREE.Color(c));

// Keep two adjacent metre stations per actor. Road geometry is static, so
// consecutive display frames can interpolate the same measured wheel planes.
function lanePose(road,car,station) {
  const pose=car.samples[station%2];
  if(pose.station===station)return pose;
  pose.station=station;
  const t=station/road.length;
  const ahead=car.sign*.65/road.length, left=Math.max(0,Math.min(1,t-ahead)),right=Math.max(0,Math.min(1,t+ahead));
  if(road.lanePoint){
    const p=road.lanePoint(t,car.lateral);
    const a=road.lanePoint(left,car.lateral), b=road.lanePoint(right,car.lateral);
    pose.x=p.x;pose.z=p.z;
    pose.heading=Math.atan2(b.x-a.x,a.z-b.z);
    if(fitWheelPlane(pose,road.floorAt))return pose;
  }
  const at=t=>road.at(road.step(t),car.lateral,0);
  const a=at(left),b=at(right);
  [pose.x,pose.altitude,pose.z]=at(t);
  pose.heading=Math.atan2(b[0]-a[0],a[2]-b[2]);
  pose.pitch=Math.atan2(b[1]-a[1],Math.hypot(b[0]-a[0],b[2]-a[2]));
  pose.roll=0;
  return pose;
}

function positionOnLane(road,car,distance) {
  const index=Math.floor(distance), t=distance-index;
  const a=lanePose(road,car,index), b=lanePose(road,car,index+1);
  car.x=a.x+(b.x-a.x)*t;car.z=a.z+(b.z-a.z)*t;
  car.altitude=a.altitude+(b.altitude-a.altitude)*t;
  car.pitch=a.pitch+(b.pitch-a.pitch)*t;
  car.roll=a.roll+(b.roll-a.roll)*t;
  let turn=b.heading-a.heading;
  if(turn>Math.PI)turn-=2*Math.PI;
  if(turn< -Math.PI)turn+=2*Math.PI;
  car.heading=a.heading+turn*t;
}

export function createLandmarkRoadTraffic(parent,roads,darkness,random) {
  if(!roads.length)return ()=>{};
  // Screen-door coverage avoids transparent-body sorting at open segment ends.
  const bodyMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72});
  bodyMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float instanceCoverage; varying float coverage;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncoverage=instanceCoverage;');
    shader.fragmentShader='varying float coverage;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',
      '#include <alphatest_fragment>\nif(coverage < 1. && coverage <= fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))) discard;');
  };
  const lamps=new THREE.Group();
  lamps.name='地标道路 · 灯光';
  parent.add(lamps);
  const lights=createRoadVehicleLights(lamps,darkness);
  const streams=roads.map((road,index)=>{
    const name=road.name??(road.surfaceStreet?'鹭江道双向车流':'桥上车流');
    const pool=sedanPool(parent,bodyMaterial,perRoad,name,false,true);
    pool.shell.userData.vehicleIds=[];
    const origin=random();
    const cars=Array.from({length:perRoad},(_,i)=>{
      const sign=i%2===0?1:-1;
      const lane=road.carOffsets?.[Math.floor(i/2)%road.carOffsets.length]??(i%3===0?6.5:2.6);
      const lateral=(road.carCenter??0)+sign*lane;
      return {samples:[{lateral},{lateral}],slot:'landmark:'+index+':'+i,mode:'car',sign,lateral,
        speed:10.5+Math.min(3,lane*.24),brake:0,color:colors[i%colors.length],
        phase:origin+(Math.floor(i/2)+.52*(i%2)+.28*random())/(perRoad/2)};
    });
    return {road,cars,pool};
  });
  const dummy=new THREE.Object3D();
  return (seconds,eye)=>{
    lights.begin(perRoad*roads.length);
    for(const {road,cars,pool} of streams){
      pool.begin();
      const ids=pool.shell.userData.vehicleIds;
      ids.length=0;
      for(const car of cars) {
        const progress=car.phase+seconds*car.speed*car.sign/road.length;
        const t=progress-Math.floor(progress);
        const endDistance=Math.min(t,1-t)*road.length;
        if(endDistance<=12)continue;
        const generation=Math.floor(progress);
        if(car.generation!==generation){
          car.generation=generation;
          car.id=car.slot+':'+generation;
        }
        car.coverage=THREE.MathUtils.smoothstep(endDistance,12,24);
        positionOnLane(road,car,t*road.length);
        const distance=eye?Math.hypot(car.x-eye.x,car.altitude-(eye.y??car.altitude),car.z-eye.z):0;
        if(distance>=8200)continue;
        const matrix=vehicleMatrix(dummy,car);
        if(distance<4800){
          ids.push(car.id);
          pool.add(matrix,eye,car.color,car.coverage);
        }
        lights.add(car,matrix,eye);
      }
      pool.finish();
    }
    lights.finish();
  };
}
