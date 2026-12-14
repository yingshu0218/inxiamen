import { drawLandmarkPart, landmarkTier } from '../landmark-detail.js';
import { drawMuseum, drawNorthShed, drawScience } from './buildings.js';
import { drawCultureCanopy, drawPublicGround } from './public-space.js';

import { registerCultureWalks } from './traversal.js';

export function drawCultureHalls(batch,geo,obstacles,signs) {
  registerCultureWalks(geo);
  drawLandmarkPart(batch,'北排连屋盖体',(mesh,first)=>
    drawNorthShed(mesh,geo,landmarkTier(mesh),first,obstacles),1.25);
  drawLandmarkPart(batch,'厦门科技馆西入口',(mesh,first)=>
    drawScience(mesh,geo,landmarkTier(mesh),first,signs),1.05);
  drawLandmarkPart(batch,'厦门市博物馆东入口',(mesh,first)=>
    drawMuseum(mesh,geo,landmarkTier(mesh),first,obstacles,signs),1.05);
  drawLandmarkPart(batch,'文化街张拉棚',(mesh,first)=>
    drawCultureCanopy(mesh,geo,landmarkTier(mesh),first,obstacles),1.3);
  drawLandmarkPart(batch,'五一文化广场与馆前通路',(mesh,first)=>
    drawPublicGround(mesh,geo,first,landmarkTier(mesh),signs),.92,{shadows:false});
}
