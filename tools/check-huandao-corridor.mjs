import assert from 'node:assert/strict';
import {loadHuandaoGeography} from './load-huandao-geography.mjs';
import {createHuandaoCarriageways,huandaoRoadHeightAt} from '../src/coast/carriageways.js';
import {trailProfile} from '../src/parks/linhai/scenery.js';
import {roadCircuits} from '../src/road-traffic-routes.js';
import {createIslandRoadNetwork} from '../src/island-road-network.js';
import {beachPromenade,tianquanLanding} from '../src/coast/access.js';
import {coastalCrossings,crossingGeometry} from '../src/coast/crossings.js';
import {xitouWalk} from '../src/coast/walk-connections.js';
import {sections} from '../src/coast/geometry.js';
import {exhibitionPortalCuts,tunnelLocal} from '../src/coast/exhibition-underpass.js';
import {yanwuBaichengJoins,yanwuBaichengRoadLevel} from '../src/yanwu-layout.js';
import {survey} from '../src/coast/layout.js';
import {fixtures} from '../src/city-night-lighting.js';
import {Group,MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {buildHuandao} from '../src/coast/scenery.js';
import {LampBatch,ObstacleIndex} from '../src/scenery-mesh.js';

const geo=await loadHuandaoGeography(),group=new Group(),lights=new LampBatch();
globalThis.document={createElement:()=>({getContext:()=>({fillText(){}})})};
buildHuandao(group,geo,new MeshStandardMaterial(),lights,new ObstacleIndex());
const mesh=group.children.at(-3),walk=group.children.at(-2);
assert(mesh.name.includes('机动车道'));
const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
const probe=(object,x,z)=>{ray.ray.origin.set(x,200,z);return ray.intersectObject(object)[0]?.point.y;};
const placedFixtures=Object.fromEntries(['boulevard','promenade'].map(name=>{
  const p=fixtures[name],stamp=[p.start,p.end,p.gain].map(v=>Math.round(255*v));
  let count=0;
  for(let i=0;i<lights.profiles.length;i+=3)if(stamp.every((v,j)=>v===lights.profiles[i+j]))count++;
  assert(count>0);return [name,count];
}));
const streets={};
for(const [id,path] of Object.entries(createHuandaoCarriageways(geo))){
  let minimum=Infinity,worldHits=0,points=0,worst=0,skinError=0,errorLocation,minCoast=Infinity;
  let tunnelCorners=0,hiddenPavement=0,maxRampGrade=0,minCut=Infinity,buriedRampPoints=0,roofClearance=Infinity;
  const {tube}=path;
  const approachCut=exhibitionPortalCuts.find(c=>c.tube===tube).approachLength;
  for(let s=.1;s<path.length;s+=1.5)for(const w of [-4.30,-2.175,0,2.175,4.30]){
    const {x,y,z,covered}=path.sample(s,w),height=huandaoRoadHeightAt(geo,x,z,id);
    assert(height!==null);
    if(Math.abs(y-height)>skinError)errorLocation={s,w,x,y,z,height};
    skinError=Math.max(skinError,Math.abs(y-height));
    const gap=y-geo.roadTerrainAt(x,z);
    minCoast=Math.min(minCoast,geo.coastDistance(x,z));
    const {s:local}=tunnelLocal(tube,x,z);
    if(covered || Math.hypot(x-5775,z-1290)<230 && local>=0 && local<=tube.length){
      tunnelCorners++;
      if(local>12&&local<tube.length-12)roofClearance=Math.min(roofClearance,-gap);
    }else if(Math.hypot(x-5775,z-1290)<230 && (local>-108&&local<0 || local>tube.length&&local<tube.length+108)){
      if(w===0)maxRampGrade=Math.max(maxRampGrade,Math.abs((path.sample(s+1).y-path.sample(s-1).y)/2));
      if(Math.abs(w)<=2.175 && Math.min(Math.abs(local),Math.abs(local-tube.length))>approachCut+3){
        minCut=Math.min(minCut,gap);
        if(gap<0)buriedRampPoints++;
      }
    }else if(gap<minimum && !covered){minimum=gap;worst=s;}
    points++;
  }
  for(let s=3;s<path.length;s+=367){
    const p=path.sample(s,2.175),hit=probe(mesh,p.x,p.z);
    if(p.covered)hiddenPavement++;
    assert(Math.abs(hit-p.y)<.1,JSON.stringify({p,hit,s}));worldHits++;
  }
  const seam=path.sample(id==='toWuyuan'?0:path.length),joint=id==='toWuyuan'?yanwuBaichengJoins.seaward:yanwuBaichengJoins.landward;
  const yanwuGap=Math.hypot(seam.x-joint[0],seam.z-joint[1],seam.y-yanwuBaichengRoadLevel(geo,...joint));
  assert(minimum>0 && minCoast>0 && skinError<.01 && yanwuGap<.001,JSON.stringify({id,minimum,worst,skinError,errorLocation,yanwuGap}));
  assert(tunnelCorners>600 && roofClearance>5 && buriedRampPoints===0,JSON.stringify({id,tunnelCorners,roofClearance,buriedRampPoints,minCut}));
  streets[id]={metres:path.length,points,minimumAboveTerrain:minimum,worldHits,skinError,minCoast,yanwuGap,
    tunnel:{length:tube.length,tunnelCorners,hiddenPavement,roofClearance,minCut,maxRampGrade,buriedRampPoints}};
}
const net=createIslandRoadNetwork(geo);
const undergroundTraffic=[127162349,106281059].map(id=>{
  const dir=id===127162349?'toWuyuan':'toBaicheng';
  const edges=[...net.edges.values()].filter(edge=>edge.way.id===id);
  let samples=0,maxError=0,minCover=Infinity;
  for(const edge of edges)for(let s=12;s<edge.length-12;s+=2)for(const lane of [0,1]){
    const p=net.onLane(edge,s,lane);
    const y=huandaoRoadHeightAt(geo,p.x,p.z,dir);
    assert(Number.isFinite(y));
    maxError=Math.max(maxError,Math.abs(y-p.y));
    minCover=Math.min(minCover,geo.roadTerrainAt(p.x,p.z)-p.y);
    samples++;
  }
  assert(samples>100 && maxError<.01 && minCover>5);
  return {id,samples,maxError,minCover};
});
const bus=roadCircuits(geo).find(r=>r.number==='29');
let busSamples=0,outside=0,maxBusError=0,worstBus;
for(let s=0;s<bus.path.length;s+=3){
  const {x,y,z,turn}=bus.path.sample(s);
  if(turn)continue;
  const top=huandaoRoadHeightAt(geo,x,z);
  if(top===null){outside++;continue;}
  if(Math.abs(y-top)>maxBusError)worstBus={s,x,z,y,top};
  maxBusError=Math.max(maxBusError,Math.abs(y-top));busSamples++;
}
assert(busSamples>100 && maxBusError<.08,JSON.stringify({busSamples,maxBusError,worstBus}));
const access=[tianquanLanding,...beachPromenade.map((p,i)=>i===0?p:p.map((v,k)=>(v+beachPromenade[i-1][k])/2))];
let minWalk=Infinity;
for(const [x,z] of access){
  const y=probe(walk,x+.003,z+.004)??probe(walk,x-.003,z-.004);
  assert(Number.isFinite(y),'missing walk '+[x,z]);
  minWalk=Math.min(minWalk,y-geo.roadTerrainAt(x,z));
}
assert(minWalk>0);
const ramp=trailProfile(geo).find(w=>w.source==='1236365801').rows[0];
const landingGap=Math.abs(ramp.y-probe(walk,...tianquanLanding));
assert(landingGap<.02);
assert.deepEqual(beachPromenade.at(-1),survey.walks.find(r=>r.id===1498618851).points.at(-1));
function shorelineTrack(line) {
  let min=Infinity,wet=0,count=0;
  for(const f of sections(line,2))for(const w of [-1.6,0,1.6]){
    const distance=geo.coastDistance(f.x+w*f.nx,f.z+w*f.nz);
    if(distance<0)wet++;
    min=Math.min(min,distance);
    count++;
  }
  return {count,wet,min};
}
const xitou={original:shorelineTrack(survey.walks.find(w=>w.id===231879645).points),revised:shorelineTrack(xitouWalk)};
assert(xitou.revised.wet===0);
const crossings=coastalCrossings.map(crossing=>{
  const {xy,limits}=crossingGeometry(geo,crossing);
  const [a,b,c,d]=limits(0),shoreSide=xy(d+4,0);
  assert(b-a>5 && d-c>5 && b<c && Number.isFinite(probe(walk,...xy((b+c)/2,0))),
    JSON.stringify({id:crossing.id,a,b,c,d}));
  return {id:crossing.id,stripWidths:[b-a,d-c],median:c-b,shoreSide};
});
console.log(JSON.stringify({streets,xitou,crossings,undergroundTraffic,bus:{onAsphalt:busSamples,outsideCarriageways:outside,maxBusError},path:{checks:access.length,minWalk,landingGap,landing:tianquanLanding,eastSeam:beachPromenade.at(-1)},placedFixtures},null,2));
