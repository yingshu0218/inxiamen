// Physical carriageway metadata shared by the street renderer and routed traffic.
import survey from './island-road-survey.json' with { type: 'json' };
import hillsideLanes from './south-hillside-lanes.json' with { type: 'json' };
import tapuLanes from './tapu-lanes.json' with { type: 'json' };
import jiafuLanes from './jiafu-lanes.json' with { type: 'json' };
import { correctedStreet, passageLane } from './island-street-repairs.js';
import crossingEdits from './island-crossing-edits.json' with { type: 'json' };
import { survey as coast } from './coast/layout.js';
import { tieHaicangApproach } from './haicang-layout.js';
import { wuyuanLanes } from './coast/wuyuan-layout.js';
import north from './coast/north.json' with { type: 'json' };
import {huandaoRoadHeightAt} from './coast/carriageways.js';
import { hubinRoadHeight,avenue,eastRoad } from './hubin-layout.js';
import { bridgeWaterFloor } from './mainland-street-surface.js';
import { createXianyueDesign } from './xianyue-viaduct.js';
import { neighborhoodWays, withNeighborhoodJoins } from './neighborhood-roads.js';

// Replace an isolated sharp vertex with a short quadratic fillet. Keep
// junctions and their node IDs fixed, and use the same path for traffic.
const cornerCuts=new Map([[1347536898,[3,9]],[652602321,[6,9]],[663114653,[3,8.5]]]);
function roundCorner(way,[i,reach]){
  const p=way.points[i];
  const toward=q=>{
    const f=reach/Math.hypot(q[0]-p[0],q[1]-p[1]);
    return p.map((v,k)=>v+(q[k]-v)*f);
  };
  const a=toward(way.points[i-1]),b=toward(way.points[i+1]);
  const points=[...way.points],segments=8;
  points.splice(i,1,...Array.from({length:segments+1},(_,j)=>{
    const t=j/segments;
    return p.map((x,k)=>a[k]*(1-t)**2+2*x*t*(1-t)+b[k]*t*t);
  }));
  return {...way,points,joins:way.joins.map(([j,node])=>[j>i?j+segments:j,node])};
}
const westJoints=new Map([[1123382134,0],[1132589719,1]]);
export const islandWays = survey.ways.map(way=>{
  const cut=cornerCuts.get(way.id);
  if(cut)return roundCorner(way,cut);
  const k=westJoints.get(way.id);
  if(k===undefined)return tieHaicangApproach(way);
  const points=[...way.points],i=k?0:points.length-1;
  points[i]=wuyuanLanes[k].points[0];
  return {...way,points};
});
export const islandTurnRestrictions = survey.restrictions;
export const xianyueDesign = createXianyueDesign(islandWays);
export const coastalWayIds = new Set(coast.roads.map(road => road.id));
const frontages = new Set(north.frontages.map(road => road.id));
const elevated = road => Boolean(road.flags & 1) || road.layer > 0;
const nodeLayer = new Map();
for (const way of islandWays) {
  for (const [,node] of way.joins) {
    const level = elevated(way) ? Math.max(1,way.layer) : 0;
    nodeLayer.set(node,Math.min(nodeLayer.get(node) ?? Infinity,level));
  }
}

// Exact surface-tile fragments only. Do not mask an overpass or new survey
// because it happens to be near a pedestrian crossing in plan view.
const crossingStarts = new Set(crossingEdits.map(([row])=>row[3]));
const crossingClips = new Map(crossingEdits.map(([row,keep])=>[row.join(','),keep]));
export function islandStreetRecords(records) {
  const changed = new Map(survey.tileChanges.map(([index,signature,fragments])=>[index,{signature,fragments}]));
  const result = [];
  function retain(row) {
    const active = passageLane(correctedStreet(row));
    if (active) result.push(active);
  }
  function append(row) {
    const clips = crossingStarts.has(row[3]) && crossingClips.get(row.join(','));
    if (!clips) retain(row);
    else for (const flat of clips) retain([...row.slice(0,3),...flat]);
  }
  for (const [index,record] of records.entries()) {
    const edit=changed.get(index);
    if (!edit || ![...record.slice(0,5),...record.slice(-2),record.length].every((v,i)=>v===edit.signature[i])) {
      append(record);
      continue;
    }
    for (const flat of edit.fragments) append([...record.slice(0,3),...flat]);
  }
  // Surveyed walking passages and local drives, rendered at ground level.
  // Keep them out of the through-traffic network.
  // An empty input rebuilds only the always-loaded arterial mesh.
  if (records.length) result.push(...[...hillsideLanes, ...jiafuLanes, ...tapuLanes].map(passageLane));
  for (const way of [...islandWays.map(withNeighborhoodJoins), ...neighborhoodWays]) {
    if (coastalWayIds.has(way.id) || frontages.has(way.id) || way.name==='五缘大桥') continue;
    const record=[way.kind,way.flags,way.layer,...way.points.flat()];
    record.way=way;
    result.push(record);
  }
  return result;
}

