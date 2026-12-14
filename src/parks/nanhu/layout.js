import { measuredPath } from '../../measured-path.js';
import { inRing } from '../../scenery-mesh.js';
import survey from './housing.json' with { type: 'json' };
import { shapeKey } from '../../survey-footprints.js';
import { nanhuCrossing } from '../../downtown-landmark-layout.js';

// Local metres traced from the 2025-03-20 aerial and matched to mapped paths.
export const eastGate = [-2252.1,-251.2];
export const southGate = [-2353.3,51.1];
export const streetBridgeHeads = [[-2214.3,-239.3],[-2177.0,-257.2]];
export const streetBridgeFlights = [
  [[-2208.2,-212.6],[-2209.4,-221.2],[-2212.3,-231.5],streetBridgeHeads[0]],
  [[-2192.2,-292.0],[-2187.2,-280.4],[-2182,-269.3],streetBridgeHeads[1]],
];
export const housingGate = [-2202.5,-438.8];
export const housingWalk = [
  // Follow the public pavement on the south side of the retained low building.
  [[-2279.65,-433],[-2273,-432],[-2262,-428],[-2250,-429],[-2239,-431],
    [-2231,-430.7],[-2221,-431.55],[-2214,-434.7],[-2207,-437.1],housingGate,
    [-2190,-441.5],[-2168,-448],[-2158,-450.4]],
  [housingGate,[-2195,-421.7],[-2190.0,-409.8],[-2175,-403.8],[-2155,-409.5]],
  [[-2190,-409.8],[-2187,-394.1],[-2182.2,-382.1],[-2171,-375.0],[-2142,-380.4]],
  [[-2182.2,-382.1],[-2177.0,-365.8],[-2149,-372.8],[-2114,-382.6]],
  [streetBridgeFlights[1][0],[-2198,-295],[-2202,-302],[-2206,-307]],
];

const westTrack = [
  [-2688,67],[-2676,56],[-2664,52],[-2655,56],[-2647,65],[-2639,76],[-2630,91],
  [-2625,107],[-2627,123],[-2636,134],[-2648,138],[-2664,138],[-2680,134],
  [-2693,126],[-2700,116],[-2702,104],[-2697,86],[-2688,67],
];
const westRim = [[-2781,153],[-2762,127],[-2744,107],[-2720,87],[-2699,57],[-2684,32],[-2677,5],
  [-2669,-20],[-2658,-46],[-2645,-65],[-2635,-71]];
const northWestLanding = [-2507,-209], northEastLanding = [-2485,-220];
const peninsula = [[-2610,-78],[-2607,-102],[-2595,-108],[-2575,-117],[-2562,-137],[-2562,-159],
  [-2569,-174],[-2563,-189],[-2548,-194],[-2533,-198],[-2517,-201],northWestLanding];
const northRim = [northEastLanding,[-2494,-233],[-2489,-251],[-2480,-272],[-2462,-293],[-2447,-313],[-2434,-344],[-2423,-372],
  [-2403,-397],[-2397,-426],[-2387,-451],[-2371,-473],[-2358,-486]];
const inlandLake = [[-2562.5,46.2],[-2572.1,15.3],[-2540.4,-3],[-2533.7,-20.5],[-2511.2,-33.2],
  [-2485,-31],[-2467,-40.3],[-2446,-19],[-2403,-9.6],[-2391,-13],[-2387,-22],[-2371,-23],
  [-2350,-14],[-2330,-26],[-2319,-50],[-2307,-78],[-2292,-106],[-2286,-134],[-2291,-162],
  [-2286,-189],[-2293,-216],[-2306,-238],[-2333,-241],[-2364,-237],[-2394,-228],[-2421,-227],
  [-2442,-221],[-2466,-220],northEastLanding];
const southWalk = [[-2540.4,-3],[-2481,28],[-2472,13],[-2458,7],[-2412,19],[-2379,16],[-2361,44],
  southGate,[-2345,35],[-2331,31],[-2302,26],[-2302,-13],[-2330,-26]];

