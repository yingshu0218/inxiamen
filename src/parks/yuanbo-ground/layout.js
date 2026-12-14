import data from './survey.json' with {type:'json'};
import legacy from '../yb.json' with {type:'json'};
import {inRing} from '../../scenery-mesh.js';
import {measuredPath} from '../../measured-path.js';
import {moonPlatform} from '../yuanbo-architecture/layout.js';

const originalIslands=[['main','主展岛',4.7],['hot-spring','温泉岛',4.2],['mintai','闽台岛',4.4],['education','中华教育岛',5.2]];
export const expoGround=data;
export const expoIslands=[...originalIslands.map(([id,name,level],i)=>({id,name,access:'public',level,ring:legacy.islands[i]})),...data.land];
export const expoLegacy=legacy;
export const expoGates=data.gates;
export const expoBridges=data.bridges.map(b=>({...b,line:measuredPath(b.legacy===undefined?b.points:legacy.paths[b.legacy][2])}));
export const expoFence=data.fence;
export const expoGateAt=(x,z)=>Object.values(expoGates).find(g=>Math.hypot(x-g.point[0],z-g.point[1])<10);

const box=ring=>[Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))];
const within=(b,x,z,pad=0)=>x>=b[0]-pad&&x<=b[2]+pad&&z>=b[1]-pad&&z<=b[3]+pad;
const surveyed=expoIslands.map(island=>({...island,box:box(island.ring)}));
const limits=data.bounds;
export const expoIslandAt=(x,z)=>within(limits,x,z)?surveyed.find(island=>
  within(island.box,x,z)&&inRing(x,z,island.ring)&&!island.holes?.some(ring=>inRing(x,z,ring))):undefined;
export const expoWorkAt=(x,z)=>within(limits,x,z)&&inRing(x,z,expoFence);
export const expoEarthworksAt=(x,z)=>within(limits,x,z)&&data.worksLand.some(({ring})=>inRing(x,z,ring));

function edgeDistance(ring,x,z) {
  let nearest=Infinity;
  for(let i=0;i<ring.length;i++){
    const [ax,az]=ring[i],[bx,bz]=ring.at(i-1),dx=bx-ax,dz=bz-az;
    const n=dx*dx+dz*dz;
    if(!n)continue;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/n));
    nearest=Math.min(nearest,(x-ax-t*dx)**2+(z-az-t*dz)**2);
  }
  return Math.sqrt(nearest);
}

const basinBox=box(data.basin);
export function expoTerrain(x,z,original,coastDistance) {
  const island=expoIslandAt(x,z);
  if(island){
    const distance=Math.min(edgeDistance(island.ring,x,z),...(island.holes??[]).map(ring=>edgeDistance(ring,x,z)));
    if(island.access==='observe')return Math.min(island.level,.16+.026*distance);
    const interior=Math.min(13,Math.max(island.level,original));
    const weight=Math.min(1,distance/24);
    return .54+(interior-.54)*weight;
  }
  if(within(basinBox,x,z)&&inRing(x,z,data.basin)){
    // Leave the protected western bank apron where the survey meets mainland.
    const edge=edgeDistance(data.basin,x,z);
    if(coastDistance(x,z)>9 && edge<35)return original;
    return Math.min(original,-.45);
  }
  return original;
}

function expoCoastWeight(x,z) {
  const island=expoIslandAt(x,z);
  if(island?.access==='works'||expoEarthworksAt(x,z))return 2;
  return Number(Boolean(island)||inRing(x,z,data.basin));
}
export const expoTerrainSite=coastDistance=>({bounds:limits,step:data.step,nativeCoast:expoCoastWeight,
  grade:(x,z,h)=>expoTerrain(x,z,h,coastDistance)});

export function expoPavementHeight(geo,p,width) {
  const edge=width/2;
  return Math.max(...[-edge,0,edge].map(d=>{
    const x=p.x+p.rx*d,z=p.z+p.rz*d;
    return Math.max(geo.heightAt(x,z),geo.roadTerrainAt(x,z));
  }))+.24;
}

