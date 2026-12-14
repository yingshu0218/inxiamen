import {measuredPath} from '../../measured-path.js';
import xiagangPlan from '../../xiagang-plan.json' with {type:'json'};

const [westWalkName,westWalkWidth,westWalkPoints]=xiagangPlan.walks.find(([name])=>name==='铁路文化公园');
const westJoin=westWalkPoints.findIndex(([x])=>x===-4323);
const westApproach=measuredPath(westWalkPoints.slice(0,westJoin+1));
const approachEnd=westApproach.sample(westApproach.length);
export const xiagangRailSeam={name:westWalkName,width:westWalkWidth,approach:westApproach,
  rx:approachEnd.uz,rz:-approachEnd.ux};
export const railSeamBlend=(end,station)=>end.id==='west'?Math.max(0,1-(end.path.length-station)/12):0;

// OSM ways 183695625, 1444714507 and 885917910. Keep the buried
// alignment separate from the exposed park and the public streets.
export const railEnds = [
  {id:'west',points:westWalkPoints.slice(westJoin).reverse(),inside:[-3902.9,3208.3],floor:29.4},
  {id:'east',points:[[-3801.6,3003.1],[-3798.3,2981],[-3798.3,2958.6],[-3801.9,2938.5],
    [-3810.6,2919.1],[-3813.3,2885.1],[-3818.6,2850.4],[-3812.1,2808.6],[-3801.6,2770.1],
    [-3795.4,2744.1],[-3760.1,2701.5],[-3700.4,2639.8],[-3685.2,2623.9]],inside:[-3902.9,3208.3],floor:41.15},
].map(end=>{
  const [x,z]=end.points[0],dx=end.inside[0]-x,dz=end.inside[1]-z,d=Math.hypot(dx,dz);
  return {...end,x,z,ux:dx/d,uz:dz/d,path:measuredPath(end.points)};
});
const clamp=t=>Math.max(0,Math.min(1,t));
export function portalLocal(end,x,z){
  const dx=x-end.x,dz=z-end.z;
  return [dx*end.ux+dz*end.uz,-dx*end.uz+dz*end.ux];
}
export function portalTerrain(end,x,z,original){
  const [s,w]=portalLocal(end,x,z);
  if(s< -31||s>16||Math.abs(w)>12)return original;
  const weight=clamp((s+31)/16)*clamp((16-s)/6)*clamp((12-Math.abs(w))/5);
  return Math.min(original,original+(end.floor-.28-original)*weight*weight*(3-2*weight));
}
export const eastPortalGrade={bounds:[-3875,2925,-3725,3075],grade:(x,z,h)=>portalTerrain(railEnds[1],x,z,h)};
export function hongshanTreeGap(x,z){
  if(x< -4330||x> -3676||z<2616||z>3590)return false;
  return railEnds.some(end=>{
    const [s,w]=portalLocal(end,x,z);
    if(s> -32&&s<13&&Math.abs(w)<5.9)return true;
    return end.path.nearest(x,z).distance<2.6;
  });
}
