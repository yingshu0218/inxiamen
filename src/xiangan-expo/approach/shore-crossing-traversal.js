import { pavementHeightAt, registerPavement } from '../../road-pavement.js';

const minEye = .45;
const maxEye = 2.25;
const surfaceStep = .18;
// One sampled step can cross one .17 m riser. A larger change is a
// different level, such as a vehicle lane underneath the bridge.
const maxRise = .25;
const toeTolerance = .002;
const meshEdgeTolerance = .002;
const registered = new WeakMap();

function makeStair({ foot, head, width, indices }, positions) {
  const dx = head[0]-foot[0], dz = head[1]-foot[1];
  const length = Math.hypot(dx,dz), ux = dx/length, uz = dz/length;
  const surface = {};
  registerPavement(surface,positions,indices,()=>true);
  return { surface, length, ux, uz, half:width/2,
    station: (x,z) => (x-foot[0])*ux+(z-foot[1])*uz,
    offset: (x,z) => (z-foot[1])*ux-(x-foot[0])*uz };
}

function footEntry(from, dx, dz, stair) {
  const along = dx*stair.ux+dz*stair.uz;
  const station = stair.station(from.x,from.z);
  if(along<=0 || station>toeTolerance || station+along<=toeTolerance)return null;
  const t = Math.max(0,-station/along);
  return Math.abs(stair.offset(from.x+t*dx,from.z+t*dz))<=stair.half-.02 ? t : null;
}

function createTraversal(geo, mesh, deckIndices, stairData) {
  // Use the same Float32 positions and diagonals as the rendered top faces.
  const positions = Float32Array.from(mesh.positions);
  const deck = {};
  registerPavement(deck,positions,deckIndices,()=>true);
  const stairs = stairData.map(stair=>makeStair(stair,positions));
  let xmin=Infinity, xmax=-Infinity, zmin=Infinity, zmax=-Infinity, top=-Infinity;
  for(const index of [...deckIndices,...stairData.flatMap(stair=>stair.indices)]) {
    const x=positions[index*3], y=positions[index*3+1], z=positions[index*3+2];
    xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);
    zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);
    top=Math.max(top,y);
  }

  return function moveOnShoreCrossing(from,to) {
    if(from.y!==to.y || from.y>top+maxEye ||
       Math.max(from.x,to.x)<xmin || Math.min(from.x,to.x)>xmax ||
       Math.max(from.z,to.z)<zmin || Math.min(from.z,to.z)>zmax)return null;
    const dx=to.x-from.x,dz=to.z-from.z;
    if(!dx && !dz)return null;
    const aligned=stairs.filter(({ux,uz})=>Math.abs(dx*ux+dz*uz)>2*Math.abs(dz*ux-dx*uz));
    function supportAt(x,z,estimate,accept) {
      for(const path of aligned){
        const s=path.station(x,z);
        if(s<=toeTolerance || s>path.length+meshEdgeTolerance)continue;
        // The Float32 end edge can differ slightly from the surveyed station.
        // Read inside the top tread when both denote the very same landing.
        const edge=Math.max(0,s-path.length+meshEdgeTolerance);
        const height=pavementHeightAt(path.surface,x-edge*path.ux,z-edge*path.uz,estimate);
        if(height!==null && accept(height))return {height,path};
      }
      const height=pavementHeightAt(deck,x,z,estimate);
      return height!==null && accept(height) ? {height,path:null} : null;
    }

    const estimate=from.y-1.6;
    let support=supportAt(from.x,from.z,estimate,h=>from.y-h>=minEye-.18 && from.y-h<=maxEye);
    let entry=0;
    if(!support) {
      // A low camera can acquire the stairs only at a physical lower landing.
      // Lateral and under-deck passes never acquire an elevated surface.
      const options=aligned.map(path=>({path,t:footEntry(from,dx,dz,path)})).filter(({t})=>t!==null);
      options.sort((a,b)=>a.t-b.t);
      for(const {path,t} of options){
        const x=from.x+t*dx,z=from.z+t*dz;
        const height=geo.roadTerrainAt(x,z)+.10;
        if(from.y-height<minEye-.18 || from.y-height>maxEye)continue;
        entry=t;
        support={height,path};
        break;
      }
    }
    if(!support)return null;

    const eye=Math.max(minEye,from.y-support.height);
    const count=Math.ceil(Math.hypot(dx,dz)*(1-entry)/surfaceStep);
    let y=from.y, usedStair=Boolean(support.path);
    for(let i=1;i<=count;i++){
      const t=entry+(1-entry)*i/count;
      const x=from.x+dx*t,z=from.z+dz*t;
      const next=supportAt(x,z,support.height,h=>Math.abs(h-support.height)<=maxRise);
      if(next){
        if(next.path || support.path){
          y=next.height+eye;
          usedStair=true;
        }
        support=next;
        continue;
      }
      if(!usedStair)return null;
      if(support.path?.station(x,z)<=toeTolerance) {
        y=geo.roadTerrainAt(x,z)+.10+eye;
      }
      // Departures at a side are free flight at the current eye height.
      const clearance=Math.max(minEye,Math.min(2,y-geo.heightAt(x,z)));
      return { x:to.x,y:Math.max(y,geo.heightAt(to.x,to.z)+clearance),z:to.z };
    }
    // Deck-only motion already works with the normal camera, including a
    // same-height pass from one side of the bridge to the other.
    return usedStair ? { x:to.x,y,z:to.z } : null;
  };
}

export function registerShoreCrossingTraversal(geo, mesh, deckIndices, stairData) {
  if(!registered.has(geo)){
    const previous=geo.resolveFreeCameraStep;
    geo.resolveFreeCameraStep=(from,to)=>registered.get(geo)?.(from,to)??previous?.(from,to);
  }
  registered.set(geo,createTraversal(geo,mesh,deckIndices,stairData));
}
