// World coordinates and station distances are metres. Positive offset is to the
// driver's right. Both directions retain their own mapped centrelines.
import {survey} from './layout.js';
import north from './north.json' with {type:'json'};
import {easedLine,sections} from './geometry.js';
import {exhibitionTunnel,exhibitionPortalCuts,trenchPosition,tunnelRoadSection} from './exhibition-underpass.js';
import {yanwuBaichengJoins,yanwuBaichengNormals,yanwuBaichengRoadLevel} from '../yanwu-layout.js';
import {fixtures,addFixture} from '../city-night-lighting.js';
import {pathTube} from '../landmark-haicang.js';

const directions={
  toWuyuan:[1329802046,653506329,441651574,564051892,127162349,127162599],
  toBaicheng:[128826879,1467507558,106281059,106281071,472075025,1329802045],
};
const mix=(a,b,t)=>a+(b-a)*t;

// Some mapped divided-road centres are less than six metres apart at
// Zhenzhuwan. Keep the inner shoulder on its own side of the median.
function opposingDistance(ids){
  const bins=new Map();
  for(const {id,points} of survey.roads){
    if(ids.includes(id))continue;
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z,length2=dx*dx+dz*dz;
      if(!length2)continue;
      for(let u=Math.floor((Math.min(x,x+dx)-15)/64);u<=Math.floor((Math.max(x,x+dx)+15)/64);u++)
        for(let v=Math.floor((Math.min(z,z+dz)-15)/64);v<=Math.floor((Math.max(z,z+dz)+15)/64);v++){
          const key=u*4096+v;
          if(!bins.has(key))bins.set(key,[]);
          bins.get(key).push({x,z,dx,dz,length2});
        }
    }
  }
  return (x,z)=>{
    let nearest=Infinity;
    for(const p of bins.get(Math.floor(x/64)*4096+Math.floor(z/64))??[]){
      const t=Math.max(0,Math.min(1,((x-p.x)*p.dx+(z-p.z)*p.dz)/p.length2));
      nearest=Math.min(nearest,Math.hypot(x-p.x-t*p.dx,z-p.z-t*p.dz));
    }
    return nearest;
  };
}

function carriageway(ids,geo){
  const spacing=opposingDistance(ids),points=[],protectedPoints=survey.markedCrossings.map(row=>row.center);
  const towardsWuyuan=ids===directions.toWuyuan;
  const tube=exhibitionTunnel[towardsWuyuan?0:1];
  const base=geo.islandSurfaceHeightAt??geo.roadTerrainAt;
  for(const id of ids){
    const line=survey.roads.find(r=>r.id===id).points;
    protectedPoints.push(line[0],line.at(-1));
    points.push(...(points.length?line.slice(1):line));
  }
  const joint=north.abutments.find(a=>ids.includes(a.road)),atStart=joint.end==='first';
  points[atStart?0:points.length-1]=joint.bridge;
  const yanwuIndex=towardsWuyuan?0:points.length-1;
  points[yanwuIndex]=towardsWuyuan?yanwuBaichengJoins.seaward:yanwuBaichengJoins.landward;
  protectedPoints.push(points[towardsWuyuan?1:points.length-2]);
  const frames=sections(easedLine(points,{protectedPoints}),5);
  const tip=frames[atStart?0:frames.length-1],yanwu=frames[yanwuIndex===0?0:frames.length-1];
  const dx=joint.bridge[0]-joint.next[0],dz=joint.bridge[1]-joint.next[1],len=Math.hypot(dx,dz);
  tip.nx=(atStart?-dz:dz)/len;tip.nz=(atStart?dx:-dx)/len;
  const normal=yanwuBaichengNormals[towardsWuyuan?0:1];
  const sign=towardsWuyuan?1:-1;
  [yanwu.nx,yanwu.nz]=normal.map(v=>v*sign);
  const bridgeBase=Math.max(.89,geo.heightAt(...joint.bridge));
  for(const f of frames){
    const blend=Math.max(0,1-Math.abs(f.distance-tip.distance)/48);
    f.half=4.35+1.85*blend;
    f.innerHalf=Math.min(f.half,Math.max(.9,spacing(f.x,f.z)/2-.36));
    const yanwuBlend=Math.max(0,1-Math.abs(f.distance-yanwu.distance)/26);
    const nearTunnel=f.x>5600 && f.x<6000 && f.z>1060 && f.z<1530;
    const tunnel=nearTunnel?tunnelRoadSection(tube,f.x,f.z,base):null;
    f.covered=tunnel?.covered??false;
    const edge=offset=>{
      const x=f.x+offset*f.nx,z=f.z+offset*f.nz;
      const surface=mix(Math.max(.89,geo.roadTerrainAt(x,z)),bridgeBase,blend)+.46-.044*blend;
      const street=yanwuBlend?mix(surface,yanwuBaichengRoadLevel(geo,x,z),yanwuBlend):surface;
      const y=tunnel?mix(Math.max(.89,base(x,z))+.46,tunnel.level,tunnel.blend):street;
      return [x,y,z];
    };
    f.edges=[edge(-f.innerHalf-.25-.35*blend),edge(-f.innerHalf),edge(0),edge(f.half),edge(f.half+.25+.35*blend)];
  }
  const length=frames.at(-1).distance;
  function sample(distance,offset=0){
    const s=Math.max(0,Math.min(length,distance));
    let lo=0,hi=frames.length-1;
    while(hi-lo>1){const m=(lo+hi)>>1;if(frames[m].distance<=s)lo=m;else hi=m;}
    const a=frames[lo],b=frames[hi],t=(s-a.distance)/(b.distance-a.distance);
    const width=offset<0?mix(a.innerHalf,b.innerHalf,t):mix(a.half,b.half,t),side=offset<0?1:2;
    const u=Math.max(0,Math.min(1,offset/width+(offset<0?1:0)));
    // Use the same diagonal as MeshBatch.top for each half of the asphalt.
    const xyz=a.edges[side].map((v,k)=>u>=t?(1-u)*v+(u-t)*a.edges[side+1][k]+t*b.edges[side+1][k]:
      (1-t)*v+u*b.edges[side+1][k]+(t-u)*b.edges[side][k]);
    return {x:xyz[0],y:xyz[1],z:xyz[2],heading:Math.atan2(b.x-a.x,a.z-b.z),covered:a.covered&&b.covered};
  }
  return {frames,length,sample,tube};
}

