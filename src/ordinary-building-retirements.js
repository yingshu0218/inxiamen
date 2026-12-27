import trade from './free-trade-survey.json' with {type:'json'};
import { shapeKey } from './survey-footprints.js';
import { retireNanhuHousing } from './parks/nanhu/layout.js';
import { retireEastSpecialtyOrdinaryVolume } from './island-museums/east-specialty.js';

// Legacy city-layout record 28173. The dated Tianquan imagery shows a beach
// and rock shelf at this precise footprint. Keep the adjacent landward roofs.
const tianquan = [[365.5,6067],[369.5,6063.5],[370.5,6046],
  [359.5,6046],[359.5,6069.5],[364.5,6067.5]];
const tianquanKey = shapeKey([tianquan]);

// The Xiangyu checkpoint has a through route underneath its long roof.
const checkpointKey = shapeKey([trade.xiangyu.inspectionRoof]);
export function retiredOrdinaryBuilding(building) {
  const [u,v]=building.rings[0][0];
  if (!building.base && u>=-4049 && u<=-4008 && v>=-3831 && v<=-3737 &&
      shapeKey(building.rings)===checkpointKey) return true;
  if (retireEastSpecialtyOrdinaryVolume(building)) return true;
  if (retireNanhuHousing(building)) return true;
  if (building.base || building.use!==1 || building.heightSource!==1) return false;
  const [x,z] = building.rings[0][0];
  return x>=359.5 && x<=370.5 && z>=6046 && z<=6069.5 &&
    shapeKey(building.rings)===tianquanKey;
}
