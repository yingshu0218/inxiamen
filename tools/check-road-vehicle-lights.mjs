import assert from 'node:assert/strict';
import { Group, MathUtils, MeshBasicMaterial, Object3D } from 'three';
import { createServer } from 'vite';
import { astronomyDay, sampleCelestialTime } from '../src/celestial-clock.js';
import { createRoadVehicleLights, vehicleBrake } from '../src/road-vehicle-lights.js';

const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
try {
  const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  const {createRoadTraffic}=await vite.ssrLoadModule('/src/road-traffic.js');
  const geo=loadMainlandRoadGeography();
  const day=astronomyDay(new Date('2026-11-27T12:00:00+08:00'));
  const darkness={value:0}, group=new Group();
  const traffic=createRoadTraffic(group,geo,new MeshBasicMaterial(),darkness);
  const dots=group.children.find(o=>o.isPoints && o.name==='道路车辆 · 前灯与尾灯');
  assert.ok(dots);
  assert.equal(group.children.filter(o=>o.isPoints).length,1);
  assert.equal(dots.material.uniforms.dusk,darkness);
  assert.equal(dots.material.depthTest,true);
  for(const probe of ['position','beam','share']) assert.ok(dots.geometry.attributes[probe]);

  const [x,z]=[675,76];
  const eyes={ near:{x,y:55,z:z+75}, far:{x,y:650,z:z+340}, beyondMesh:{x,y:600,z:z+4900} };
  const rows=[];
  for(const [label,minute] of [['noon',720],['blue',day.sunset+13],['rush',1095],['night',1230]]) {
    const sun=sampleCelestialTime(day,minute).sun.direction;
    darkness.value=1-MathUtils.smoothstep(sun.y,-.12,.045);
    const nearRows=[];
    for(const seconds of [13,24,37,49]) {
      for(const [view,eye] of Object.entries(eyes)){
        traffic.update(minute*60+seconds,eye);
        const pts=dots.geometry.attributes.position, beam=dots.geometry.attributes.beam;
        const amounts=dots.geometry.attributes.share;
        let at=0, minY=Infinity, rearPoints=0, brakingVehicles=0;
        const local=[];
        const all=traffic.getAll();
        for(const vehicle of all){
          const distance=Math.hypot(eye.x-vehicle.x,eye.y-vehicle.altitude,eye.z-vehicle.z);
          if(distance>=8200) continue;
          // Each view returns from a far view before the next near pass.
          const count=distance<460 ? 4 : 2;
          const rear=at+count/2;
          for(let i=at;i<at+count;i++) {
            assert.ok(Math.abs(pts.getY(i)-vehicle.altitude)<4);
            minY=Math.min(minY,pts.getY(i)-vehicle.altitude);
            assert.equal(beam.getZ(i),Number(i>=rear));
            const sign=i>=rear?-1:1;
            assert.ok(Math.abs(beam.getX(i)-sign*Math.sin(vehicle.heading))<1e-6);
            assert.ok(Math.abs(beam.getY(i)+sign*Math.cos(vehicle.heading))<1e-6);
            assert.equal(amounts.getX(i),2/count);
          }
          assert.ok(beam.getW(rear)>=0 && beam.getW(rear)<=1);
          brakingVehicles+=Number(beam.getW(rear)>.25);
          rearPoints+=count/2;
          if(vehicle.corridor==='lianqian') local.push({
            id:vehicle.id, mode:vehicle.mode, phase:vehicle.phase, x:vehicle.x,z:vehicle.z,heading:vehicle.heading,
            speed:vehicle.speed, brake:beam.getW(rear),
            fixturePoints:Array.from({length:count},(_,i)=>[pts.getX(at+i),pts.getY(at+i),pts.getZ(at+i),beam.getZ(at+i)]),
          });
          at+=count;
        }
        assert.equal(dots.geometry.drawRange.count,at);
        if(view==='beyondMesh') assert.ok(group.children.filter(m=>m.isInstancedMesh).every(m=>m.count<all.length));
        if(view==='near') nearRows.push({seconds,corridorVehicles:local.length,local});
        rows.push({label,minute,seconds,view,darkness:darkness.value,vehicles:all.length,
          points:at,rearPoints,brakingVehicles,lowestFixtureAboveRoad:minY,
          bodyInstances:group.children.filter(m=>m.isInstancedMesh).reduce((sum,m)=>sum+m.count,0),
          ...(seconds===24 && view!=='beyondMesh'?{local}:{}),
        });
      }
    }
    assert.equal(nearRows.length,4);
  }
  const isolated=new Group(), dotsOnly=createRoadVehicleLights(isolated,darkness);
  const v={id:'car:check',mode:'car',x:0,altitude:2,z:0,speed:3,phase:'following'};
  const body=new Object3D();
  body.position.set(0,2,0);
  body.updateMatrix();
  const lengths=[];
  for(const d of [40,510,625,510,450]){
    dotsOnly.begin(1);
    dotsOnly.add(v,body.matrix,{x:d,y:2,z:0});
    dotsOnly.finish();
    lengths.push(isolated.children[0].geometry.drawRange.count);
  }
  assert.deepEqual(lengths,[4,4,2,2,4]);
  const positions=isolated.children[0].geometry.attributes.position;
  dotsOnly.begin(1);
  dotsOnly.add(v,body.matrix,{x:4,y:2,z:0});
  dotsOnly.finish();
  assert.ok(positions.getX(0)>2.24 && positions.getX(2)<-2.24);
  assert.ok(positions.getZ(2)<-.60 && positions.getZ(3)>.60);
  assert.equal(vehicleBrake({...v,brake:0}),0);
  assert.ok(vehicleBrake(v)>vehicleBrake({...v,phase:'cruise'}));
  assert.equal(vehicleBrake({...v,brake:1}),1);
  const { createCommuteTraffic } = await vite.ssrLoadModule('/src/commute-traffic.js');
  const { buildHaicang } = await vite.ssrLoadModule('/src/landmark-haicang.js');
  const { buildJimei, buildXiamenBridge } = await vite.ssrLoadModule('/src/landmark-north-crossings.js');
  const { MeshBatch, LampBatch, ObstacleIndex } = await vite.ssrLoadModule('/src/scenery-mesh.js');
  const roadMesh = new MeshBatch(), roadLights = new LampBatch(), obstacle = new ObstacleIndex();
  const bridges = [buildHaicang,buildJimei,buildXiamenBridge].flatMap(build=>build(roadMesh,geo,roadLights,obstacle));
  const commute = createCommuteTraffic(group,geo,bridges,new MeshBasicMaterial());
  const eye = (p,y) => ({x:p.x,y:p.altitude+y,z:p.z});
  const compare=[];
  for(const hours of [12,18.25]){
    const seconds=hours*3600+24;
    darkness.value=1-MathUtils.smoothstep(sampleCelestialTime(day,seconds/60).sun.direction.y,-.12,.045);
    commute.update(seconds,day.localDate);
    const sections=commute.getSections();
    const main=sections.find(s=>s.id==='haicang-out');
    assert.ok(main);
    const probe=eye(main,90);
    for(const [name,camera] of [['near',probe],['aerial',eye(main,780)]]){
      commute.update(seconds,day.localDate,camera);
      const vehicles=commute.getVehicles(camera,8200);
      traffic.update(seconds,camera,vehicles);
      const result=[];
      let i=0;
      for(const v of [...traffic.getAll(),...vehicles]){
        const distance=Math.hypot(v.x-camera.x,v.altitude-camera.y,v.z-camera.z);
        if(distance>=8200)continue;
        const cfg=dots.geometry.attributes, n=name==='near' && distance<460 ? 4 : 2;
        if(v.section?.startsWith('haicang') && Math.abs(v.station-(v.direction==='out' ? 485 : 0))<800){
          const indices=Array.from({length:n},(_,j)=>i+j);
          const dotsForCar=indices.map(j=>({
            x:cfg.position.getX(j),y:cfg.position.getY(j),z:cfg.position.getZ(j),
            facing:[cfg.beam.getX(j),cfg.beam.getY(j)],rear:cfg.beam.getZ(j),brake:cfg.beam.getW(j),
          }));
          for(const p of dotsForCar){
            assert.ok(p.y>v.altitude+.15);
            const along=(p.x-v.x)*Math.sin(v.heading)-(p.z-v.z)*Math.cos(v.heading);
            assert.equal(Math.sign(along),p.rear?-1:1);
          }
          result.push({id:v.id,section:v.section,direction:v.direction,station:v.station,lane:v.lane,
            x:v.x,z:v.z,heading:v.heading,queued:v.queued,speed:v.speed,brake:v.brake,dots:dotsForCar});
        }
        i+=n;
      }
      assert.equal(i,dots.geometry.drawRange.count);
      assert.ok(result.length>0);
      compare.push({hours,name,eye:camera,darkness:darkness.value,points:i,main,sections,vehicles:result});
    }
  }
  assert.ok(compare[2].main.queued>compare[0].main.queued);
  assert.ok(compare[2].main.queueMetres>compare[0].main.queueMetres);
  assert.equal(vehicleBrake({...v,brake:0,queued:true,speed:0}),.45);
  console.log(JSON.stringify({date:day.localDate,eyes,drawObjects:1,hysteresis:{distanceM:[40,510,625,510,450],points:lengths},rows,compare},null,2));
} finally { await vite.close(); }
