import tracks from './wuling-rail.json' with {type:'json'};
import {measuredPath,ribbon} from '../../measured-path.js';
import {drawLandmarkPart,landmarkTier} from '../../landmark-detail.js';

export const wulingRails=tracks.map(track=>({...track,path:measuredPath(track.points)}));
export const wulingRailLevel=(geo,x,z)=>geo.roadTerrainAt(x,z)+.50;

export function drawWulingRails(batch,geo){
  drawLandmarkPart(batch,'五岭桥 · 鹰厦线过桥双轨',part=>{
    const level=(x,z)=>wulingRailLevel(geo,x,z);
    const tier=landmarkTier(part);
    for(const {path} of wulingRails){
      const rows=path.sections(tier?3:7);
      ribbon(part,rows,-2.14,2.14,(x,z)=>level(x,z)-.23,'#8e8879');
      for(const side of [-.7175,.7175])ribbon(part,rows,side-.043,side+.043,level,'#656b62');
      if(tier)for(let s=.38;s<path.length;s+=tier===2?.66:1.32){
        const {x,z,ux,uz}=path.sample(s),y=level(x,z)-.074;
        const p=(a,b)=>[x+ux*a-uz*b,y,z+uz*a+ux*b];
        part.top([p(-.12,-1.13),p(-.12,1.13),p(.12,1.13),p(.12,-1.13)],'#68665c');
      }
    }
  },1.5);
}
