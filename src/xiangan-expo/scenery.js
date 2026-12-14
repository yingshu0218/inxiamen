import { drawLandmarkPart, landmarkTier } from '../landmark-detail.js';
import { halls, lobbies } from './layout.js';
import { drawHall } from './halls.js';
import { drawArcades, drawGround, drawLobby } from './spine.js';

export function buildXianganExpo(batch, geo, lamps, obstacles, signs) {
  for (const hall of halls) drawLandmarkPart(batch,hall.number+'号馆',(mesh,first) => {
    drawHall(mesh,hall,landmarkTier(mesh),first,obstacles,signs);
  },1.15);
  for (const lobby of lobbies) drawLandmarkPart(batch,lobby.label,(mesh,first) => {
    drawLobby(mesh,lobby,landmarkTier(mesh),first,obstacles,signs);
  },1.45);
  drawLandmarkPart(batch,'中央廊道与连桥',(mesh,first) => {
    drawArcades(mesh,landmarkTier(mesh),first,obstacles);
  },1.1);
  drawLandmarkPart(batch,'登录前场与中央庭园',mesh => drawGround(mesh,landmarkTier(mesh)),.9);
}
