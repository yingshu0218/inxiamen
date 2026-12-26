// Directed public surface-road routes. x east, z south, y finished pavement;
// all lengths are metres. Lane zero is the rightmost lane in travel direction.
import { rampJoint } from './xiangan-joints.js';
import { measuredPath } from './measured-path.js';
import { hubinApproach,hubinRoadHeight } from './hubin-layout.js';
import { wuyuanBridgeRows } from './coast/wuyuan-bridge.js';
import { neighborhoodRoutedWays, neighborhoodTurnRestrictions, withNeighborhoodJoins } from './neighborhood-roads.js';
import { streetHeightAt as pavementHeightAt } from './road-pavement.js';
import { createHuandaoCarriageways,huandaoRoadHeightAt } from './coast/carriageways.js';
import { islandWays, islandTurnRestrictions, coastalWayIds, roadDeckHeight, roadLaneOffset, wayStations, medianOffset, sectionWidth, westBridgeMouth } from './island-road-surface.js';

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const mix=(a,b,t)=>a+(b-a)*t;
const defaultLocalSeconds=14*3600+44*60;
const westGateOut=128827113, westGateIn=128827138, westGateMedian=1347296156, westGateReturn=151180318;
const outboundStart=islandWays.find(w=>w.id===westGateOut).joins.find(([,node])=>node===2310016137)[0];
const inboundEnd=islandWays.find(w=>w.id===westGateIn).joins.find(([,node])=>node===2310016321)[0];

function westGatePeriod(localSeconds) {
  const minute=((localSeconds%86400+86400)%86400)/60;
  if (minute>=480 && minute<570) return 'inbound';
  if (minute>=1050 && minute<1140) return 'outbound';
  return 'offPeak';
}

function permitsEdge(edge,period) {
  return period==='offPeak' || !edge.westGate || period===edge.westGate;
}
function buildGraph(ways, restrictions) {
  const edges=new Map(),outgoing=new Map(),banned=new Map();
  for(const [node,from,to,type] of restrictions){
    const key=node+'/'+from;
    if(!banned.has(key))banned.set(key,[]);
    banned.get(key).push({to,type});
  }
  for(const way of ways){
    const stations=wayStations(way);
    for(let i=1;i<way.joins.length;i++){
      const [a,nodeA]=way.joins[i-1],[b,nodeB]=way.joins[i];
      const path=measuredPath(way.points.slice(a,b+1));
      if(path.length<.05)continue;
      for(const sign of [1,-1]){
        // The west end of Cailing Road is divided up to the junction
        // at 13724255606. Its westbound carriageway is way 1498662288.
        const divided=way.id===152284667 && a===0 && nodeB===13724255606;
        const lanes=divided ? (sign===1 ? 2 : 0) : way.lanes[sign===1?0:1];
        if(!lanes)continue;
        const id=way.id+'/'+a+'/'+sign,from=sign===1?nodeA:nodeB,to=sign===1?nodeB:nodeA;
        let westGate;
        if ((way.id===westGateOut && a>=outboundStart) || way.id===westGateMedian) westGate='outbound';
        if (way.id===westGateIn && b<=inboundEnd) westGate='inbound';
        if (way.id===westGateReturn) westGate='circulation';
        const edge={id,way,from,to,path,length:path.length,base:stations[a],sign,lanes,westGate,divided};
        edges.set(id,edge);
        if(!outgoing.has(from))outgoing.set(from,[]);
        outgoing.get(from).push(edge);
      }
    }
  }
  return {edges,outgoing,banned};
}
const arterialGraph=buildGraph(islandWays,islandTurnRestrictions);
let neighborhoodGraph;

function allowsTurn(from,to,period,banned) {
  if (from.from===to.to || from.to!==to.from || !permitsEdge(from,period) || !permitsEdge(to,period)) return false;
  return !banned.get(from.to+'/'+from.way.id)?.some(rule=>
    rule.type.startsWith('only_') ? rule.to!==to.way.id : rule.to===to.way.id);
}