const cache=new WeakMap();
export function createHuandaoCarriageways(geo){
  if(cache.has(geo))return cache.get(geo).directions;
  const routes=Object.fromEntries(Object.entries(directions).map(([name,ids])=>[name,carriageway(ids,geo)]));
  const bins=new Map();
  for(const [direction,{frames}] of Object.entries(routes))for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i];
    const xs=[a.x,b.x],zs=[a.z,b.z];
    for(let cx=Math.floor((Math.min(...xs)-7)/64);cx<=Math.floor((Math.max(...xs)+7)/64);cx++)
      for(let cz=Math.floor((Math.min(...zs)-7)/64);cz<=Math.floor((Math.max(...zs)+7)/64);cz++){
        const key=cx*4096+cz;
        if(!bins.has(key))bins.set(key,[]);
        bins.get(key).push([a,b,direction]);
      }
  }
  cache.set(geo,{directions:routes,bins});
  return routes;
}

// Returns the actual asphalt height, or null outside either carriageway.
export function huandaoRoadHeightAt(geo,x,z,direction){
  if(!cache.has(geo))createHuandaoCarriageways(geo);
  const cell=cache.get(geo).bins.get(Math.floor(x/64)*4096+Math.floor(z/64));
  for(const [a,b,name] of cell??[]){
    if(direction&&name!==direction)continue;
    for(const j of [1,2]){
      const p=a.edges[j],q=a.edges[j+1],r=b.edges[j+1],s=b.edges[j];
      for(const [v,w] of [[q,r],[r,s]]){
        const dx=v[0]-p[0],dz=v[2]-p[2],ex=w[0]-p[0],ez=w[2]-p[2],det=dx*ez-dz*ex;
        if(Math.abs(det)<1e-7)continue;
        const t=((x-p[0])*ez-(z-p[2])*ex)/det,u=(dx*(z-p[2])-dz*(x-p[0]))/det;
        if(t>=-1e-7&&u>=-1e-7&&t+u<=1.0000001)return p[1]+t*(v[1]-p[1])+u*(w[1]-p[1]);
      }
    }
  }
  return null;
}

