import { localFrame } from './landmark-forms.js';

// OSM 642485050, matched to the March 2025 roof and retaining platform.
const frame = localFrame([-5708.5,4201.9], Math.atan2(30,18));
export const consularResidenceXY = (along,depth) => frame(along,-depth);
export const consularResidenceFootprint = [
  [-5708.5,4201.9],[-5692.4,4192.3],[-5683.5,4207],
  [-5675,4201.9],[-5665.8,4217.2],[-5690.5,4231.9],
];