function shortest(first,last,period,{outgoing,banned},forceLoop=false) {
  if(first===last && !forceLoop)return [first];
  const queue=[[0,first]],dist=new Map([[first,0]]),prev=new Map();
  while(queue.length){
    let best=0;
    for(let i=1;i<queue.length;i++)if(queue[i][0]<queue[best][0])best=i;
    const [cost,current]=queue[best];
    queue[best]=queue.at(-1);queue.pop();
    if(cost!==dist.get(current))continue;
    for(const next of outgoing.get(current.to) ?? []){
      if(!allowsTurn(current,next,period,banned))continue;
      if(next===last){
        const path=[current,next];
        while(path[0]!==first)path.unshift(prev.get(path[0]));
        return path;
      }
      const d=cost+next.length+(current.way.name!==next.way.name ? 7 : 0);
      if(d>=(dist.get(next)??Infinity))continue;
      prev.set(next,current);dist.set(next,d);queue.push([d,next]);
    }
  }
  return null;
}

// Named anchors also specify a heading, so a nearby opposite carriageway
// cannot win just because the source address falls on its side of the road.
const anchor=(name,x,z,ux,uz)=>({name,x,z,ux,uz});
const hE=anchor('湖滨北路',-3550,-350,1,-.3),hW=anchor('湖滨北路',-690,-1220,-1,.3);
const lE=anchor('莲前西路',-645,90,1,0),lW=anchor('莲前西路',2160,55,-1,0);
const cE=anchor('环岛南路',-1580,5365,1,.4),cW=anchor('环岛东路',6650,-1850,0,1);
const flip=p=>({...p,ux:-p.ux,uz:-p.uz});
const onWay=(wayId,x,z,ux,uz)=>({wayId,x,z,ux,uz});
const qianpuEastApproach=onWay(1353914881,4472,-357,-1,-.4);
const qianpuNorthbound=onWay(406438541,4408,-580,.25,-1);
const corridors={
  'hubin-east':[hE,flip(hW)],'hubin-west':[hW,flip(hE)],
  'lianqian-east':[lE,flip(lW)],'lianqian-west':[lW,flip(lE)],
  'huandao-east':[cE,flip(cW)],'huandao-west':[cW,flip(cE)],
  'hubin-to-coast':[hE,lE,anchor('莲前东路',4650,790,1,.5),flip(cW)],
  'huandao-coastal-loop':[anchor('环岛南路',-1460,5425,1,0),anchor('环岛南路',1200,5180,1,0),
    anchor('环岛南路',-1460,5425,-1,0),anchor('环岛南路',-1460,5425,1,0)],
  'qianpu-right-turn':[qianpuEastApproach,qianpuNorthbound],
  'qianpu-local-loop':[qianpuEastApproach,qianpuNorthbound,qianpuEastApproach],
  'ruijing-software-jfc':[
    anchor('莲前东路',2910,125,1,.25),anchor('洪莲路',3104,-89,.25,-1),
    anchor('蔡岭路',4050,-468,1,.23),anchor('前埔路',4410,-600,.25,-1),
    anchor('金山路',4590,-1318,0,-1),anchor('观日路',4812,-1271,1,.6),
    anchor('前埔东路',5170,-727,-.45,1),anchor('吕岭路',5800,-250,1,.4),
    anchor('环岛东路',6220,510,.45,-1),
  ],
  'xianyue-east':[onWay(472104830,-4010,-1427,1,.4),onWay(1467507535,5200,-3504,.7,-1)],
  'xianyue-west':[onWay(281268620,5180,-3490,-.7,1),onWay(472104828,-4190,-1540,-1,-.5)],
  'xianyue-fanghu-exit':[onWay(177694926,2778,-2438,-1,0),onWay(406441762,2512,-2590,0,-1)],
};

function nearest({x,z,name,wayId,ux=0,uz=0},edges) {
  let best=null,distance=Infinity;
  for(const edge of edges.values()){
    if(name && name!==edge.way.name)continue;
    if(wayId!==undefined && wayId!==edge.way.id)continue;
    const p=edge.path.nearest(x,z);
    if((ux||uz) && (ux*p.ux+uz*p.uz)*edge.sign<.47*Math.hypot(ux,uz))continue;
    if(p.distance<distance){distance=p.distance;best={edge,s:edge.sign>0?p.s:edge.length-p.s,distance};}
  }
  return best;
}