const loadWalk=(label,width,tone,points)=>({label,width,tone,points,path:measuredPath(points)});
export const parkWalks = [
  loadWalk('西园 · 疏林跑道',3.3,'track',westTrack),
  loadWalk('西园 · 筼筜湖南岸步道',3.9,'stone',westRim),
  loadWalk('西园 · 钢桥至跑道',2.8,'stone',[nanhuCrossing[0],[-2594.6,55.2],[-2618.3,66.9],[-2638.5,74],[-2647,65]]),
  loadWalk('西园 · 岸边到跑道',3,'stone',[[-2720,87],[-2711,98],[-2702,104]]),
  loadWalk('西园 · 南入口',2.8,'stone',[[-2627,123],[-2618,129],[-2605,137],[-2603,146]]),
  loadWalk('东园 · 后埭溪绿道',3.25,'stone',[[ -2610,-78],[-2606,-89],[-2599,-66],[-2593,-42],[-2591,-25],[-2585,-14],[-2570,1],[-2572.1,15.3]]),
  loadWalk('东园 · 北岸游线',3,'stone',peninsula),
  loadWalk('东园 · 湖湾北岸正线',3,'stone',northRim),
  loadWalk('东园 · 湖湾口短跨',2.45,'boardwalk',[northWestLanding,[-2498,-213],[-2492,-217],northEastLanding]),
  loadWalk('东园 · 南湖环线',3.1,'track',inlandLake),
  loadWalk('东园 · 东门入园',3.4,'stone',[eastGate,[-2268,-252],[-2281,-247],[-2295,-240],[-2306,-238]]),
  loadWalk('东园 · 主园路与南门',3.0,'track',southWalk),
  loadWalk('东园 · 南门站侧接入',3.15,'stone',[southGate,[-2350,66],[-2348,75]]),
  loadWalk('东园 · 天桥至东门人行道',3.4,'stone',[streetBridgeFlights[0][0],[-2222,-221],[-2234,-234],[-2245,-245],eastGate]),
  loadWalk('东园 · 钢桥桥头',3.4,'stone',[nanhuCrossing[1],[-2562.5,46.2]]),
];
export const housingPaths = housingWalk.map((points,i)=>loadWalk(i===0?'槟榔西里 · 街边绿化人行道':
  i===4?'湖滨东路 · 槟榔侧人行道':'南湖豪苑 · 入口与院路 '+i,
  i===0 ? 2.45 : i===1 ? 3.5 : 2.55,'stone',points));
export const westLawn = [[-2697,103],[-2691,87],[-2677,66],[-2665,59],[-2654,64],[-2646,75],
  [-2637,92],[-2631,107],[-2634,120],[-2643,129],[-2658,134],[-2674,130],[-2688,124],[-2695,114]];
const eastLawn = [[-2368,-88],[-2351,-94],[-2326,-105],[-2305,-102],[-2318,-79],[-2332,-58],[-2348,-42],[-2361,-47]];
const openEast = [[-2290,-195],[-2273,-205],[-2265,-195],[-2262,-178],[-2271,-163],[-2278,-154],[-2286,-168]];
const lawnProfiles = [[westLawn,1.56,[-2670,99],32],[eastLawn,1.68,[-2341,-70],28],[openEast,1.83,[-2276,-180],22]]
  .map(([ring,level,center, radius])=>({ring,level,center,radius, rim:measuredPath([...ring,ring[0]])}));
export const nanhuHousing = survey.blocks;
const exactRetirements = new Set([...survey.retire,...survey.blocks].map(({rings})=>shapeKey(rings)));
export function retireNanhuHousing(building) {
  const [x,z]=building.rings[0][0];
  return !building.base && x>-2300 && x<-2085 && z>-455 && z<-195 && exactRetirements.has(shapeKey(building.rings));
}

// Existing waterline and bathymetry prepare the banks before this dry-land trim.
export function gradeNanhuLawns(x,z,original) {
  if(x < -2705 || x > -2250 || z < -212 || z > 142)return original;
  for(const {ring,level,center,radius,rim} of lawnProfiles){
    if(!inRing(x,z,ring))continue;
    const fade=Math.min(1,rim.nearest(x,z).distance/7);
    const crown=Math.max(0,1-Math.hypot(x-center[0],z-center[1])/radius)*.37;
    return original+(level+crown-original)*fade;
  }
  return original;
}
const groundLines=[...parkWalks.filter(w=>w.tone!=='boardwalk'),...housingPaths];
const bridgeLines=[{path:measuredPath(streetBridgeHeads),width:3.6},
  ...streetBridgeFlights.map(points=>({path:measuredPath(points),width:3.2})),
  ...parkWalks.filter(w=>w.tone==='boardwalk'),
  {path:measuredPath(nanhuCrossing),width:3.4}];
export function replacesNanhuFootway(x,z,ux,uz,bridge) {
  if(x < -2810 || x > -2090 || z < -495 || z > 157)return false;
  return (bridge ? bridgeLines : groundLines).some(({path,width})=>{
    const near=path.nearest(x,z);
    return near.distance < width/2+1.3 && Math.abs(ux*near.ux+uz*near.uz)>.78;
  });
}
const treeLines=[...groundLines,...bridgeLines];
export function nanhuPlantingGap(x,z) {
  if(x < -2802 || x > -2090 || z < -493 || z > 151)return false;
  if(lawnProfiles.some(({ring})=>inRing(x,z,ring)))return true;
  return treeLines.some(({path,width})=>path.nearest(x,z).distance<width/2+.92);
}