const stationCache=new WeakMap();
export function wayStations(way) {
  if(stationCache.has(way))return stationCache.get(way);
  const stations=[0];
  for (let i=1;i<way.points.length;i++) {
    const a=way.points[i-1],b=way.points[i];
    stations.push(stations[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]));
  }
  stationCache.set(way,stations);
  return stations;
}

export function westBridgeMouth(way,s){
  const k=westJoints.get(way?.id);
  if(k===undefined)return null;
  const distance=k?s:wayStations(way).at(-1)-s;
  if(distance>48)return null;
  const lane=wuyuanLanes[k],p=lane.points[0],dx=p[0]-lane.west[0],dz=p[1]-lane.west[1];
  const len=Math.hypot(dx,dz),sign=k?-1:1,blend=Math.max(0,1-distance/48);
  return {width:way.width+(18-way.width)*blend,nx:-sign*dz/len,nz:sign*dx/len,blend};
}

// Measured separation of opposite traces (metres). Do not move the shared
// OSM nodes. Shift the *rendered* half-road and the lane samples together.
const carriageways=new Map([
  [127474875,[[0,.85],[92,1.5],[159,2.6],[220,2.35],[274,1.96],[310,1.1]]],
  [177694998,[[0,1.1],[36,1.96],[90,2.35],[151,2.6],[218,1.5],[310,.85]]],
  [281236598,[[42,0],[76,1.3],[150,2.4],[228,1.6],[320,1.1],[365,0]]],
  [406438544,[[0,1.1],[103,1.6],[181,2.4],[252,1.3]]],
  [152284667,[[0,0],[36,.92],[60,0],[111,.25],[155,1.85],[175,3.0],[196.8,0]]],
  [1498662288,[[0,3.8],[40,1.85],[85,.25],[133,0],[157,.92],[194,0]]]
]);
function lineValue(samples,s){
  for(let i=1;i<samples.length;i++){
    const [a,b]=samples[i-1],[c,d]=samples[i];
    if(s<=c)return b+(d-b)*Math.max(0,(s-a)/(c-a));
  }
  return samples.at(-1)[1];
}
export function sectionWidth(way,s){
  if(way.id===152284667)return lineValue([[0,7.7],[175,7.7],[196.8,way.width]],s);
  return xianyueDesign.width(way,s);
}
export function medianOffset(way,s){
  // The two lanes start on a tapered split from the Yanwu main deck.
  if(way?.id===127162288)return -1.05*Math.max(0,1-s/19);
  const pair=carriageways.get(way?.id);
  if(pair)return lineValue(pair,s);
  if(!way?.outward)return 0;
  const stations=wayStations(way);
  let lo=0,hi=stations.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(stations[mid]<=s)lo=mid;else hi=mid;}
  const t=Math.max(0,Math.min(1,(s-stations[lo])/(stations[hi]-stations[lo]||1)));
  const existing=way.outward[lo]+t*(way.outward[hi]-way.outward[lo]);
  if(way.id===129252217 || way.id===128826876) {
    // The lane centrelines nearly coincide on the mid-block bend. Keep
    // the fitted station ends at the two independently drawn junctions.
    const x=way.points[lo][0]+(way.points[hi][0]-way.points[lo][0])*t;
    const shore=lineValue([[-2120,0],[-1950,2.8],[-1800,4.7],[-1640,3.1],[-1510,2.1],[-1320,0]],x);
    return existing+(way.id===129252217?shore:-shore)+lineValue([[-2060,0],[-1900,1.7],[-1760,2.25],[-1570,1.25],[-1370,1.7],[-1290,0]],x);
  }
  return existing;
}

