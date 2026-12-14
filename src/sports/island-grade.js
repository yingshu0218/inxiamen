import { inRing } from '../scenery-mesh.js';
import { measuredPath } from '../measured-path.js';
import { partRing } from './geometry.js';
import { sportsSites } from './island.js';
import { sportsSites as huliCampusSites } from './campus-huli-supplement.js';
import { reconciledSportsTerraceIds, sportsSites as reconciledCampusSites } from './campus-reconciled-supplement.js';

function groundUnder(part,bounds,margin,fade){
  const ring=partRing(part);
  const rim=measuredPath([...ring,ring[0]]);
  const floor=part.level-.33;
  return {bounds,grade(x,z,height){
    if(height<=floor)return height;
    if(inRing(x,z,ring))return floor;
    const distance=rim.nearest(x,z).distance;
    const t=Math.max(0,Math.min(1,(distance-margin)/fade));
    return floor+(height-floor)*t;
  }};
}

// Keep the level play surface and leave the old town street grades beyond the oval.
const primary=sportsSites.find(site=>site.id==='sport-people-stadium').parts[0];
const gulou=sportsSites.find(site=>site.id==='sport-gulou').parts[0];
const nanshan=huliCampusSites.find(site=>site.id==='sport-campus-huli-nanshan-experimental').parts[0];
const terrainBoundaryStep=25;
const refinementFade=45;
const terracesBesideStreets=new Set(['sport-campus-osm-20299313','sport-campus-osm-262037559']);
const campusTerraces=reconciledCampusSites
  .filter(site=>reconciledSportsTerraceIds.includes(site.id))
  .map(site=>{
    const surface=site.parts.find(part=>part.kind==='surface');
    const xs=surface.ring.map(([x])=>x),zs=surface.ring.map(([,z])=>z);
    const besideStreet=terracesBesideStreets.has(site.id);
    const step=besideStreet ? 1 : 2.5;
    // Every render triangle touching the field needs all three samples below it.
    const shoulder=Math.SQRT2*step+.05;
    const slope=besideStreet ? .55 : 1.2;
    const padding=refinementFade+shoulder+slope;
    // Keep the entire grading transition inside an integer refinement grid.
    const min=values=>Math.floor((Math.min(...values)-padding)/terrainBoundaryStep)*terrainBoundaryStep;
    const max=values=>Math.ceil((Math.max(...values)+padding)/terrainBoundaryStep)*terrainBoundaryStep;
    return {...groundUnder(surface,[min(xs),min(zs),max(xs),max(zs)],shoulder,slope),step};
  });
export const islandSportsGrades=[
  groundUnder(primary,[-4500,1700,-4250,2050],3.7,7),
  groundUnder(gulou,[4100,1400,4500,1800],0,6),
  groundUnder(nanshan,[-3100,-2800,-2850,-2600],6,7),
  ...campusTerraces,
];
