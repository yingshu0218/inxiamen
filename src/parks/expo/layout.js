import plantingRings from './planting-gaps.json' with {type:'json'};
import {inRing} from '../../scenery-mesh.js';
import {expoArchitecturePlantingGap} from '../yuanbo-architecture/layout.js';

const cells=new Map();
const key=(x,z)=>Math.floor(x/32)+','+Math.floor(z/32);
for(const ring of plantingRings){
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  const west=Math.floor(Math.min(...xs)/32),east=Math.floor(Math.max(...xs)/32);
  const north=Math.floor(Math.min(...zs)/32),south=Math.floor(Math.max(...zs)/32);
  for(let ix=west;ix<=east;ix++)for(let iz=north;iz<=south;iz++){
    const cell=ix+','+iz;
    if(!cells.has(cell))cells.set(cell,[]);
    cells.get(cell).push(ring);
  }
}

export function expoGardenPlantingGap(x,z){
  // Keep the open courtyards between the halls and galleries clear of legacy tree sprites.
  const dx=x+5667,dz=z+11220;
  const jiayin=Math.abs(.956305*dx-.292372*dz)<20 && Math.abs(.292372*dx+.956305*dz)<25;
  const academy=Math.abs(x+6284)<48&&z>-12205&&z<-12097;
  return jiayin||academy||expoArchitecturePlantingGap(x,z)||!!cells.get(key(x,z))?.some(ring=>inRing(x,z,ring));
}