export function roadLaneOffset(way,lane,width=way.width) {
  const total=way.lanes[0]+way.lanes[1];
  return (width-1)*(.5-(lane+.5)/total);
}

export const hubinSlip=129252325;
const shortBanks=new Map();
const bridgeLandings=new Set(islandWays.filter(w=>w.name==='湖滨北路' && elevated(w))
  .flatMap(w=>[w.joins[0][1],w.joins.at(-1)[1]]));
for(const way of islandWays.filter(w=>w.name==='湖滨北路' && !elevated(w))){
  const stations=wayStations(way);
  for(const [i,node] of way.joins)if(bridgeLandings.has(node)){
    if(!shortBanks.has(way.id))shortBanks.set(way.id,[]);
    shortBanks.get(way.id).push({s:stations[i],point:way.points[i]});
  }
}
export function bankLanding(way,s){
  return shortBanks.get(way.id)?.find(bank=>Math.abs(s-bank.s)<12);
}
const profiles=new WeakMap();
const rise=layer=>layer>0 ? 5.9+(layer-1)*5.1 : 0;
export function roadDeckHeight(geo,way,station,x,z) {
  const viaduct=xianyueDesign.deckHeight(geo,way,station);
  if(viaduct!==undefined)return viaduct;
  const terrain=geo.roadTerrainAt(x,z);
  if (coastalWayIds.has(way.id))return huandaoRoadHeightAt(geo,x,z)??terrain+.39;
  if(way.id===hubinSlip){
    const a=way.points[0],b=way.points.at(-1);
    const start=hubinRoadHeight(geo,avenue,...a,0)+.071;
    const end=hubinRoadHeight(geo,eastRoad,...b,eastRoad.nearest(...b).s)+.071;
    const t=Math.max(0,Math.min(1,station/wayStations(way).at(-1)));
    return start+(end-start)*t;
  }
  if (!elevated(way)) {
    if(way.id===128671324 && station<46){
      const [px,pz]=way.points[0],t=station/46;
      return geo.roadTerrainAt(px,pz)*(1-t)+geo.roadTerrainAt(px+12.285,pz+44.33)*t+.39;
    }
    const bank=bankLanding(way,station);
    if(bank) return terrain+.39+(geo.roadTerrainAt(...bank.point)-terrain)*(1-Math.abs(station-bank.s)/12);
    return terrain+.39;
  }
  let profile=profiles.get(way);
  if (!profile) {
    const stations=wayStations(way);
    const deckLayer=Math.max(1,way.layer);
    profile={lift:rise(deckLayer), length:stations.at(-1), approach:[]};
    for (const [index,node] of way.joins) {
      if (nodeLayer.get(node)<deckLayer) profile.approach.push([stations[index],rise(nodeLayer.get(node))]);
    }
    profiles.set(way,profile);
  }
  let lift=profile.lift;
  for (const [s,h] of profile.approach) lift=Math.min(lift,h+Math.abs(s-station)*.081);
  // Short water crossings span the two banks even when the underlying DEM
  // dips below sea level. This also serves offline callers before meshing.
  const t=station/profile.length;
  const bank=geo.roadTerrainAt(...way.points[0])*(1-t)+geo.roadTerrainAt(...way.points.at(-1))*t;
  if(way.name==='湖滨北路' && profile.length<50)return bank+.39;
  // Two links meet on the same Changan deck. Blend their crossfalls
  // while they share the slab instead of sampling two separate DEM ridges.
  if((way.id===127474861 || way.id===346692341) && station<162){
    const q=Math.max(0,Math.min(1,(162-station)/55));
    const datum=geo.roadTerrainAt(-2133.4+station*.265,-7635.7+station*.964);
    return terrain+(datum-terrain)*q+lift+.39;
  }
  if(way.id===346692345){
    const distance=Math.abs(station-wayStations(way)[2]);
    if(distance<17)lift*=distance/17;
  }
  const spanFloor=profile.length<50 ? bank : -Infinity;
  return Math.max(terrain+lift,spanFloor,bridgeWaterFloor(geo,x,z))+.39;
}

