import survey from './gaoqi-approach-survey.json' with { type: 'json' };
import { shapeKey } from './survey-footprints.js';

const roofs = {
  neutral: ['#aaa9a0', '#a9aaa4', '#b5b1a6'],
  'warm-flat': ['#a98275', '#b09285', '#9c8075', '#b39c8c'],
};

export const gaoqiApproachBounds = survey.bounds;
export const gaoqiApproachVolumes = survey.buildings.map(({id, rings, height, use, roofTone, roofKind}) => ({
  id,
  rings,
  height,
  base: 0,
  use,
  roofTone,
  correctedResidentialFootprint: true,
  residentialFinish: roofs[roofKind] ? {roofs: roofs[roofKind]} : undefined,
}));

const replaced = new Set(survey.retire.map(({rings}) => shapeKey(rings)));

export function replacesGaoqiApproachVolume({rings, base}) {
  if (base) return false;
  const [west,north,east,south] = gaoqiApproachBounds;
  const [x,z] = rings[0][0];
  return x >= west && x <= east && z >= north && z <= south && replaced.has(shapeKey(rings));
}
