import { localFrame, paveFootprint, rect } from './landmark-forms.js';
import { islandWays, roadLaneOffset } from './island-road-surface.js';
import { measuredPath, ribbon } from './measured-path.js';
import { pavementHeightAt, registerPavement } from './road-pavement.js';
import { inRing, litSurface, MeshBatch, prism } from './scenery-mesh.js';

// Kerb returns mapped from the August 2025 aerial, with the east approach
// adjusted for the three separate approach lanes reported in March 2026.
const junction = [
  [4309.1,-412.7],[4321.7,-414.2],[4330.3,-421],[4334.4,-431.4],[4337,-438.2],
  [4374,-429.4],[4372,-422],[4377,-414],[4381.6,-409.1],[4395,-404.2],
  [4406.3,-400.7],[4402.8,-380.5],[4392,-383.9],[4383.8,-380.5],[4373.8,-371.2],
  [4369.7,-361.5],[4326.9,-371.6],[4327.3,-382],[4319.1,-390.3],[4308.7,-393.3],
];

export function insideQianpuJunction(x,z) {
  return x>4308 && x<4407 && z>-439 && z<-361 && inRing(x,z,junction);
}

const eastWay = islandWays.find(way=>way.id===1353914881);
const westWay = islandWays.find(way=>way.id===152284667);
const eastArm = measuredPath(eastWay.points);
const westArm = measuredPath(westWay.points.toReversed());
function armFrame(arm, station) {
  const {x,z,ux,uz} = arm.sample(station);
  return localFrame([x,z],Math.atan2(uz,ux));
}

export function addQianpuJunction(parent, geo, material, occupied) {
  const asphalt=new MeshBatch();
  const asphaltY=(x,z)=>geo.roadTerrainAt(x,z)+.33;
  paveFootprint(asphalt,junction,asphaltY,'#717775',3,litSurface.streetAsphalt);
  const mesh=asphalt.finish(parent,material,'滨海街巷 前埔路口');
  mesh.receiveShadow=true;
  const {attributes,index}=mesh.geometry;
  mesh.userData.drivable="all";
  registerPavement(geo,attributes.position.array,index.array,()=>true);
  // Exclude planted crowns from the open intersection without covering either median.
  for(let i=0;i<index.count;i+=3){
    const corners=[0,1,2].map(j=>{
      const vertex=index.array[i+j], p=attributes.position;
      return [p.getX(vertex),p.getY(vertex),p.getZ(vertex)];
    });
    occupied([...corners,corners[2]]);
  }

  const paint=new MeshBatch();
  const surfaceY=(x,z)=>{
    const nominal=geo.roadTerrainAt(x,z)+.39;
    return pavementHeightAt(geo,x,z,nominal)??nominal;
  };
  const paintY=(x,z)=>surfaceY(x,z)+.044;
  const stripe=(ring,color='#dadbd2')=>paveFootprint(paint,ring,paintY,color,0,0);
  function crossing(frame, min, max) {
    for(let side=min+.45;side<max-.4;side+=.95)
      stripe(rect(frame,0,side,4.6,.43));
  }
  crossing(armFrame(westArm,28),-10.1,10.1);
  crossing(armFrame(eastArm,40),-10.1,10.1);
  crossing(localFrame([4360,-428],-1.31),-4.1,6.3);
  crossing(localFrame([4360,-428],-1.31),-16.4,-6.8);
  crossing(localFrame([4342,-373],1.82),-3.9,6.5);
  crossing(localFrame([4342,-373],1.82),-16.1,-6.6);

  const arrows = [
    [[2.6,-.19],[.25,-.19],[.25,-.93],[-1.48,-.93],[-1.48,-1.45],[-2.84,-.77],[-1.48,-.11],[-1.48,-.57],
      [-.16,-.57],[-.16,.19],[2.6,.19]],
    [[2.6,-.18],[-.86,-.18],[-.86,-.60],[-2.45,0],[-.86,.60],[-.86,.18],[2.6,.18]],
    [[2.6,.19],[.25,.19],[.25,.93],[-1.48,.93],[-1.48,1.45],[-2.84,.77],[-1.48,.11],[-1.48,.57],
      [-.16,.57],[-.16,-.19],[2.6,-.19]],
  ];
  const laneWidth=(eastWay.width-1)/(eastWay.lanes[0]+eastWay.lanes[1]);
  for(const [lane,arrow] of arrows.entries()){
    const offset=-roadLaneOffset(eastWay,lane), frame=armFrame(eastArm,56);
    stripe(arrow.map(([u,v])=>frame(u,offset+v)));
    stripe(rect(armFrame(eastArm,lane===0?46.8:46),0,offset,.38,laneWidth-.12));
  }
  const bikeKerb=measuredPath([[4376,-413],[4384,-407],[4395,-403.5],[4403,-402.2],[4417,-397.7]]);
  ribbon(paint,bikeKerb.sections(2.5),-2.0,0,(x,z)=>surfaceY(x,z)+.094,'#9b524d');
  ribbon(paint,bikeKerb.sections(2.5),-2.34,-2,(x,z)=>surfaceY(x,z)+.135,'#b4ac98');

  // Tapered ends of the two planted Qianpu medians remain outside pedestrian crossings.
  for(const ring of [
    [[4360.3,-440],[4360.5,-444.8],[4366.8,-467],[4371.4,-465.6],[4365.2,-443.9]],
    [[4341.8,-359.7],[4342.4,-365.2],[4338,-361.7],[4331.3,-338.3],[4336,-337.2]],
  ]){
    const bed=ring.map(([x,z])=>[x,geo.roadTerrainAt(x,z)+.58,z]);
    paint.top(bed,'#7c8060');
    for(let i=0;i<bed.length;i++){
      const a=bed[i],b=bed[(i+1)%bed.length];
      paint.face([a,b,[b[0],b[1]-.21,b[2]],[a[0],a[1]-.21,a[2]]],'#a6aa9b');
    }
  }
  paint.finish(parent,material,'滨海街巷 前埔路口标线').receiveShadow=true;
}

export function addGuanriMedianOpening(parent,geo,material) {
  // Connect the actual left-turn slot to the southbound through lanes.
  // The old landmark patch crossed the landscaped splitter further east.
  const ring=[[4580.5,-1457],[4599.7,-1452.8],[4602,-1445],
    [4593,-1444],[4589,-1440],[4581.3,-1441]];
  const asphalt=new MeshBatch();
  const level=(x,z)=>geo.roadTerrainAt(x,z)+.32;
  paveFootprint(asphalt,ring,level,'#707672',2,litSurface.streetAsphalt);
  const mesh=asphalt.finish(parent,material,'滨海街巷 金山路左转开口');
  mesh.receiveShadow=true;
  const {attributes,index}=mesh.geometry;
  mesh.userData.drivable="all";
  registerPavement(geo,attributes.position.array,index.array,()=>true);
}
