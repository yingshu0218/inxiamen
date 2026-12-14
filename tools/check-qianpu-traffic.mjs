import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { createServer } from 'vite';

const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
const load=path=>vite.ssrLoadModule('/'+path);
try {
  const [
    {loadMainlandRoadGeography},{islandStreetRecords},{addStreets},{LampBatch},
    {airportFrame},{runway},{roadCircuits},{createRoadTraffic},{pavementHeightAt},{createIslandRoadNetwork},
  ]=await Promise.all([
    load('tools/mainland-road-geography.mjs'),load('src/island-road-surface.js'),load('src/scenery-streets.js'),
    load('src/scenery-mesh.js'),load('src/airport-layout.js'),load('src/route.js'),load('src/road-traffic-routes.js'),
    load('src/road-traffic.js'),load('src/road-pavement.js'),load('src/island-road-network.js'),
  ]);
  const geo=loadMainlandRoadGeography(), group=new Group(), material=new MeshBasicMaterial();
  const records=islandStreetRecords(JSON.parse(readFileSync('public/geo/urban-streets.json')).roads);
  // Retain every street reaching the junction and the loop, including junction mouths.
  const nearby=records.filter(r=>{
    for(let i=3;i<r.length;i+=2)if(r[i]>4070 && r[i]<5230 && r[i+1]>-1470 && r[i+1]<50)return true;
    return false;
  });
  addStreets(group,geo,nearby,material,airportFrame(runway),new LampBatch(),[]);
  const path=roadCircuits(geo).find(r=>r.key==='qianpu').path;
  const network=createIslandRoadNetwork(geo);
  const edgeIds=path.edgeIds;
  assert.deepEqual(edgeIds.slice(0,2),['1353914881/1/-1','406438541/14/1']);
  for(let i=1;i<edgeIds.length;i++)assert(network.canTurn(network.edges.get(edgeIds[i-1]),network.edges.get(edgeIds[i])));
  assert.deepEqual(edgeIds,network.corridor('qianpu-local-loop').edgeIds);
  assert(path.length>1950 && path.length<2100,'unexpected route extent');
  const traffic=createRoadTraffic(group,geo,material), start=53040;
  const cars=group.getObjectByName('岛内道路车流');
  const eye=new Vector3(4390,55,-370), matrix=new Matrix4();
  const contact=new Vector3(), witness=[];
  let previous, travel=0, wheelSamples=0, missing=0, worstGap=0, firstLoop;
  for(let elapsed=0;elapsed<=255;elapsed+=.125){
    traffic.update(start+elapsed,eye);
    const car=traffic.getTarget('car:qianpu:01');
    assert.equal(car.mode,'car');
    assert.equal(car.followable,false);
    if(previous!==undefined){
      const step=(car.station-previous+path.length)%path.length;
      assert(step<1.45,'reverse movement or sudden jump');
      travel+=step;
    }
    previous=car.station;
    if(firstLoop===undefined && travel>=path.length)firstLoop=elapsed;
    if(elapsed<=28 && elapsed%2===0)witness.push({elapsed,station:car.station,x:car.x,y:car.altitude,z:car.z,speed:car.speed});
    if(car.station<50 || car.station>185)continue;
    const nearbyCars=traffic.getAll().filter(v=>v.mode==='car' && (v.x-eye.x)**2+(v.z-eye.z)**2<=2500**2);
    const index=nearbyCars.findIndex(v=>v.id===car.id);
    assert(index>=0 && index<cars.count);
    cars.getMatrixAt(index,matrix);
    for(const x of [-1.37,1.38])for(const z of [-.81,.81]){
      contact.set(x,.01,z).applyMatrix4(matrix);
      const y=pavementHeightAt(geo,contact.x,contact.z,contact.y);
      wheelSamples++;
      if(y===null)missing++;
      else worstGap=Math.max(worstGap,Math.abs(contact.y-y));
    }
  }
  assert(firstLoop>190 && firstLoop<240,'failed to finish a full route');
  assert(wheelSamples>100);
  assert.equal(missing,0,'a wheel left the paved junction');
  assert(worstGap<.12,'wheel clearance at the right turn');
  console.log(JSON.stringify({edgeIds,metres:path.length,firstLoopSeconds:firstLoop,windowSeconds:255,
    wheelSamples,missing,worstGap,witness},null,2));
}finally{
  await vite.close();
}
