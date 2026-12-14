import { ellipse, localFrame, rect } from '../../landmark-forms.js';
import { measuredPath } from '../../measured-path.js';
import { inRing } from '../../scenery-mesh.js';

const goldCentre = [-5439.57, -11217.44];
const goldFrame = localFrame(goldCentre, 0.29);
const goldRadii = [7.85, 7.25];
const goldWalk = measuredPath([
  [-5503.76,-11249.78],[-5497.24,-11250.45],[-5488.55,-11251.54],
  [-5482.04,-11245.03],[-5476.06,-11237.99],[-5462.49,-11229.32],
  [-5452.71,-11224.44],[-5448.48,-11220.38],goldFrame(-7.23,0),
]);

const wetCentre = [-6403.62, -11863.19];
const wetFrame = localFrame(wetCentre, .126);
const wetMain = { u: 0, v: 0, width: 13.6, depth: 13.1, eave: 3.65, rise: 1.65 };
const wetWing = { u: 9.18, v: -3.32, width: 4.76, depth: 6.46, eave: 3.05, rise: 1.35 };
const wetWalk = measuredPath([
  [-6417.43,-11852.70],[-6411.22,-11847.36],[-6404.14,-11845.65],
  [-6395.45,-11846.73],[-6387.31,-11845.11],[-6377.53,-11841.86],
  [-6365.05,-11841.31],[-6350.93,-11842.40],[-6337.35,-11844.02],
  [-6325.41,-11849.98],[-6319.98,-11858.66],[-6312.38,-11862.45],
  [-6305.86,-11868.41],[-6305.32,-11880.88],[-6305.32,-11885.17],
]);
const {x: wetJunctionX,z: wetJunctionZ}=wetWalk.sample(wetWalk.nearest(-6403.6,-11845.8).s);
const wetSpur = measuredPath([[wetJunctionX,wetJunctionZ],[-6404,-11853.1],wetFrame(0,5.72)]);

export const goldExhibition = {
  id: 'garden-expo-jinbei',
  name: '金贝展厅',
  point: goldCentre,
  frame: goldFrame,
  radii: goldRadii,
  footprints: [ellipse(goldFrame,0,0,...goldRadii,40)],
  walk: goldWalk,
  walkWidth: 2.45,
};

export const wetExhibition = {
  id: 'garden-expo-wetland-hall',
  name: '湿地科普馆',
  point: wetCentre,
  frame: wetFrame,
  pieces: [wetMain,wetWing],
  footprints: [wetMain,wetWing].map(({u,v,width,depth})=>rect(wetFrame,u,v,width,depth)),
  walk: wetWalk,
  walkWidth: 2.8,
  spur: wetSpur,
  spurWidth: 2.4,
};

export const expoExhibitionSites = [goldExhibition,wetExhibition];

function pathFootprint(path,width) {
  const rows=path.sections(path.length);
  const edge=offset=>rows.map(({x,z,rx,rz})=>[x+rx*offset,z+rz*offset]);
  return [...edge(-width/2),...edge(width/2).reverse()];
}

const plantingAreas = expoExhibitionSites.map(site=>{
  const rings=[...site.footprints,pathFootprint(site.walk,site.walkWidth)];
  if(site.spur)rings.push(pathFootprint(site.spur,site.spurWidth));
  const points=rings.flat();
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  return {rings,west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs)};
});

export function expoExhibitionPlantingGap(x,z) {
  return plantingAreas.some(({rings,west,east,north,south})=>
    x>=west && x<=east && z>=north && z<=south && rings.some(ring=>inRing(x,z,ring))
  );
}
