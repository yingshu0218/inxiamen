import assert from 'node:assert/strict';
import {Box3,Frustum,Group,Matrix4,MeshBasicMaterial,PerspectiveCamera,Vector3} from 'three';
import {createServer} from 'vite';
import {createPublicTransport} from '../src/public-transport.js';

const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
const load=file=>vite.ssrLoadModule('/'+file);
try {
  const [{sampleFerryTraffic},{loadMainlandRoadGeography},{residentFerryServices,residentFerryTerminals,firstWharfLayout},
    {maritime},{inRing},{tourStops}] = await Promise.all([
    load('src/ferry-traffic.js'), load('tools/mainland-road-geography.mjs'), load('src/resident-ferry-layout.js'),
    load('src/scenery-life.js'),load('src/scenery-mesh.js'),load('src/route.js'),
  ]);
  const geo=loadMainlandRoadGeography();
  const lands=[geo.islands.xiamen,geo.islands.gulangyu];
  const {angle,floatSize:[length,width],floatCenter:[x,z]}=firstWharfLayout;
  const first=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>[
    x+length/2*u*Math.cos(angle)-width/2*v*Math.sin(angle),z+length/2*u*Math.sin(angle)+width/2*v*Math.cos(angle),
  ]);
  const floats=Object.values(residentFerryTerminals).map(t=>Array.isArray(t.float)?t.float:first);
  const {plan}=await load('src/gulangyu-layout.js');
  floats.push(plan.sanqiutian.pontoon);
  // Match the hull rim and its longitudinal centre in the real scene.
  const hull=[[-4.7,15],[-5,10],[-4.5,-7.6],[-2.7,-13],[0,-16],[2.7,-13],[4.5,-7.6],[5,10],[4.7,15]];
  const outline=hull.flatMap(([a,b],i)=>{
    const [c,d]=hull[(i+1)%hull.length];
    return [[a,b],[(a+c)/2,(b+d)/2],[0,b]];
  });
  const round=n=>+n.toFixed(3);
  function world(ship,points) {
    const sin=Math.sin(ship.heading),cos=Math.cos(ship.heading);
    return points.map(([a,b])=>[ship.x+a*cos-b*sin,ship.z+a*sin+b*cos]);
  }
  function overlap(a,b) {
    if(Math.hypot(a.x-b.x,a.z-b.z)>=33.6)return false;
    const [p,q]=[world(a,hull),world(b,hull)];
    return [p,q].every(r=>r.every(([x,z],i)=>{
      const [nextX,nextZ]=r[(i+1)%r.length],u=z-nextZ,v=nextX-x;
      const projection=s=>s.map(([x,z])=>x*u+z*v);
      const m=projection(p),n=projection(q);
      return Math.max(...m)>Math.min(...n) && Math.max(...n)>Math.min(...m);
    }));
  }

  const checks={};
  for(const date of ['2026-11-27','2026-07-01']){
    let min=Infinity,pair,count=0,landHits=0,terrainHits=0,floatHits=0,shipHits=0,speedPeak=0;
    let maxSmoothStep=0,maxSmoothYaw=0,yawAt, previousById=new Map();
    for(let t=0;t<86400+3600;t+=2){
      const rows=sampleFerryTraffic(t,date).filter(row=>row.active);
      for(const [i,a] of rows.entries()){
        for(const b of rows.slice(i+1)){
          const separation=Math.hypot(a.x-b.x,a.z-b.z);
          if(separation<min){min=separation;pair=[t,a.id,b.id];}
          if(overlap(a,b))shipHits++;
        }
        if(a.serviceKind==='tourist')continue;
        for(const [x,z] of world(a,outline)){
          if(lands.some(ring=>inRing(x,z,ring)))landHits++;
          if(geo.roadTerrainAt(x,z)>.15)terrainHits++;
          if(floats.some(ring=>inRing(x,z,ring)))floatHits++;
          count++;
        }
        speedPeak=Math.max(speedPeak,a.speed);
        const last=previousById.get(a.id);
        if(last){
          const d=Math.hypot(a.x-last.x,a.z-last.z);
          const turn=a.heading-last.heading;
          maxSmoothStep=Math.max(maxSmoothStep,d);
          const rate=Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))*90/Math.PI; if (rate>maxSmoothYaw) {maxSmoothYaw=rate;yawAt=[t,a,last];}
        }
      }
      previousById=new Map(rows.map(row=>[row.id,row]));
    }
    assert.equal(landHits+terrainHits+floatHits+shipHits,0,JSON.stringify({date,landHits,terrainHits,floatHits,shipHits,pair}));
    assert.ok(maxSmoothStep<10,JSON.stringify({date,maxSmoothStep,pair}));
    assert.ok(maxSmoothYaw<8,JSON.stringify({date,maxSmoothYaw,yawAt}));
    let departures=0;
    for(const service of Object.values(residentFerryServices)){
      const minutes=service.minutesByDirection ?? (date==='2026-11-27'?service.winterMinutesByDirection:service.summerMinutesByDirection);
      for(const [direction,times] of minutes.entries())for(const minute of times){
        const at=minute*60+.25;
        const from=residentFerryTerminals[service.endpoints[direction]].label;
        const to=residentFerryTerminals[service.endpoints[1-direction]].label;
        const target=sampleFerryTraffic(at,date).find(row=>row.serviceKind===service.kind &&
          row.origin===from&&row.nextStop===to&&row.scheduledSeconds===minute*60);
        assert.ok(target?.active&&target.movement==='departing',JSON.stringify({date,minute,from,to,target}));
        departures++;
      }
    }
    checks[date]={departures,sweptHullSamples:count,landHits,terrainHits,floatHits,shipHits,
      minimumCenterGap:round(min),closestPair:pair,maxSmoothStep:round(maxSmoothStep),maxYawDegreesPerSecond:round(maxSmoothYaw),
      maxSpeedMetresPerSecond:round(speedPeak)};
  }

  const root=new Group(), move=maritime(root,geo,new MeshBasicMaterial(),[],{value:1});
  const transport=createPublicTransport();
  transport.register('ferry',move.ferry);
  const examples=[];
  const date='2026-11-27';
  for(const [t,route] of [[52980,'first-wharf'],[53160,'resident'],[53647,'resident'],[54450,'first-wharf'],[2760,'overnight']]){
    move(3,{x:4900,z:-6800},t,date);
    const list=transport.getVehicles('ferry');
    const row=list.find(a=>a.id.startsWith('ferry-'+route+'-'));
    assert.ok(row,JSON.stringify({t,route,list:list.map(a=>a.id)}));
    const target=transport.getTarget('ferry',row.id);
    const node=root.getObjectByName(row.id);
    assert.equal(target.x,node.position.x);
    assert.equal(target.z,node.position.z);
    assert.equal(target.heading,-node.rotation.y);
    assert.equal(target.altitude,node.position.y+4.5);
    assert.ok(transport.getTimetable('ferry').find(a=>a.id===row.id));
    move(3,{x:-8000,z:1600},t,date);
    assert.deepEqual(transport.getTarget('ferry',row.id),target);
    examples.push({t,id:row.id,serviceKind:row.serviceKind,scheduledTime:row.scheduledTime,
      status:row.status,nextStop:row.nextStop,lights:node.getObjectByName('船舶号灯与靠泊照明').userData.mode});
  }
  const overnightTrace=[];
  for(let t=2699;t<=3610;t++){
    move(3,t%2 ? {x:-8000,z:1600} : {x:4900,z:-6800},t,date);
    const row=transport.getTarget('ferry','ferry-overnight-1');
    assert.ok(row,'over-night following target disappeared at '+t);
    const node=root.getObjectByName(row.id);
    assert.equal(node.visible,true);
    assert.equal(row.x,node.position.x);
    assert.equal(row.z,node.position.z);
    if(t>=3240&&t<=3600){
      assert.equal(row.movement,'moored');
      assert.equal(row.stop,'鼓浪屿钢琴码头');
      const atPiano=transport.getVehicles('ferry').filter(ship=>ship.stop==='鼓浪屿钢琴码头');
      assert.deepEqual(atPiano.map(ship=>ship.id),[row.id]);
    }
    if([2699,2701,3239,3240,3285,3570,3600,3601,3610].includes(t)){
      const light=node.getObjectByName('船舶号灯与靠泊照明').userData.mode;
      overnightTrace.push({t,id:row.id,movement:row.movement,x:round(row.x),z:round(row.z),
        waterline:round(node.position.y),heading:round(row.heading),scheduledTime:row.scheduledTime,light});
    }
  }
  const piano=residentFerryTerminals.piano.label, hall=residentFerryTerminals.lunduHall1.label;
  const dayId='ferry-resident-1', nightId='ferry-overnight-1';
  const pianoView=tourStops.find(stop=>stop.id==='piano-wharf');
  const fixedViews=[16/9,390/844].map(aspect=>{
    const portrait=Math.max(0,Math.min(1,(.98-aspect)/.5));
    const point=({x,y,z})=>new Vector3(x,y,z);
    const camera=new PerspectiveCamera(pianoView.fov+portrait*(pianoView.portraitFovBoost??14),aspect,.55,82000);
    camera.position.copy(point(pianoView.view)).lerp(point(pianoView.portraitView),portrait);
    camera.lookAt(pianoView.x,pianoView.focusHeight,pianoView.z);
    camera.updateMatrixWorld();
    return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  });
  const modelBox=new Box3();
  const handoffFrames=[];
  const transitionWindows={
    dayLastReturn:[-1,545,0], dayLastToPiano:[1799,3000,1800],
    overnightHandoff:[3120,3720,2700],
    dayFirstFromPiano:[18959,20346,19800], dayFirstFromHall:[20699,21246,20700],
  };
  const transitions=Object.fromEntries(Object.entries(transitionWindows).map(([key,[first,last,event]])=>{
    let previous,exitFrame,returnedFrame,mooredFrames=0,maxStep=0,maxWaterlineStep=0,maxYaw=0;
    const id=key==='overnightHandoff' ? nightId : dayId, highlights=[];
    const transitionTimes=new Set([first,event,event+1,last,2340,2460,2520,3000,3196,3240,3510,3600,3601,18960,19500,19800,19801]);
    for(let t=first;t<=last;t++){
      move(3,pianoView.view,t,date);
      const row=transport.getTarget('ferry',id), ship=root.getObjectByName(id);
      assert.ok(row&&ship.visible,key+' lost '+id+' at '+t);
      const berthRows=transport.getVehicles('ferry').filter(a=>a.stop===piano);
      assert.ok(berthRows.length<=1,'double-occupied Piano berth at '+t);
      modelBox.setFromObject(ship);
      const [desktop,portrait]=fixedViews.map(view=>view.intersectsBox(modelBox));
      const lights=ship.getObjectByName('船舶号灯与靠泊照明').userData.mode;
      if(previous){
        maxStep=Math.max(maxStep,Math.hypot(row.x-previous.x,row.z-previous.z));
        maxWaterlineStep=Math.max(maxWaterlineStep,Math.abs(ship.position.y-previous.y));
        const turn=row.heading-previous.heading;
        maxYaw=Math.max(maxYaw,Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))*180/Math.PI);
        if(previous.desktop&&!desktop&&exitFrame===undefined)exitFrame=t;
        if(!previous.desktop&&desktop&&returnedFrame===undefined)returnedFrame=t;
      }
      previous={x:row.x,z:row.z,y:ship.position.y,heading:row.heading,desktop};
      if(t===event+1){
        assert.equal(row.movement,'departing');
        assert.equal(row.scheduledSeconds,event);
      }
      if(row.stop===piano)mooredFrames++;
      if(key==='overnightHandoff'){
        const day=transport.getTarget('ferry',dayId), dayShip=root.getObjectByName(dayId);
        assert.ok(dayShip.visible&&day?.stop===hall&&day.status==='停航停泊');
        assert.ok(fixedViews.every(view=>!view.intersectsBox(modelBox.setFromObject(dayShip))));
        if(t>=3240&&t<=3600)assert.equal(berthRows[0]?.id,nightId);
      }
      if(key==='dayLastToPiano'&&t>=2340&&t<2460)assert.equal(row.stop,piano);
      if(key==='dayFirstFromPiano'&&t>=19500&&t<=19800)assert.equal(row.stop,piano);
      if(key==='dayLastToPiano'&&t===2520)assert.ok(row.repositioning&&desktop);
      if(key==='dayFirstFromPiano'&&t===19160)assert.ok(row.repositioning);
      if(process.argv.includes('--handoff-frames'))handoffFrames.push([key,t,id,row.movement,row.status,row.stop,
        round(row.x),round(row.z),round(ship.position.y),round(row.heading),desktop,portrait,berthRows[0]?.id??null]);
      if(transitionTimes.has(t))highlights.push({t,state:row.status,stop:row.stop,scheduledTime:row.scheduledTime,
        x:round(row.x),z:round(row.z),waterline:round(ship.position.y),heading:round(row.heading),lights,desktop,portrait});
    }
    assert.ok(maxStep<4&&maxYaw<10&&maxWaterlineStep<.05,JSON.stringify({key,maxStep,maxYaw,maxWaterlineStep}));
    if(key==='dayLastToPiano')assert.ok(exitFrame>2520&&exitFrame<3000,exitFrame);
    if(key==='dayFirstFromPiano')assert.ok(returnedFrame<19500,returnedFrame);
    return [key,{id,first,last,frames:last-first+1,mooredFrames,exitFrame,returnedFrame,
      maxStep:round(maxStep),maxYaw:round(maxYaw),maxWaterlineStep:round(maxWaterlineStep),highlights}];
  }));
  const ids=transport.getTimetable('ferry').map(row=>row.id).sort();
  for(const id of ['ferry-resident-1','ferry-resident-2','ferry-visitor-1','ferry-visitor-2'])assert.ok(ids.includes(id));
  console.log(JSON.stringify(handoffFrames.length ? {
    fields:['window','localSecond','id','movement','status','stop','x','z','waterline','heading','inDesktopView','inPortraitView','pianoOccupant'],
    frames:handoffFrames,
  } : {ids,checks,examples,overnightTrace,transitions},null,handoffFrames.length?0:2));
}finally{
  await vite.close();
}
