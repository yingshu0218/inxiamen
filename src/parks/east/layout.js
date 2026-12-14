import survey from './layouts.json' with { type: 'json' };
import wuyuanBase from '../wy.json' with { type: 'json' };
import { measuredPath } from '../../measured-path.js';
import { inRing } from '../../scenery-mesh.js';
import { replacesWetlandBoardwalk, wetlandBoardwalkTreeGap } from './wetland-boardwalks.js';

export const wetland = survey.wetland;
export const hubian = survey.hubian;
const isletEdge = measuredPath([...wetland.islet, wetland.islet[0]]);
export const wetlandCrossing = measuredPath([...wetland.westLanding.slice(0,-1), ...wetland.crossing, ...wetland.eastLanding.slice(1)]);
export const wetlandSlowRoute = measuredPath(wetland.slowRoute);
const isMainBank = ([,,points])=>points[0][0]===4941.8 && points[0][1]===-5070.1;
export const wetlandMainBank = measuredPath(wuyuanBase.paths.find(isMainBank)[2]);
export const hubianPaths = hubian.paths.map(track=>({...track,line:measuredPath(track.points)}));
export const hubianEntry = hubianPaths.find(track=>track.id==='entry').points[0];

export function onWetlandIslet(x,z) {
  return x>=4670 && x<=4790 && z>=-4900 && z<=-4795 && inRing(x,z,wetland.islet);
}

export const wetlandIsletGrade = {
  bounds: [4600,-4950,4850,-4750],
  grade(x,z,height) {
    const distance = isletEdge.nearest(x,z).distance;
    if (onWetlandIslet(x,z)) {
      const crown=Math.min(1,distance/16);
      return Math.max(.34+crown*1.9,height);
    }
    if(distance>=12)return height;
    return Math.min(height,.34-distance*.12);
  },
};

// Remove the coarse terrain shelf below the water on the first bridge span.
export const wetlandWestShoreGrade = coastDistance=>({
  bounds: [4400,-4950,4550,-4800],
  grade(x,z,height) {
    const shore=coastDistance(x,z);
    if(shore>=0)return height;
    const distance=wetlandCrossing.nearest(x,z).distance;
    const blend=Math.max(0,Math.min(1,1-(distance-8)/15));
    const target=Math.min(height,.2+shore*.16);
    return height+(target-height)*blend;
  },
});

export function wetlandPlantingGap(x,z) {
  return wetlandBoardwalkTreeGap(x,z) || (x>4365 && x<4890 && z>-4892 && z<-4345 &&
    (onWetlandIslet(x,z) || wetlandCrossing.nearest(x,z).distance<3.6 || wetlandSlowRoute.nearest(x,z).distance<1.85));
}

export function hubianPlantingGap(x,z) {
  return x>=2488 && x<=2830 && z>=-1970 && z<=-1427 &&
    (inRing(x,z,hubian.court) || hubianPaths.some(track=>track.line.nearest(x,z).distance<track.width*.54));
}

export function replacesEastParkFootway(x,z,ux,uz,bridge) {
  const westRamp=!bridge && x>=4454 && x<=4462.5 && z>-4885 && z<-4877;
  if ((bridge || westRamp) && x>4445 && x<4731 && z>-4892 && z<-4715) {
    const near=wetlandCrossing.nearest(x,z);
    return near.distance<4.6 && Math.abs(near.ux*ux+near.uz*uz)>.8;
  }
  if (!bridge && x>2480 && x<2835 && z>-1966 && z<-1425) {
    return hubianPaths.some(track=>{
      const near=track.line.nearest(x,z);
      return near.distance<track.width/2+1.05 && Math.abs(near.ux*ux+near.uz*uz)>.87;
    });
  }
  return false;
}

// These are the original waterfront path and the two short fragments where
// it meets the mapped folded crossing. Keep the portions beyond this survey.
export function keepWetlandPaths(paths) {
  return paths.filter(path=>{
    const [kind,,points]=path;
    const [x,z]=points[0];
    return !isMainBank(path) && !replacesWetlandBoardwalk(path) && !(x===4711.7 && z===-4735.9 && kind===1)
      && !(x===4720.2 && z===-4723.8 && points.length===2);
  });
}