// A bridge over an arterial uses its existing span instead of a pier in a lane.
const underRoads=new Map();
for (const road of islandWays) {
  for (let i=1;i<road.points.length;i++) {
    const [x,z]=road.points[i-1],[ex,ez]=road.points[i],dx=ex-x,dz=ez-z,len=Math.hypot(dx,dz);
    if (!len) continue;
    const half=road.width/2+1.3, seg={x,z,ux:dx/len,uz:dz/len,len,half,road};
    for(let a=Math.floor((Math.min(x,ex)-half)/80);a<=Math.floor((Math.max(x,ex)+half)/80);a++)
      for(let b=Math.floor((Math.min(z,ez)-half)/80);b<=Math.floor((Math.max(z,ez)+half)/80);b++){
        const key=a*4096+b;
        if(!underRoads.has(key))underRoads.set(key,[]);
        underRoads.get(key).push(seg);
      }
  }
}
// A mast on one shoulder must not rise through an adjacent ramp or
// through the upper deck. Test both levels near crossover mouths.
export function overlapsCarriageway(way,x,z) {
  return underRoads.get(Math.floor(x/80)*4096+Math.floor(z/80))?.some(s=>{
    if(s.road.id===way?.id)return false;
    const d=Math.max(0,Math.min(s.len,(x-s.x)*s.ux+(z-s.z)*s.uz));
    return Math.hypot(x-s.x-d*s.ux,z-s.z-d*s.uz)<s.road.width*.5+.28;
  });
}
export function pierOverRoad(way,x,z) {
  return underRoads.get(Math.floor(x/80)*4096+Math.floor(z/80))?.some(s=>{
    if (s.road.layer>=Math.max(1,way.layer) || s.road.id===way.id) return false;
    const d=Math.max(0,Math.min(s.len,(x-s.x)*s.ux+(z-s.z)*s.uz));
    return Math.hypot(x-s.x-d*s.ux,z-s.z-d*s.uz)<s.half;
  });
}

// The four outer edges of two rotated carriageway caps leave wedge-shaped
// holes. Pave the convex junction mouth just below both abutting asphalt strips.
export function groundJunctions(records) {
  const nodes=new Map();
  for(const {way} of records){
    if(!way || (elevated(way) && way.name!=='湖滨北路' && way.id!==128826944) || way.layer<0)continue;
    for(const [i,id] of way.joins){
      let item=nodes.get(id);
      const [x,z]=way.points[i];
      if(!item){item={x,z,ways:0,points:[]};nodes.set(id,item);}
      item.ways++;
      for(const j of [i-1,i+1]){
        if(!way.points[j])continue;
        const dx=way.points[j][0]-x,dz=way.points[j][1]-z,len=Math.hypot(dx,dz);
        if(!len)continue;
        for(const side of [-1,1]){
          const r=side*(way.width/2-.25);
          // A narrow joint fills the wedge between the differently angled
          // end planes. Keep the sloping bank clear of a full junction disc.
          const mouth=bridgeLandings.has(id) ? .38 : Math.min(9,way.width*.8,len*.7);
          item.points.push([x+(mouth*dx-r*dz)/len,z+(mouth*dz+r*dx)/len]);
        }
      }
    }
  }
  const rings=[];
  for(const [id,{x,z,ways,points}] of nodes){
    // Jinqiao meets the two surveyed Hubin North carriageways at these nodes.
    // The dedicated T already owns their junction surface and wheel contacts.
    if(id===1422596950 || id===1426438064)continue;
    if(ways<2||points.length<3)continue;
    points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const chain=arr=>{
      const hull=[];
      for(const p of arr){
        while(hull.length>1){
          const a=hull.at(-2),b=hull.at(-1);
          if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>.001)break;
          hull.pop();
        }
        hull.push(p);
      }
      hull.pop();return hull;
    };
    const ring=[...chain(points),...chain(points.toReversed())];
    if(ring.length>=3)rings.push({id,x,z,ring,bank:bridgeLandings.has(id)});
  }
  return rings;
}
