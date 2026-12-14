import layout from './layout.json' with {type:'json'};
import { measuredPath } from '../../measured-path.js';
import { inRing } from '../../scenery-mesh.js';
import { cityGardenTreeGap, replacesCityGardenFootpath } from '../city-gardens/layout.js';

export const islandParks = Object.entries(layout).map(([id,park]) => ({
  id, ...park,
  bounds: Array.from({length:4},(_,i) => {
    const coords=park.boundary.map(p=>p[i%2]);
    return i<2 ? Math.min(...coords)-35 : Math.max(...coords)+35;
  }),
  paths: park.paths.map(([source,kind,width,points])=>({source,kind,width,points,line:measuredPath(points)})),
}));

function nearPark(park,x,z) {
  const [l,n,r,s]=park.bounds;
  return x>=l && x<=r && z>=n && z<=s;
}

export function replacesIslandParkFootpath(x,z,ux,uz,bridge) {
  if (replacesCityGardenFootpath(x,z,ux,uz,bridge)) return true;
  return islandParks.some(park=>nearPark(park,x,z) && park.paths.some(path=>{
    if ((path.kind==='bridge')!==bridge) return false;
    const near=path.line.nearest(x,z);
    return near.distance<path.width/2+1.6 && Math.abs(near.ux*ux+near.uz*uz)>.82;
  }));
}

export function islandParkTreeGap(x,z) {
  if (cityGardenTreeGap(x,z)) return true;
  return islandParks.some(park=>nearPark(park,x,z) && (
    [...park.paving,...park.lawn].some(ring=>inRing(x,z,ring)) ||
    park.paths.some(path=>path.line.nearest(x,z).distance<path.width/2+1.55) ||
    park.features.some(([,fx,fz,r])=>Math.hypot(x-fx,z-fz)<r+1)
  ));
}

export function replacesIslandParkFeature(x,z) {
  return islandParks.some(park=>nearPark(park,x,z) && park.features.some(([kind,fx,fz,r])=>{
    return ['tower','island-roof','crescent','pavilion','sail'].includes(kind) &&
      Math.hypot(x-fx,z-fz)<r*.85;
  }));
}
