import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {CatmullRomCurve3, Group, MeshStandardMaterial, PerspectiveCamera, Vector3} from 'three';
import {createServer} from 'vite';
import {maritimeRoutes, maritimeViews, maritimePeriod, sampleMaritimeVessel} from '../src/maritime-routes.js';
import {vesselProfiles} from '../src/maritime-vessels.js';
import {projectedPixels} from '../src/streaming/distance.js';

const manifest = JSON.parse(readFileSync('public/geo/manifest.json'));
const {width,height} = manifest.coastDistanceEncoding;
const raster = execFileSync('python3',['-c','from PIL import Image; import sys; sys.stdout.buffer.write(Image.open("public/geo/coast-distance.png").convert("L").tobytes())'],{maxBuffer:width*height+100});
const round = x => +x.toFixed(2);
function water(x,z) {
  const i = Math.round((x-manifest.xmin)/(manifest.xmax-manifest.xmin)*(width-1));
  const j = Math.round((z-manifest.zmin)/(manifest.zmax-manifest.zmin)*(height-1));
  return 2*(128-raster[j*width+i]);
}
function profile(route) {
  return vesselProfiles[route.kind][route.variant];
}
function checkPath(path,{length,beam}) {
  let minimum = Infinity, land = 0, count = 0;
  const samples = Math.ceil(path.getLength()/5);
  for(let i=0;i<=samples;i++){
    const u=i/samples, {x,z}=path.getPointAt(u), tangent=path.getTangentAt(u);
    for(const along of [-length/2,0,length/2]) for(const side of [-beam/2,0,beam/2]){
      const gap=water(x+along*tangent.x-side*tangent.z,z+along*tangent.z+side*tangent.x);
      minimum=Math.min(minimum,gap);
      if(gap<0) land++;
      count++;
    }
  }
  return {land,count,minimum};
}

const routes = maritimeRoutes.map(route=>{
  const model=profile(route);
  const legs=route.runs.map(({path,seconds})=>({
    metres:round(path.getLength()), seconds:round(seconds), ...checkPath(path,model),
  }));
  if(!route.berth) assert.ok(legs.every(({land,minimum})=>land===0&&minimum>10),JSON.stringify({id:route.id,legs}));
  return {id:route.id,length:model.length,beam:model.beam,draft:model.draft,
    speedKnots:round(route.speed/.514444),legs};
});

// Previous anonymous ferry loops from scenery-life.js. Hull footprint is
// conservatively 34 x 10 m for both loops.
const retired = [
  [[118.0814,24.4269],[118.0751,24.431],[118.067,24.4316],[118.059,24.4318],[118.0567,24.428],[118.07,24.4285]],
  [[118.1769,24.5445],[118.182,24.541],[118.191,24.5417],[118.1874,24.5456],[118.181,24.5444]],
].map(points=>checkPath(new CatmullRomCurve3(points.map(([lon,lat])=>
  new Vector3((lon-118.125)*101220,0,(24.48-lat)*111100)),true,'centripetal'),{length:34,beam:10}));