function coastStationMap(roads){
  const mapping=new Map();
  for(const road of Object.values(roads)){
    const ends=new Map(road.frames.map(f=>[f.x.toFixed(1)+','+f.z.toFixed(1),f.distance]));
    const station=([x,z])=>{
      const exact=ends.get(x.toFixed(1)+','+z.toFixed(1));
      if(exact!==undefined)return exact;
      let min=Infinity,at=0;
      for(const f of road.frames){
        const d=(x-f.x)**2+(z-f.z)**2;
        if(d<min){min=d;at=f.distance;}
      }
      return min<2 ? at : undefined;
    };
    for(const way of islandWays.filter(w=>coastalWayIds.has(w.id))){
      const begin=station(way.points[0]),end=station(way.points.at(-1));
      if(begin!==undefined && end>begin)mapping.set(way.id,{begin,scale:(end-begin)/wayStations(way).at(-1),road});
    }
  }
  return mapping;
}

// A short cubic follows the two entering lane tangents inside the intersection.
function turnBetween(a,b,fit){
  const distance=Math.hypot(b.x-a.x,b.z-a.z), reach=distance*(fit?.tangent??.38);
  const points=[];
  for(let i=1,count=Math.max(2,Math.ceil(distance/(fit?.step??1.8)));i<count;i++){
    const t=i/count,u=1-t;
    const component=(p,q,dp,dq)=>u**3*p+3*u*u*t*(p+dp*reach)+3*u*t*t*(q-dq*reach)+t**3*q;
    points.push({...a,x:component(a.x,b.x,a.ux,b.ux),z:component(a.z,b.z,a.uz,b.uz),y:mix(a.y,b.y,t),turn:true});
  }
  return points;
}

