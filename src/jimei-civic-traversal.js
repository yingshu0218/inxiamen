import { civicUnderpassClearance, civicUnderpassHalfWidth, civicUnderpassProfile, civicUnderpassWays } from './jimei-civic-underpass.js';
import { pavementHeightAt } from './road-pavement.js';

const eyePadding = .22;
const minimumClearance = .45;
const approachWindow = 1.0;
const maxLocalStep = .45;
const maxSurfaceY = 22;
const minX = -7220, maxX = -6840, minZ = -13090, maxZ = -12825;

function aboveGround(y, oldGround, ground, rise) {
  const clearance = Math.min(2, Math.max(minimumClearance, y - oldGround));
  return Math.max(y + rise, Math.max(0, ground) + clearance);
}

// A covered route is a usable lower volume only between its two open mouths.
// The upper plaza remains the geography's normal ground surface.
export function createJimeiCivicTraversal(geo) {
  const profiles = civicUnderpassWays.map(way => ({way,...civicUnderpassProfile(way,geo.uncutHeightAt)}));
  function section(x,z) {
    for(const entry of profiles) {
      const {way,height} = entry;
      const hit = way.path.nearest(x,z);
      const width = civicUnderpassHalfWidth(way,hit.s);
      if(hit.s < way.westRamp-approachWindow || hit.s > way.eastRamp+approachWindow || hit.distance>width-eyePadding) continue;
      const deck = height(hit.s,hit.side);
      const floor = pavementHeightAt(geo,x,z,deck) ?? deck;
      const covered = hit.s >= way.westPortal && hit.s <= way.eastPortal;
      return {entry,floor,ceiling:floor+civicUnderpassClearance,covered};
    }
    return null;
  }

  return function resolveFreeCameraStep(from,to) {
    if(Math.max(from.x,to.x)<minX || Math.min(from.x,to.x)>maxX ||
       Math.max(from.z,to.z)<minZ || Math.min(from.z,to.z)>maxZ ||
       Math.min(from.y,to.y)>maxSurfaceY) return null;
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/maxLocalStep));
    const rise=dy/steps;
    let {x,y,z}=from;
    let previous=section(x,z);
    for(let i=0;i<steps;i++){
      const tx=x+dx/steps,tz=z+dz/steps;
      const oldGround=geo.heightAt(x,z), ground=geo.heightAt(tx,tz);
      const next=section(tx,tz);
      const under=previous?.covered && y<=previous.ceiling;
      const lowRamp=previous && !previous.covered && y<geo.uncutHeightAt(x,z)-eyePadding;
      const sameRoad=previous && next?.entry===previous.entry;
      // The walls separate both bores. Only a mouth of the occupied
      // carriageway can connect the passage to the open air.
      if(!sameRoad && (under || (lowRamp && ground>y-eyePadding))){
        const ceiling=under?previous.ceiling-eyePadding:Infinity;
        y=Math.min(ceiling,aboveGround(y,previous.floor,previous.floor,rise));
        continue;
      }
      if(next?.covered){
        const lower=under || (sameRoad && !previous.covered && y<=next.ceiling-eyePadding);
        if(lower){
          const clearance = rise ? minimumClearance
            : Math.min(2,Math.max(minimumClearance,y-previous.floor));
          y=Math.min(next.ceiling-eyePadding,Math.max(y+rise,next.floor+clearance));
          x=tx;z=tz;previous=next;
          continue;
        }
        // A camera at the height of the portal lintel waits on the exposed
        // ramp until it is lowered into the opening or raised above the slab.
        if(sameRoad && !previous.covered && y<ground+minimumClearance){
          y=Math.max(y+rise,previous.floor+minimumClearance);
          continue;
        }
      }
      y=aboveGround(y,under?previous.floor:oldGround,under&&sameRoad?next.floor:ground,rise);
      x=tx;z=tz;previous=next;
    }
    return {x,y,z};
  };
}