function drawExhibitionLining(details,road,geo){
  const {tube,frames,sample}=road;
  const start=frames.find(f=>Math.hypot(f.x-tube.a[0],f.z-tube.a[1])<.001).distance;
  const finish=frames.find(f=>Math.hypot(f.x-tube.b[0],f.z-tube.b[1])<.001).distance;
  const cuts=exhibitionPortalCuts.filter(cut=>cut.tube===tube);
  const half=cuts[0].halfWidth;
  const roadAt=s=>start+(finish-start)*s/tube.length;
  const floor=s=>sample(roadAt(s)).y;
  const base=geo.islandSurfaceHeightAt??geo.roadTerrainAt;
  const point=(s,w,y)=>{
    const [x,z]=trenchPosition(tube,s,w);
    return [x,y,z];
  };
  const top=(s,w)=>Math.max(floor(s)+5.53,base(...trenchPosition(tube,s,w)));
  const ceiling=(s,w)=>point(s,w,floor(s)+5.25);
  const cutsAt=(a,b,spacing)=>{
    const n=Math.ceil((b-a)/spacing);
    return Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
  };
  const segments=(stations,apply)=>stations.slice(1).forEach((s,i)=>apply(stations[i],s));
  function sides(a,b,crest,color){
    for(const side of [-1,1]){
      const w=side*half;
      const wall=[point(a,w,floor(a)-.22),point(a,w,crest(a,w)),point(b,w,crest(b,w)),point(b,w,floor(b)-.22)];
      details.face(side>0?wall:wall.toReversed(),color);
      const edgeA=sample(roadAt(a),side*5),edgeB=sample(roadAt(b),side*5);
      details.top([[edgeA.x,edgeA.y-.025,edgeA.z],wall[0],wall[3],
        [edgeB.x,edgeB.y-.025,edgeB.z]],'#73746d');
    }
  }
  segments(cutsAt(0,tube.length,9),(a,b)=>{
    sides(a,b,(s,w)=>top(s,w),'#777a71');
    details.face([ceiling(a,-half),ceiling(b,-half),ceiling(b,half),ceiling(a,half)],'#77776e');
  });
  for(const cut of cuts){
    const {station,inward,approachLength,end}=cut;
    const approach=station-inward*approachLength, capEnd=station+inward*end;
    segments(cutsAt(Math.min(approach,station),Math.max(approach,station),3),(a,b)=>{
      sides(a,b,(s,w)=>Math.max(floor(s)+.25,geo.roadTerrainAt(...trenchPosition(tube,s,w))+.045),'#a2a292');
    });
    segments(cutsAt(Math.min(station,capEnd),Math.max(station,capEnd),2),(a,b)=>{
      for(const [w0,w1,color] of [[-half,-half+.44,'#b3b09c'],[-half+.44,half-.44,'#7c8868'],[half-.44,half,'#b3b09c']]){
        details.top([point(a,w0,top(a,w0)),point(b,w0,top(b,w0)),point(b,w1,top(b,w1)),point(a,w1,top(a,w1))],color);
      }
    });
    const header=[ceiling(station,-half),point(station,-half,top(station,-half)),
      point(station,half,top(station,half)),ceiling(station,half)];
    details.face(inward<0?header:header.toReversed(),'#b0ad9c');
  }
}

export function drawHuandaoRoads(roads,details,geo,lights){
  for(const road of Object.values(createHuandaoCarriageways(geo))){
    const {frames,sample,length}=road;
    const crossingStations=survey.markedCrossings.map(({center})=>frames.find(f=>f.x===center[0]&&f.z===center[1])?.distance).filter(Number.isFinite);
    for(let i=1;i<frames.length;i++)for(let j=0;j<4;j++){
      const start=frames[i-1],end=frames[i];
      const a=start.edges,b=end.edges;
      roads.top([a[j],a[j+1],b[j+1],b[j]],j===0||j===3?'#9d9d90':'#666c69');
    }
    for(let s=1;s+3<length;s+=12){
      if(sample(s).covered||sample(s+3).covered||crossingStations.some(mark=>Math.abs(mark-s)<5))continue;
      const mark=(d,w)=>{const {x,y,z}=sample(d,w);return [x,y+.035,z];};
      roads.top([mark(s,-.085),mark(s,.085),mark(s+3,.085),mark(s+3,-.085)],'#c8c4ad');
    }
    drawExhibitionLining(details,road,geo);
    for(let s=18;s<length-20;s+=66){
      const {x,y,z,heading,covered}=sample(s,4.2),nx=Math.cos(heading),nz=Math.sin(heading);
      if(covered)continue;
      const base=[x+1.2*nx,y-.35,z+1.2*nz],lamp=[x,y+5.9,z];
      pathTube(details,[base,[base[0],y+5.7,base[2]],lamp],.10,'#858e89',4);
      addFixture(lights,lamp,fixtures.boulevard);
    }
  }
}
