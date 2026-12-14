import assert from 'node:assert/strict';
import { MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { createVesselFactory, vesselProfiles } from '../src/maritime-vessels.js';
import { vesselLightPlan, vesselLightSectors } from '../src/vessel-navigation-lights.js';

const radians=Math.PI/180;
const material=new MeshBasicMaterial();
const factory=createVesselFactory(material);
assert.equal(createVesselFactory(material),factory);
const expected={
  cargo:[['port','starboard','mast-fore','mast-aft'],['starboard','mast-fore','mast-aft'],['stern'],['port','mast-fore','mast-aft']],
  passenger:[['port','starboard','mast-fore'],['starboard','mast-fore'],['stern'],['port','mast-fore']],
  sailboat:[['port','starboard'],['starboard'],['stern'],['port']],
};
const bearings=[0,90,180,-90];
const angularDistance=(bearing,centre)=>Math.abs((bearing-centre+540)%360-180);
const inSector=(light,bearing)=> {
  const [centre,halfWidth]=vesselLightSectors[light.sector];
  return angularDistance(bearing,centre) <= halfWidth+.001;
};
function lampsSeen(ship, lights, worldBearing, distance, detail) {
  factory.setDetail(ship,detail);
  ship.updateMatrixWorld(true);
  const hull=ship.children[0].levels.find(l=>l.object.visible).object;
  const rise=distance*Math.tan(3*radians);
  const eye=new Vector3(distance*Math.sin(worldBearing*radians),rise,-distance*Math.cos(worldBearing*radians));
  const local=ship.worldToLocal(eye.clone());
  const bearing=Math.atan2(local.x,-local.z)/radians;
  return lights.filter(light=>inSector(light,bearing)).filter(light=>{
    const at=ship.localToWorld(new Vector3(...light.at));
    const reach=at.distanceTo(eye);
    const ray=new Raycaster(eye,at.sub(eye).normalize(),0,reach-.006);
    return ray.intersectObject(hull,false).length===0;
  }).map(light=>light.name);
}
function assertSet(a,b,message) {
  assert.deepEqual([...a].sort(),[...b].sort(),message);
}
const results={};
for (const [type,variants] of Object.entries(vesselProfiles)) {
  results[type]=variants.map((model,variant)=>{
    const ship=factory.create(type,{variant}), twin=factory.create(type,{variant});
    const mode=type==='sailboat'?'sail-underway':'power-underway';
    const lights=vesselLightPlan(ship.userData.vessel,mode);
    factory.setLighting(ship,{mode,darkness:1});
    factory.setLighting(twin,{mode,darkness:1});
    const display=ship.children[1];
    assert(display.isPoints && display.visible);
    assert.equal(display.material,twin.children[1].material);
    assert.equal(display.geometry,twin.children[1].geometry);
    assert.equal(display.geometry.attributes.position.count,lights.length);
    assert.equal(display.material.depthTest,true);
    assert.equal(display.material.depthWrite,false);
    const distances=[['near',Math.max(model.length*2.4,22)],['far',model.farAt*1.05]];
    const views={};
    for(const [detail,distance] of distances) {
      for(const yaw of [0,180]) {
        ship.rotation.y=yaw*radians;
        const observations=bearings.map((angle,i)=>{
          const seen=lampsSeen(ship,lights,angle,distance,detail);
          assertSet(seen,expected[type][(i+yaw/90)%4],type+' '+variant+' '+detail+' '+yaw+' '+angle);
          return seen;
        });
        views[detail+'Yaw'+yaw]={distance:Math.round(distance),observations};
      }
    }
    const anchor=vesselLightPlan(ship.userData.vessel,'anchored');
    const berth=vesselLightPlan(ship.userData.vessel,'berthed');
    const board=vesselLightPlan(ship.userData.vessel,'boarding');
    const navGeometry=display.geometry;
    factory.setLighting(ship,{mode:'anchored',darkness:1});
    assert.notEqual(display.geometry,navGeometry);
    const white=anchor.filter(l=>l.color==='white');
    assert.equal(white.length,type==='cargo'?2:1);
    assert(white.every(l=>l.sector==='all'));
    assert(bearings.every(angle=>lampsSeen(ship,white,angle,model.farAt*1.05,'far').length>0));
    if(type==='cargo') {
      assert(white[0].at[1]-white[1].at[1]>=4.5);
      assert(anchor.some(l=>l.color==='work'));
      assert.equal(berth.length,4);
      for(const detail of ['near','far'])for(const bearing of [90,-90]){
        ship.rotation.set(0,0,0);ship.updateMatrixWorld(true);
        assert.equal(lampsSeen(ship,berth,bearing,300,detail).length,2);
      }
    }
    assert(berth.every(l=>l.color==='cabin') && board.every(l=>l.color==='cabin'));
    assert.equal(board.length,type==='passenger'?12:0);
    factory.setLighting(ship,{mode:'boarding',darkness:1});
    assert.equal(display.visible,type==='passenger');
    factory.setLighting(ship,{mode,darkness:0});
    assert.equal(display.geometry,navGeometry);
    assert.equal(display.visible,false);
    factory.setLighting(ship,{mode,darkness:1});
    assert.equal(ship.children.length,2);
    if(type==='sailboat') assert.equal(vesselLightPlan(ship.userData.vessel,'power-underway').length,4);
    return {variant,horizontalBearings:bearings,views,darkAnchorWhiteLights:white.length,
      anchorWorkLights:anchor.length-white.length,berthLamps:berth.length,boardingLamps:board.length};
  });
}
assert.deepEqual(vesselLightSectors.port,[-56.25,56.25]);
assert.deepEqual(vesselLightSectors.starboard,[56.25,56.25]);
assert.deepEqual(vesselLightSectors.mast,[0,112.5]);
assert.deepEqual(vesselLightSectors.stern,[180,67.5]);
console.log(JSON.stringify(results,null,2));
