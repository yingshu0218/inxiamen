import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { createServer } from 'vite';

const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
const load=path=>vite.ssrLoadModule('/'+path);
const minute=(h,m)=>60*h+m;
const weekday='2026-11-27', saturday='2026-11-28';
const code=section=>section.id;
const close=(value,digits=2)=>+value.toFixed(digits);
try{
  const [{loadMainlandRoadGeography},{createCommuteModel,makeCommuteSections},{createCommuteTraffic},
    {buildHaicang},{buildJimei,buildXiamenBridge},{commuteViews},{MeshBatch,LampBatch,ObstacleIndex,litSurface},
    {addStreets},{islandStreetRecords},{pavementHeightAt},{airportFrame},{runway}]=await Promise.all([
    load('tools/mainland-road-geography.mjs'),load('src/commute-model.js'),load('src/commute-traffic.js'),
    load('src/landmark-haicang.js'),load('src/landmark-north-crossings.js'),load('src/commute-views.js'),
    load('src/scenery-mesh.js'),load('src/scenery-streets.js'),load('src/island-road-surface.js'),
    load('src/road-pavement.js'),load('src/airport-layout.js'),load('src/route.js'),
  ]);
  const geo=loadMainlandRoadGeography(), world=new Group(), material=new MeshBasicMaterial();
  const obstacles=new ObstacleIndex(),lamps=new LampBatch();
  const decks=new Map(),roads=[];
  for(const [id,build] of [['haicang',buildHaicang],['jimei',buildJimei],['xiamen',buildXiamenBridge]]){
    const batch=new MeshBatch();
    roads.push(...build(batch,geo,lamps,obstacles));
    decks.set(id,batch.finish(world,material,id));
  }
  const streets=islandStreetRecords(JSON.parse(readFileSync('public/geo/urban-streets.json')).roads);
  const arterial=streets.filter(r=>{
    for(let i=3;i<r.length;i+=2)if(r[i]>3330 && r[i]<5500 && r[i+1]>-3680 && r[i+1]<-2300)return true;
    return false;
  });
  addStreets(world,geo,arterial,material,airportFrame(runway),lamps,roads);
  world.updateMatrixWorld(true);

  const sections=makeCommuteSections(roads,geo);
  const names=sections.map(code);
  assert.deepEqual(names,['haicang-in','haicang-out','jimei-in','jimei-out','xiamen-in','xiamen-out','xianyue-east','xianyue-west']);
  const model=createCommuteModel(sections);
  const sectionRows=()=>Object.fromEntries(model.getSections().map(row=>[row.id,row]));
  const snapshots={};
  for(const [name,date,m] of [
    ['morning',weekday,480],['quiet',weekday,885],['beforePeak',weekday,1020],
    ['building',weekday,1074],['peak',weekday,1110],['declining',weekday,1170],['recovered',weekday,1215],
    ['night',weekday,1320],['weekend',saturday,1110],
  ]){
    model.update(m*60,date);
    snapshots[name]=sectionRows();
    const ids=new Set(model.getVehicles().map(car=>car.id));
    assert.equal(ids.size,model.getVehicles().length);
  }
  const {morning,quiet,peak,declining,recovered,night,weekend}=snapshots;
  for(const id of ['haicang-out','jimei-out','xiamen-out','xianyue-east','xianyue-west']){
    assert(peak[id].queueMetres>200,id+' peak queue is too short');
    assert(quiet[id].queueMetres<5 && night[id].queueMetres<5 && recovered[id].queueMetres<10);
    assert(peak[id].meanKmh<quiet[id].meanKmh*.6);
    assert(peak[id].vehiclesLast5min>quiet[id].vehiclesLast5min);
    assert(peak[id].queued<=peak[id].vehicles);
    assert(declining[id].queueMetres<peak[id].queueMetres);
    assert(weekend[id].queueMetres<peak[id].queueMetres*.3);
  }
  assert(morning['xianyue-west'].queueMetres>200);
  assert(morning['jimei-in'].queueMetres>200 && morning['jimei-out'].queueMetres<30);
  assert(peak['xiamen-in'].queueMetres<40 && peak['jimei-in'].queueMetres<40);
  assert(night['haicang-out'].vehiclesLast5min<quiet['haicang-out'].vehiclesLast5min);

  // Continuous clock run across ramp-up, peak and release, independent of camera.
  const flow=createCommuteModel(sections), envelope=[];
  const begin=minute(16,50)*60, end=minute(20,15)*60;
  let minGap=Infinity, statusSamples=0;
  for(let s=begin;s<=end;s+=5){
    flow.update(s,weekday);
    if(s%600===0) envelope.push({minute:s/60,sections:flow.getSections().map(p=>[p.id,Math.round(p.queueMetres),p.vehiclesLast5min])});
    if(s%60!==0)continue;
    const leaders=new Map();
    for(const car of flow.getVehicles()){
      const lane=car.section+':'+car.lane,leader=leaders.get(lane);
      if(leader)minGap=Math.min(minGap,leader.station-car.station-(leader.length+car.length)/2);
      leaders.set(lane,car);
      assert(car.brake>=0 && car.brake<=1 && Number.isFinite(car.heading));
      statusSamples+=Number(car.queued && car.brake>.3);
    }
  }
  assert(minGap>=2.30);
  assert(statusSamples>500);
  assert(envelope.some(row=>row.minute<1100 && row.sections.find(v=>v[0]==='haicang-out')[1]>100));
  assert(envelope.at(-1).sections.every(row=>row[1]<10));

  const midnight=createCommuteModel(sections);
  midnight.update(86399.5,weekday);
  const friday=new Map(midnight.getVehicles().map(car=>[car.id,car]));
  midnight.update(86400,saturday);
  let carried=0,maxMidnightStep=0;
  for(const car of midnight.getVehicles()){
    const earlier=friday.get(car.id);
    if(!earlier)continue;
    carried++;
    maxMidnightStep=Math.max(maxMidnightStep,Math.hypot(car.x-earlier.x,car.z-earlier.z));
  }
  assert(carried>50 && maxMidnightStep<8.4);

  const traffic=createCommuteTraffic(world,geo,roads,material);
  const cameraEvidence=[];
  const ray=new Raycaster(), down=new Vector3(0,-1,0);
  for(const view of commuteViews){
    const eye=new Vector3(view.view.x,view.view.y,view.view.z);
    const camera=new PerspectiveCamera(view.fov,16/9,.5,4500);
    camera.position.copy(eye);
    camera.lookAt(view.x,view.focusHeight,view.z);
    camera.updateMatrixWorld();
    const state=[];
    for(const [label,m] of [['quiet',885],['peak',1110]]){
      traffic.update(m*60,weekday,eye);
      const rendered=traffic.getVisibleVehicles();
      assert(rendered.length<=traffic.bodyBudget);
      if(view.commute.startsWith('xianyue-')){
        const local=traffic.getVehicles().filter(c=>c.section.startsWith('xianyue-'));
        const visible=new Set(rendered.map(c=>c.id));
        assert(local.every(c=>visible.has(c.id)),'a Xianyue body was cut off');
      }
      const inFrame=rendered.filter(car=>{
        if(car.section!==view.commute)return false;
        const p=new Vector3(car.x,car.altitude+.8,car.z).project(camera);
        return Math.abs(p.x)<.95 && Math.abs(p.y)<.93 && Math.abs(p.z)<1;
      });
      let samples=0,missing=0,worst=0;
      for(const car of inFrame.filter((_,i)=>i%5===0)){
        const deck=decks.get(car.section.split('-')[0]);
        let floor;
        if(deck){
          ray.set(new Vector3(car.x,car.altitude+5,car.z),down);
          ray.far=10;
          floor=ray.intersectObject(deck,false).find(hit=>hit.object.geometry.attributes.surfaceData.getX(hit.face.a)===litSurface.road)?.point.y;
          // North bridges use the north deck lane surface style, with asphalt
          // selected by bridge-level proximity.
          floor??=ray.intersectObject(deck,false).find(hit=>Math.abs(hit.point.y-car.altitude)<.25)?.point.y;
        } else floor=pavementHeightAt(geo,car.x,car.z,car.altitude);
        samples++;
        if(floor===null || floor===undefined)missing++;
        else worst=Math.max(worst,Math.abs(car.altitude-floor));
      }
      assert(inFrame.length>0 && samples>0);
      assert.equal(missing,0,view.id+' missing road height');
      assert(worst<.20,view.id+' excessive road height discrepancy');
      state.push({label,minute:m,carsInFrame:inFrame.length,bodyInstances:rendered.length,surfaceSamples:samples,
        missing,maximumHeightErrorMetres:close(worst,3)});
    }
    assert(state[1].carsInFrame>state[0].carsInFrame*2,view.id+' traffic change is outside the camera');
    cameraEvidence.push({view:view.id,section:view.commute,state});
  }
  const format=section=>({
    vehicles:section.vehicles,queued:section.queued,queueMetres:close(section.queueMetres,1),meanKmh:close(section.meanKmh,1),
    vehiclesLast5min:section.vehiclesLast5min,arrivalsPerMinute:close(section.arrivalsPerMinute,1),
  });
  for(const stats of Object.values(snapshots))for(const [id,v] of Object.entries(stats))stats[id]=format(v);
  console.log(JSON.stringify({snapshots,envelope,minBumperGapMetres:close(minGap),brakingQueueSamples:statusSamples,
    midnight:{sameIds:carried,maxMotionMetres:close(maxMidnightStep)},cameraEvidence,bodyBudget:traffic.bodyBudget},null,2));
}finally{
  await vite.close();
}