export function createIslandRoadNetwork(geo, { neighborhoods = false } = {}) {
  const graph=neighborhoods ? (neighborhoodGraph ??= buildGraph(
    [...islandWays.map(withNeighborhoodJoins), ...neighborhoodRoutedWays],
    [...islandTurnRestrictions, ...neighborhoodTurnRestrictions])) : arterialGraph;
  const {edges,banned}=graph;
  const locate=anchor=>nearest(anchor,edges);
  const coast=coastStationMap(createHuandaoCarriageways(geo)), cache=new Map();
  const wuyuan=wuyuanBridgeRows((x,z)=>Math.max(.89,geo.heightAt(x,z)));
  const wuyuanLength=wuyuan.at(-1).s;
  function onLane(edge,s,requested){
    const way=edge.way,sign=edge.sign,local=sign>0?s:edge.length-s;
    const lane=clamp(requested,0,edge.lanes-1);
    const p=edge.path.sample(local),a=edge.path.sample(local-1.3),b=edge.path.sample(local+1.3);
    const norm=Math.hypot(b.x-a.x,b.z-a.z)||1;
    let ux=(b.x-a.x)/norm*sign,uz=(b.z-a.z)/norm*sign;
    const station=edge.base+local;
    const mouth=westBridgeMouth(way,station);
    const width=mouth?.width??sectionWidth(way,station);
    const d=(edge.divided ? 1.675-3.35*lane : roadLaneOffset(way,lane,width))+sign*medianOffset(way,station);
    let x=p.x-uz*d,z=p.z+ux*d,y;
    const coastal=coast.get(way.id);
    if(coastal){
      const road=coastal.road,distance=coastal.begin+station*coastal.scale;
      const frames=road.frames;
      let lo=0,hi=frames.length-1;
      while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m].distance<=distance)lo=m;else hi=m;}
      const a=frames[lo],b=frames[hi],t=clamp((distance-a.distance)/(b.distance-a.distance),0,1);
      const outside=mix(a.half,b.half,t),inside=mix(a.innerHalf??a.half,b.innerHalf??b.half,t);
      const offset=mix(outside/2,-inside/2,lane);
      const at=road.sample(distance,offset);
      const previous=road.sample(distance-1.3,offset),next=road.sample(distance+1.3,offset);
      const span=Math.hypot(next.x-previous.x,next.z-previous.z);
      if(span>0){ux=(next.x-previous.x)/span*sign;uz=(next.z-previous.z)/span*sign;}
      ({x,y,z}=at);
    }else if(way.name==='五缘大桥'){
      const k=way.id===127162502?0:1;
      const s=wuyuanLength*(k ? 1-local/edge.length : local/edge.length);
      let i=1;
      while(i<wuyuan.length-1 && wuyuan[i].s<s)i++;
      const a=wuyuan[i-1],b=wuyuan[i],t=(s-a.s)/(b.s-a.s);
      const offset=(k?-1:1)*(1-lane)*(4.13+1.47*clamp(1-s/48,0,1));
      const point=f=>{
        const [cx,cz]=f.lanes[k],[nx,nz]=f.normals[k];
        const x=cx+nx*offset,z=cz+nz*offset,west=clamp(1-f.s/32,0,1);
        const crossfall=west*(geo.roadTerrainAt(x,z)-Math.max(.89,geo.heightAt(cx,cz)));
        return [x,f.height[k]+crossfall+.026*(1-west),z];
      };
      const start=point(a),end=point(b);
      [x,y,z]=start.map((v,i)=>mix(v,end[i],t));
    }else{
      y=roadDeckHeight(geo,way,station,x,z);
      const joint=rampJoint(geo,way.id,station);
      if(joint){
        x=mix(x,joint.x,joint.blend);
        z=mix(z,joint.z,joint.blend);
        y=mix(y,joint.h,joint.grade);
        // The blend itself changes the direction of travel. Differentiate
        // the final centre line, including that lateral displacement.
        const along=(point,delta)=>{
          const j=rampJoint(geo,way.id,station+delta);
          return j ? [mix(point.x,j.x,j.blend),mix(point.z,j.z,j.blend)] : [point.x,point.z];
        };
        const [x0,z0]=along(a,-1.3),[x1,z1]=along(b,1.3);
        const length=Math.hypot(x1-x0,z1-z0)||1;
        ux=(x1-x0)/length;uz=(z1-z0)/length;
      }
      const approach=hubinApproach(way,p.x,p.z,ux,uz);
      if(approach){
        const offset=(1-Math.min(2,lane))*10.64/3;
        x=mix(x,approach.x-approach.uz*offset,approach.blend);
        z=mix(z,approach.z+approach.ux*offset,approach.blend);
        y=mix(y,hubinRoadHeight(geo,approach.path,x,z,approach.s)+.071,approach.blend);
      }
    }
    if(!coastal){
      const paved=pavementHeightAt(geo,x,z,y);
      // This Yanwu off-ramp follows the independent viaduct, whose grade
      // is determined by its landing rather than the DEM below the bridge.
      if(paved!==null && (way.id===177433002 || Math.abs(paved-y)<3.6))y=paved;
    }
    return {x,y,z,ux,uz,heading:Math.atan2(ux,-uz),lane:Math.round(lane),roadName:way.name,wayId:way.id,edgeId:edge.id};
  }

  function makeTrip(sequence,firstS,lastS,lane){
    const points=[], ids=sequence.map(e=>e.id);
    const turningFits=sequence.slice(1).map((after,i)=>{
      const before=sequence[i];
      // The independent east-approach lane turns around a broad curb
      // return, well before the two mapped centre axes actually meet.
      if(before.way.id===1353914881 && before.sign===-1 &&
        after.way.id===406438541 && before.to===13724255627)
        return {approach:23,departure:24,tangent:.48,step:.8};
      if (before.way.id !== after.way.id && (before.way.neighborhood || after.way.neighborhood)) {
        return {
          approach: Math.min(7, before.way.width * .66),
          departure: Math.min(7, after.way.width * .66),
          tangent: .42,
          step: .65,
        };
      }
      return null;
    });
    const bearings=sequence.slice(1).map((after,i)=>{
      const before=sequence[i],a=before.path.sample(before.sign>0?before.length:0);
      const b=after.path.sample(after.sign>0?0:after.length);
      return Math.atan2((a.ux*b.uz-a.uz*b.ux)*before.sign*after.sign,
        (a.ux*b.ux+a.uz*b.uz)*before.sign*after.sign);
    });
    // A divided intersection can split the last approach into several very short
    // OSM edges. Select the turning lane before the first of those splits.
    const turns=bearings.map(v=>Math.abs(v)>.45?Math.sign(v):0);
    const outgoingTurns=turns.slice();
    for(let i=1;i<turns.length;i++)if(outgoingTurns[i-1] && !turns[i] && sequence[i].length<28)
      outgoingTurns[i]=outgoingTurns[i-1];
    for(let i=turns.length-1;i>0;i--)if(turns[i] && !turns[i-1] && sequence[i].length<28)turns[i-1]=turns[i];
    for(let i=0;i<sequence.length;i++){
      const e=sequence[i],start=i===0?firstS:0,end=i===sequence.length-1?lastS:e.length;
      const trim=angle=>angle===undefined?0:Math.min(14,3+10*Math.abs(Math.sin(angle/2)));
      const head=turningFits[i-1]?.departure??trim(bearings[i-1]);
      const tail=turningFits[i]?.approach??trim(bearings[i]);
      const scale=Math.min(1,(end-start)*.88/(head+tail||1));
      const lo=start+head*scale,hi=end-tail*scale;
      const turnLane=turn=>!turn ? lane : turn>0 ? 0 : e.lanes-1;
      const entering=turnLane(turns[i-1]||outgoingTurns[i-1]),leaving=turnLane(turns[i]||outgoingTurns[i]);
      const blend=v=>{const f=clamp(v,0,1);return f*f*(3-2*f);};
      const position=d=>{
        const base=clamp(lane,0,e.lanes-1);
        const change=Math.min(48,Math.max(.1,(hi-lo)*.5));
        const target=hi-lo<45 ? mix(entering,leaving,blend((d-lo)/Math.max(.01,hi-lo))) : base+(entering-base)*blend(1-(d-lo)/change)+(leaving-base)*blend(1-(hi-d)/change);
        return onLane(e,d,target);
      };
      const first=position(lo);
      if(points.length)points.push(...turnBetween(points.at(-1),first,turningFits[i-1]));
      points.push(first);
      const count=Math.ceil((hi-lo)/4);
      for(let j=1;j<=count;j++)points.push(position(mix(lo,hi,j/count)));
    }
    const distances=[0];
    for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
    const length=distances.at(-1);
    function sample(distance){
      const s=clamp(distance,0,length);
      let lo=0,hi=points.length-1;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(distances[mid]<=s)lo=mid;else hi=mid;}
      const a=points[lo],b=points[hi],len=distances[hi]-distances[lo],t=len?(s-distances[lo])/len:0;
      const ux=len?(b.x-a.x)/len:a.ux,uz=len?(b.z-a.z)/len:a.uz;
      const result={...(t<.5?a:b),x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),ux,uz,heading:Math.atan2(ux,-uz)};
      const height=coastalWayIds.has(result.wayId) ? huandaoRoadHeightAt(geo,result.x,result.z) :
        pavementHeightAt(geo,result.x,result.z,result.y);
      if(height!==null && Math.abs(height-result.y)<3.6)result.y=height;
      return result;
    }
    return {length,sample,edgeIds:ids};
  }

  function trip(anchors,lane=0,{localSeconds=defaultLocalSeconds}={}){
    if(anchors.length<2)return null;
    const period=westGatePeriod(localSeconds);
    const stops=anchors.map(p=>p.edge ? p : locate(p));
    if(stops.some(s=>!s || !permitsEdge(s.edge,period)))return null;
    const route=[stops[0].edge];
    for(let i=1;i<stops.length;i++){
      const a=stops[i-1],b=stops[i],part=shortest(a.edge,b.edge,period,graph,a.edge===b.edge && b.s<a.s);
      if(!part)return null;
      route.push(...part.slice(1));
    }
    return makeTrip(route,stops[0].s,stops.at(-1).s,lane);
  }
  function corridor(key,lane=0,{localSeconds=defaultLocalSeconds}={}){
    const id=key+'/'+lane+'/'+westGatePeriod(localSeconds);
    if(!corridors[key])return null;
    if(!cache.has(id))cache.set(id,trip(corridors[key],lane,{localSeconds}));
    return cache.get(id);
  }
  return {edges,nearest:locate,trip,corridor,onLane,
    canTurn:(from,to,{localSeconds=defaultLocalSeconds}={})=>allowsTurn(from,to,westGatePeriod(localSeconds),banned)};
}
