import { culturePoint } from '../venue-layout.js';

export const scienceDoor = [-85.6, -38];
export const museumDoor = [111.4, -66.3];
export const walkCenter = 8.7;

export const publicWalks = [
  { id: 'tiyu-museum', width: 7.8, points: [[147,208],[147,91],[146.6,8.8],[146.5,-67.2],[129,-66.7],[112.1,-66.3]] },
  { id: 'west-science', width: 6.4, points: [[-179,9],[-102,9],[-102,-38],[-86.3,-38]] },
  { id: 'square-science', width: 10, points: [[220,8.7],[191,8.7],[183,3.8],[163,3.8],[155,8.7],[146.6,8.8],[-102,9],[-102,-38],[-86.3,-38]] },
  { id: 'xianyue-museum', width: 6, points: [[147,-168],[146.5,-67.2],[129,-66.7],[112.1,-66.3]] },
];

export const cultureWorld = (u,v,y) => {
  const [x,z]=culturePoint(u,v);
  return {x,z,y};
};