// Physical bridge clearance and visitor permissions are separate.
export function expoBridgeProfile(geo,bridge) {
  const {line,width,rise,depth,kind}=bridge;
  const rows=line.sections(3);
  const [a,b]=[rows[0],rows.at(-1)];
  const start=bridge.startApronLift===undefined?expoPavementHeight(geo,a,width):geo.heightAt(a.x,a.z)+bridge.startApronLift;
  const end=expoPavementHeight(geo,b,width);
  for(const row of rows){
    const t=row.s/line.length;
    const design=start+(end-start)*t+rise*Math.sin(Math.PI*t);
    const wet=geo.rawHeightAt(row.x,row.z)<data.datum;
    row.y=Math.max(design,expoPavementHeight(geo,row,width),wet?data.datum+depth+(kind==='causeway'?.35:1):0);
  }
  return rows;
}

const ownedBridgeRows=new Set(expoBridges.flatMap(b=>b.wayIds));
export const expoLegacyRoutes=legacy.paths.map(([raised,width,points],i)=>({id:`corner-${i}`,raised:!!raised,width,points}))
  .filter((_p,i)=>!ownedBridgeRows.has(i));
export const expoOceanRoutes=data.oceanWays.map((points,i)=>({id:`ocean-${i}`,width:3.7,points}));
export const expoGroundRoutes=[...expoLegacyRoutes.filter(route=>!route.raised),...expoOceanRoutes,...data.approaches];

export function expoMoonPlatformHeight(geo) {
  const centre=moonPlatform.reduce(([x,z],p)=>[x+p[0]/4,z+p[1]/4],[0,0]);
  const midpoints=moonPlatform.map(([x,z],i)=>{
    const [ex,ez]=moonPlatform[(i+1)%moonPlatform.length];
    return [(x+ex)/2,(z+ez)/2];
  });
  return Math.max(2.65,.18+Math.max(...[...moonPlatform,...midpoints,centre]
    .map(([x,z])=>Math.max(geo.heightAt(x,z),geo.roadTerrainAt(x,z)))));
}

export function expoPavedRuns(geo,route,landings=[]) {
  const line=measuredPath(route.points),runs=[];
  const platformTop=route.id==='moon-platform-arrival'?expoMoonPlatformHeight(geo):undefined;
  for(const row of line.sections(2.5)){
    const half=route.width/2;
    const dry=[-.78,0,.78].every(side=>geo.rawHeightAt(row.x+side*half*row.rx,row.z+side*half*row.rz)>data.datum);
    if(dry){
      if(!runs.at(-1))runs.push([]);
      const joint=landings.find(p=>Math.hypot(row.x-p.x,row.z-p.z)<.24);
      if(joint){
        row.x=joint.x;
        row.z=joint.z;
      }
      row.y=joint?.y??expoPavementHeight(geo,row,route.width);
      if(platformTop!==undefined){
        const ramp=Math.max(0,1-(line.length-row.s)/18);
        row.y=Math.max(row.y,row.y+(platformTop-row.y)*ramp);
      }
      runs.at(-1).push(row);
    }else if(runs.at(-1))runs.push(null);
  }
  return runs.filter(rows=>rows?.length>=2);
}

const taggedBridge=expoBridges.map(b=>({line:b.line,max:b.width/2+2}));
const footways=expoGroundRoutes.map(route=>({line:measuredPath(route.points),bounds:box(route.points),width:route.width}));
export function replacesExpoStreet(x,z,ux,uz,kind,bridge){
  if(!within(limits,x,z)||kind>1||(!bridge&&kind!==-1))return false;
  const bridgeMatch=taggedBridge.some(({line,max})=>{
    const p=line.nearest(x,z);
    return p.s>2 && p.s<line.length-2 && p.distance<max && Math.abs(p.ux*ux+p.uz*uz)>.91;
  });
  if(bridgeMatch || bridge || kind!==-1 || !expoIslandAt(x,z))return bridgeMatch;
  return footways.some(({line,bounds,width})=>{
    const reach=width/2+.5;
    if(!within(bounds,x,z,reach))return false;
    const p=line.nearest(x,z);
    return p.distance<reach && Math.abs(p.ux*ux+p.uz*uz)>.92;
  });
}