const vite = await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{ws:false,middlewareMode:true,hmr:false,watch:null}});
try{
  const load = file => vite.ssrLoadModule('/'+file);
  const [{sampleFerryTraffic},{tourStops},{maritime},{loadMainlandRoadGeography},{inRing},
    {portReserved,portSections},{dongduPontoons},{plan},{center,eastAxis,halfSpan}] = await Promise.all([
    load('src/ferry-traffic.js'),load('src/route.js'),load('src/scenery-life.js'),
    load('tools/mainland-road-geography.mjs'),load('src/scenery-mesh.js'),
    load('src/dongdu-port-layout.js'),load('src/west-landmark-layout.js'),load('src/old-town-layout.js'),
    load('src/haicang-layout.js'),
  ]);
  const geo=loadMainlandRoadGeography(), scene=new Group();
  const traffic=maritime(scene,geo,new MeshStandardMaterial({vertexColors:true}),[],{value:0});
  const ships=maritimeRoutes.map(route=>scene.getObjectByName(route.id));
  assert.equal(new Set(ships.map(ship=>ship.name)).size,5);
  const initial=14*3600+44*60, projections=[];
  for(const [index,view] of maritimeViews.entries()){
    assert.equal(tourStops.find(stop=>stop.id===view.id).name,view.name);
    const modes=index===3 ? [maritimeRoutes[4]] : maritimeRoutes.slice(index,index+(index===2?2:1));
    for(const aspect of [16/9,390/844]){
      const portrait=Math.max(0,Math.min(1,(.98-aspect)/.50));
      const camera=new PerspectiveCamera(Math.min(94,view.fov+portrait*view.portraitFovBoost),aspect,.55,82000);
      const heightPx=aspect>1?720:844;
      camera.position.set(view.view.x,view.view.y,view.view.z);
      const focus = new Vector3(view.x,view.focusHeight,view.z);
      if (view.portraitFocus) focus.lerp(new Vector3(view.portraitFocus.x,view.portraitFocus.y,view.portraitFocus.z),portrait);
      camera.lookAt(focus);camera.updateMatrixWorld();
      for(const offset of index===3 ? [-60,0,70,155,230] : [-60,-30,0,30]){
        const candidates=modes.map(route=>{
          const s=sampleMaritimeVessel(route,initial+offset);
          const centre = s.position.clone().setY(profile(route).deck).project(camera);
          const pixels = projectedPixels(profile(route).length,camera.position.distanceTo(s.position),camera.fov,heightPx);
          return {id:route.id, inFrame:Math.abs(centre.x)<.95&&Math.abs(centre.y)<.95&&Math.abs(centre.z)<1,
            x:round(centre.x),y:round(centre.y),estimatedLengthPixels:round(pixels)};
        });
        assert.ok(candidates.some(row=>row.inFrame&&row.estimatedLengthPixels>=7),
          JSON.stringify({view:view.id,aspect,offset,candidates}));
        projections.push({id:view.id,viewport:aspect>1?'1280x720':'390x844',offset,candidates});
      }
    }
  }

  const points = [geo.islands.xiamen,geo.islands.gulangyu,...geo.islands.neighbors];
  const floats = [...plan.pontoons,...dongduPontoons.map(({a,b,width})=>{
    const scale=width/2/Math.hypot(b[0]-a[0],b[1]-a[1]);
    const dx=-(b[1]-a[1])*scale,dz=(b[0]-a[0])*scale;
    return [[a[0]+dx,a[1]+dz],[b[0]+dx,b[1]+dz],[b[0]-dx,b[1]-dz],[a[0]-dx,a[1]-dz]];
  })];
  // Circles circumscribing the three docked cargo hull meshes and the legacy
  // moored passenger ships give a conservative lower bound on hull distance.
  const docked = [[0,550,158,24],[1,550,209,31],[2,230,176,28]].map(([section,along,length,beam])=>{
    const [x,z]=portSections[section].point(along,-beam/2-4.2);
    return {x,z,extent:Math.hypot(length,beam)/2};
  });
  for(const ship of scene.children.filter(child=>child.name.includes('靠泊客轮'))) {
    docked.push({x:ship.position.x,z:ship.position.z,extent:24});
  }
  const rendered = maritimeRoutes.map(route=>{
    const {length,beam,draft}=profile(route);
    const spans=Math.ceil(length/5), period=maritimePeriod(route);
    let terrainHits=0, polygonHits=0, apronHits=0, floatHits=0, samples=0, shallowest=-Infinity, dockedGap=Infinity;
    let legacyCoastOverlap=0, clearedQuay=Infinity, bridgeTowerGap=Infinity;
    for(let second=0;second<=period;second++){
      const state=sampleMaritimeVessel(route,initial+second);
      if(!state)continue;
      const {position,heading}=state;
      const extent=Math.hypot(length,beam)/2;
      for(const ship of docked) dockedGap=Math.min(dockedGap,
        Math.hypot(position.x-ship.x,position.z-ship.z)-extent-ship.extent);
      const xAlong=Math.sin(heading), zAlong=-Math.cos(heading);
      for(let i=0;i<=spans;i++){
        const along=length*(i/spans-.5);
        for(const side of [-beam/2,0,beam/2]){
          const x=position.x+along*xAlong-side*zAlong,z=position.z+along*zAlong+side*xAlong;
          const ground=geo.roadTerrainAt(x,z);
          shallowest=Math.max(shallowest,ground);
          if(ground>.15)terrainHits++;
          // The berth's surveyed planar wall controls the final metres where
          // the older coast mask and reserved-land envelope disagree with it.
          const [s,r] = route.berth?.local(x,z) ?? [0,0];
          const atQuay = route.berth && s>=920 && s<=1330 && r>-65;
          if (atQuay) clearedQuay=Math.min(clearedQuay,-2-r);
          if(points.some(ring=>inRing(x,z,ring))) {
            if(atQuay && r < -2 && ground<0) legacyCoastOverlap++;
            else polygonHits++;
          }
          if(portReserved(x,z) && (!atQuay || r>=-2))apronHits++;
          const bx=x-center[0],bz=z-center[1], across=-bx*eastAxis.y+bz*eastAxis.x;
          if(route.id==='maritime-east-harbour-cargo' && Math.abs(across)<=24) {
            const alongBridge=bx*eastAxis.x+bz*eastAxis.y;
            bridgeTowerGap=Math.min(bridgeTowerGap,halfSpan-Math.abs(alongBridge)-22);
          }
          if(floats.some(ring=>inRing(x,z,ring)))floatHits++;
          samples++;
        }
      }
    }
    const modelKeelClearance = round(-shallowest-draft);
    assert.equal(terrainHits+polygonHits+apronHits+floatHits,0,route.id);
    assert.ok(modelKeelClearance>.7,route.id+' simulated keel clearance: '+modelKeelClearance);
    assert.ok(dockedGap>0,route.id+' intersects docked ship bounds');
    if(route.berth) assert.ok(clearedQuay>1.5,clearedQuay);
    if(route===maritimeRoutes[0]) assert.ok(bridgeTowerGap>85,bridgeTowerGap);
    return {id:route.id,samples,terrainHits,polygonHits,apronHits,floatHits,modelKeelClearance,
      dockedBoundingGap:round(dockedGap),
      ...(route.berth?{legacyCoastOverlap,quayGap:round(clearedQuay)}:{}),
      ...(route===maritimeRoutes[0]?{bridgeTowerGap:round(bridgeTowerGap),nominalVerticalBridgeClearance:round(53-profile(route).height)}:{})};
  });

  let minimumFerryGap=Infinity, minimumSailGap=Infinity, countActiveFerries=0, minimumCargoGap=Infinity;
  for(let second=0;second<86400;second+=5){
    const positions=maritimeRoutes.map(route=>sampleMaritimeVessel(route,second)?.position);
    const ferries=sampleFerryTraffic(second);
    assert.equal(new Set(ferries.map(f=>f.id)).size,ferries.length);
    countActiveFerries=Math.max(countActiveFerries,ferries.filter(f=>f.active).length);
    for(const position of [positions[0],positions[1],positions[4]]){
      if(position)for(const ferry of ferries)minimumFerryGap=Math.min(minimumFerryGap,
        Math.hypot(position.x-ferry.x,position.z-ferry.z));
    }
    minimumSailGap=Math.min(minimumSailGap,positions[2].distanceTo(positions[3]));
    if(positions[0]&&positions[4]) minimumCargoGap=Math.min(minimumCargoGap,positions[0].distanceTo(positions[4]));
  }
  assert.ok(minimumFerryGap>120,minimumFerryGap);
  assert.ok(minimumSailGap>250,minimumSailGap);
  assert.ok(minimumCargoGap>200,minimumCargoGap);
  const snapshot=()=>ships.map(s=>[s.name,s.visible,s.visible?s.position.toArray():[0,0,0],s.visible?s.rotation.toArray():null]);
  traffic(15,{x:4800,z:-6900},initial);
  const start=snapshot();
  const publicFerries=traffic.ferry.getVehicles();
  assert.ok(publicFerries.length>=4);
  assert.ok(publicFerries.every(ferry=>ferry.id.startsWith('ferry-') && traffic.ferry.getTarget(ferry.id)?.id===ferry.id));
  assert.ok(maritimeRoutes.every(route=>traffic.ferry.getTarget(route.id)===null));

  traffic(15,{x:-6900,z:700},initial+30);
  const later=snapshot();
  assert.notDeepEqual(start,later);
  traffic(15,{x:9000,z:9000},86400);
  const midnight=snapshot();
  traffic(15,{x:0,z:0},initial);
  assert.deepEqual(start,snapshot());
  traffic(15,{x:0,z:0},86400);
  assert.deepEqual(midnight,snapshot());
  traffic(15,{x:0,z:0},86399);
  const previous=snapshot();
  for(const [i,route] of maritimeRoutes.entries()) {
    const a=new Vector3(...previous[i][2]),b=new Vector3(...midnight[i][2]);
    if(previous[i][1]&&midnight[i][1]) assert.ok(Math.abs(a.distanceTo(b)-sampleMaritimeVessel(route,86400).speed)<.10);
  }

  const call=maritimeRoutes[4], berthSamples=[];
  let previousPose, maxYawRate=0, maxStep=0;
  for(let t=initial-120;t<=initial+400;t+=.25) {
    const state=sampleMaritimeVessel(call,t);
    assert.ok(state);
    if (previousPose) {
      const turn=state.heading-previousPose.heading;
      maxYawRate=Math.max(maxYawRate,Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))*4*180/Math.PI);
      maxStep=Math.max(maxStep,state.position.distanceTo(previousPose.position));
    }
    previousPose=state;
    if([initial-60,initial,initial+71,initial+150,initial+210,initial+270].includes(t)){
      traffic(15,{x:5000,z:-7000},t);
      const ship=ships[4],wake=scene.getObjectByName(call.id+'/wake');
      assert.equal(ship.userData.navigation.status,state.status);
      if(state.status==='moored')assert.equal(wake.visible,false);
      berthSamples.push({time:t,status:state.status,speed:round(state.speed),
        heading:round(state.heading),position:state.position.toArray().map(round),
        light:ship.getObjectByName('船舶号灯与靠泊照明').userData.mode,wake:wake.visible});
    }
  }
  assert.ok(maxYawRate<2,maxYawRate);
  assert.ok(maxStep<1.3,maxStep);
  assert.deepEqual(berthSamples.map(row=>row.status),['approaching','approaching','moored','moored','departing','departing']);
  console.log(JSON.stringify({before:{genericLoopBoats:4,retired},after:{vessels:routes,minimumFerryGap:round(minimumFerryGap),
    minimumSailGap:round(minimumSailGap),minimumCargoGap:round(minimumCargoGap),countActiveFerries,rendered,
    berthSamples,maxYawRate:round(maxYawRate),maxStep:round(maxStep)},initialSeconds:initial,projections},null,2));
}finally{await vite.close();}
