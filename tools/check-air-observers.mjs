import {createServer} from 'vite';
import {Group,Box3,Vector3} from 'three';
import assert from 'node:assert/strict';
const vite=await createServer({server:{middlewareMode:true,hmr:false,watch:null,ws:false},optimizeDeps:{noDiscovery:true}});
try{
  const {createAirTraffic,scheduledSlot}=await vite.ssrLoadModule('/src/air-traffic.js');
  const {createTrafficModels,trafficTypes}=await vite.ssrLoadModule('/src/air-traffic-model.js');
  const {trafficLightProfile}=await vite.ssrLoadModule('/src/aircraft-lights.js');
  const models=createTrafficModels(),sizes={};
  for(const [type,jet] of Object.entries(trafficTypes)){
    const {body,gear}=models.create('xiamenair',type);
    // Measure deployed vertices. The default bounding box also includes
    // the independent sine/cosine morph deltas for retraction.
    const box=new Box3().setFromObject(body,true),size=box.getSize(new Vector3());
    assert(Math.abs(size.x-jet.span)<.001 && Math.abs(size.z-jet.length)<.001);
    assert(Math.abs(box.min.y+jet.clearance)<.001);
    const lights=trafficLightProfile(jet);
    for(const light of lights.lamps)assert(box.clone().expandByScalar(.1).containsPoint(light.at));
    sizes[type]={span:size.x,length:size.z,tyreFloor:box.min.y,triangles:(body.geometry.index.count+gear.geometry.index.count)/3};
  }
  models.dispose();
  const traffic=createAirTraffic(new Group());
  const hourly=Array.from({length:24},(_,h)=>Array.from({length:20},(_,i)=>
    +scheduledSlot(20*h+i,true)+scheduledSlot(20*h+i,false)).reduce((a,b)=>a+b));
  const types=new Set(),phases=new Set(),seen=new Set();
  let active=0,departed=0;
  let previous=[];
  for(let t=0;t<=86460;t+=15){
    traffic.update(t);
    const aircraft=traffic.getActiveAircraft();
    assert.equal(aircraft.length,traffic.group.children.length);
    for(const row of aircraft){
      assert(row.phase!=='parked' && [row.x,row.altitude,row.z,row.heading,row.speed].every(Number.isFinite));
      assert.equal(traffic.getTarget(row.id).type,row.type);
      assert(traffic.getTimetable().some(v=>v.id===row.id && v.active));
      types.add(row.type);phases.add(row.phase);seen.add(row.id);
    }
    active=Math.max(active,aircraft.length);
    for(const id of previous)if(!traffic.getTarget(id))departed++;
    previous=aircraft.map(row=>row.id);
  }
  traffic.update(14*3600+44*60);
  assert(traffic.getActiveAircraft().length);
  assert.equal(types.size,2);
  assert(phases.has('taxi') && phases.has('climb') && phases.has('descent'));
  assert(departed>400);
  const demo=traffic.getActiveAircraft().map(({type,phase,flightNumber})=>({type,phase,flightNumber}));
  const airportPhases={};
  const {createAirTransportProvider}=await vite.ssrLoadModule('/src/public-transport.js');
  const provider=createAirTransportProvider(traffic);
  for(let t=14*3600+43*60;t<=14*3600+47*60;t++){
    traffic.update(t);
    for(const {id} of traffic.getActiveAircraft()){
      const {phase,airportName}=provider.getTarget(id);
      if(['flare','rollout','taxi','runway','rotation'].includes(phase)) assert.equal(airportName,'高崎机场');
      if(['departure','descent'].includes(phase))assert.equal(airportName,null);
      if(airportName)airportPhases[phase]=(airportPhases[phase]??0)+1;
    }
  }
  for(const key of ['flare','rollout','taxi','runway','rotation'])assert(airportPhases[key]);
  console.log(JSON.stringify({airportPhases,sizes,hourly,scheduled:hourly.reduce((a,b)=>a+b),visible:seen.size,active,departed,phases:[...phases],demo},null,2));
  traffic.dispose();
}finally{await vite.close();}
