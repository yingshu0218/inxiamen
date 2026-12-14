import survey from './survey.json' with {type:'json'};
import { subtractTerrainCut } from '../terrain-cut.js';

// The OSM portal pairs agree with the covered section visible in aerial imagery.
// Covered clearances and the ramp grade are estimated without as-built profiles.
const approachLength = 112;
const pavementLift = .46;
const portalDepth = 6.4;
const clamp = t => Math.max(0, Math.min(1, t));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = t => t*t*(3-2*t);
export const exhibitionTunnelWays = [127162349,106281059];
const approachWays=[[564051892,127162599],[1467507558,106281071]];
const mappedLine=id=>survey.roads.find(road=>road.id===id).points;
export const exhibitionTunnel = exhibitionTunnelWays.map((id,index) => {
  const [a,b] = mappedLine(id);
  const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
  const ux = (b[0]-a[0])/length, uz = (b[1]-a[1])/length;
  const tube={id,a,b,length,ux,uz};
  const [before,after]=approachWays[index].map(mappedLine);
  tube.guide=[...before.slice(-9,-1),a,b,...after.slice(1,9)].map(([x,z])=>tunnelLocal(tube,x,z))
    .sort((l,r)=>l.s-r.s);
  return tube;
});

export function tunnelLocal(tube,x,z) {
  const dx=x-tube.a[0],dz=z-tube.a[1];
  return {s:dx*tube.ux+dz*tube.uz,w:-dx*tube.uz+dz*tube.ux};
}

export function tunnelPavement(tube,s,base) {
  const level = (station,depth=0) => {
    const x=tube.a[0]+tube.ux*station,z=tube.a[1]+tube.uz*station;
    return Math.max(.89,base(x,z))+pavementLift-depth;
  };
  if(s<0) return mix(level(-approachLength),level(0,portalDepth),smooth(clamp(1+s/approachLength)));
  if(s>tube.length) return mix(level(tube.length,portalDepth),level(tube.length+approachLength),smooth(clamp((s-tube.length)/approachLength)));
  return mix(level(0,portalDepth),level(tube.length,portalDepth),s/tube.length);
}

export function tunnelRoadSection(tube,x,z,base) {
  const {s}=tunnelLocal(tube,x,z);
  if(s<=-approachLength || s>=tube.length+approachLength) return null;
  const lead=s<0?-s:s>tube.length?s-tube.length:0;
  const blend=smooth(clamp((approachLength-lead)/22));
  return {s,covered:s>=4.6 && s<=tube.length-4.6,level:tunnelPavement(tube,s,base),blend};
}

export function exhibitionTunnelTerrain(baseHeight) {
  return {bounds:[5550,1050,6050,1550],grade(x,z,original){
    let ground=original;
    for(const tube of exhibitionTunnel){
      const {s,w}=tunnelLocal(tube,x,z);
      if(Math.abs(w-trenchOffset(tube,s))>8.1 || s<=-approachLength || s>=tube.length+approachLength) continue;
      const outside=s<0?-s:s-tube.length;
      // The approaches are open cuts. Keep the land over the central roof.
      if(outside<0)continue;
      // The mesh cut takes over near the mouth. The grade keeps the retaining
      // wall crest on the original bank and blends into the open approach.
      const narrow=smooth(clamp((cutApproach-outside)/19));
      const cut=mix(8.1,cutHalfWidth,narrow);
      const width=smooth(clamp((cut-Math.abs(w-trenchOffset(tube,s)))/2.7));
      ground=Math.min(ground,mix(original,tunnelPavement(tube,s,baseHeight)-.72,width));
    }
    return ground;
  }};
}

const cutHalfWidth = 5.35;
const cutApproach = 62;
const cutUnderCover = 14;

export function tunnelPosition(tube,station,offset) {
  return [tube.a[0]+tube.ux*station-tube.uz*offset,tube.a[1]+tube.uz*station+tube.ux*offset];
}

// Each mouth has a short, exact excavation inside the graded approach.
// Retaining walls and the first section of cover occupy the clipped area.
function trenchOffset(tube,station) {
  const {guide,length}=tube;
  if(station>=0 && station<=length)return 0;
  const i=guide.findIndex(v=>v.s>=station);
  if(i<0)return guide.at(-1).w;
  if(i===0)return guide[0].w;
  const a=guide[i-1],b=guide[i];
  return mix(a.w,b.w,(station-a.s)/(b.s-a.s));
}

export function trenchPosition(tube,station,offset) {
  return tunnelPosition(tube,station,offset+trenchOffset(tube,station));
}

export const exhibitionPortalCuts = exhibitionTunnel.flatMap(tube=>[0,tube.length].map((station,index)=>{
  const inward=index===0?1:-1;
  const near=station-inward*cutApproach,far=station+inward*cutUnderCover;
  const minS=Math.min(near,far),maxS=Math.max(near,far);
  const knots=[minS,...tube.guide.map(x=>x.s).filter(s=>s>minS+.01 && s<maxS-.01),maxS];
  const corners=knots.flatMap(s=>[-cutHalfWidth,cutHalfWidth].map(w=>trenchPosition(tube,s,w)));
  const xs=corners.map(v=>v[0]),zs=corners.map(v=>v[1]);
  const facets=knots.slice(1).map((s,i)=>{
    const start=knots[i],drift=trenchOffset(tube,start);
    return {start,end:s,drift,rate:(trenchOffset(tube,s)-drift)/(s-start)};
  });
  return {tube,station,inward,approachLength:cutApproach,end:cutUnderCover,halfWidth:cutHalfWidth,facets,
    minS,maxS,bounds:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]};
}));

export function exhibitionCutsAtCell(x0,z0,x1,z1) {
  if(x1<5600 || x0>5980 || z1<1100 || z0>1500)return null;
  const cuts=exhibitionPortalCuts.filter(({bounds:[w,n,e,s]})=>x1>=w && x0<=e && z1>=n && z0<=s);
  return cuts.length?cuts:null;
}

// Subtract the opening in XZ and interpolate Y on the original terrain
// triangle at every new vertex. The retained faces meet the existing mesh.
export function clipExhibitionTerrainFace(triangle,cuts) {
  let visible=[triangle];
  for(const cut of cuts)for(const {start,end,drift,rate} of cut.facets){
    const project=p=>tunnelLocal(cut.tube,p[0],p[2]);
    const lateral=p=>{const {s,w}=project(p);return w-drift-(s-start)*rate;};
    const edges=[
      p=>project(p).s-start,p=>end-project(p).s,
      p=>lateral(p)+cut.halfWidth,p=>cut.halfWidth-lateral(p),
    ];
    visible=visible.flatMap(polygon=>subtractTerrainCut(polygon,edges));
  }
  return visible;
}
