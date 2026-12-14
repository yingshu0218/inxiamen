// The dated roof marks sit between the two surveyed inward hall walls.
// Project their corners onto those walls so the elevated links end at the facades.
import { localFrame } from '../landmark-forms.js';
import blocks from './blocks.json';

const origin = [-2921.5,-1309], angle = -.288;
const frame = localFrame(origin,angle);
const project = ([x,z]) => (x-origin[0])*Math.cos(angle)+(z-origin[1])*Math.sin(angle);

function wallPoint(a,b,station) {
  const t=(station-project(a))/(project(b)-project(a));
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}

const northWall=blocks.find(b=>b.id==='north-hall').rings[0].slice(0,2);
const southWall=blocks.find(b=>b.id==='south-hall').rings[0].slice(2);

function roofSpan(id,label,west,east,clearance,depth) {
  const ring=[wallPoint(...northWall,west),wallPoint(...northWall,east),
    wallPoint(...southWall,east),wallPoint(...southWall,west)];
  return {id,label,ring,center:frame((west+east)/2,7),clearance,depth};
}

export const talentCourtLinks = [
  roofSpan('court-west-link','西端有盖短翼',-5.8,6.1,4.4,2.4),
  roofSpan('court-east-link','东端有盖短翼',124.3,137.6,4.6,3.2),
];
