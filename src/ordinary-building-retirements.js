import { shapeKey } from './survey-footprints.js';
import { retireNanhuHousing } from './parks/nanhu/layout.js';
import { retireEastSpecialtyOrdinaryVolume } from './island-museums/east-specialty.js';

// Legacy city-layout record 28173. The dated Tianquan imagery shows a beach
// and rock shelf at this precise footprint. Keep the adjacent landward roofs.
const tianquan = [[365.5,6067],[369.5,6063.5],[370.5,6046],
  [359.5,6046],[359.5,6069.5],[364.5,6067.5]];
const tianquanKey = shapeKey([tianquan]);

export function retiredOrdinaryBuilding(building) {
  if (retireEastSpecialtyOrdinaryVolume(building)) return true;
  if (retireNanhuHousing(building)) return true;
  if (building.base || building.use!==1 || building.heightSource!==1) return false;
  const [x,z] = building.rings[0][0];
  return x>=359.5 && x<=370.5 && z>=6046 && z<=6069.5 &&
    shapeKey(building.rings)===tianquanKey;
}
