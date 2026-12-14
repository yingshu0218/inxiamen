import survey from './gaoqi-approach-legacy-lanes.json' with {type:'json'};
import { shapeKey } from './survey-footprints.js';

const [west,north,east,south]=survey.coverage;
const cuts=new Map(survey.cuts.map(({rings,keep})=>[shapeKey(rings),keep]));

export function gaoqiLegacyLanePieces({rings,base,lot,surveyedVolume}){
  if(base || lot || surveyedVolume)return;
  const [x,z]=rings[0][0];
  if(x>=west && x<=east && z>=north && z<=south)return cuts.get(shapeKey(rings));
}
