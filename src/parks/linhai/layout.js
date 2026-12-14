import survey from './survey.json' with {type:'json'};
import accessStairs from './access-stairs.json' with {type:'json'};
import { measuredPath } from '../../measured-path.js';
import { inRing } from '../../scenery-mesh.js';

export { survey };
export const coastLanding = [129.9, 5880.2];
export const watchTower = [315, 4260.4];
export const existingGround = new Set(['895819327', '472104832']);
const approach = [326.1, 4258.2], foot = [311, 4264.5];

// The two short OSM ways inside the tower contain only fragments of the spiral.
// Fit its five expanding levels between the surveyed foot and bridge endpoints.
function spiral() {
  const angle = p => Math.atan2(p[1]-watchTower[1], p[0]-watchTower[0]);
  const radius = p => Math.hypot(p[1]-watchTower[1], p[0]-watchTower[0]);
  const turn = Math.PI*2, a = angle(foot);
  const sweep = turn*4 + ((angle(approach)-a+turn)%turn);
  const points = Array.from({length:169}, (_,i) => {
    const t=i/168, r=radius(foot)*(1-t)+radius(approach)*t;
    return [watchTower[0]+r*Math.cos(a+sweep*t),watchTower[1]+r*Math.sin(a+sweep*t)];
  });
  points[0]=foot; points[168]=approach;
  return {source:'wanghu-spiral',kind:'spiral',points};
}
const lines=[...survey.ways,spiral(),...accessStairs];
// Subdivide the lake path at the two ends of the actual crest; the deck itself
// provides the walking surface here, avoiding a second strip on top of the dam.
const shore=lines.findIndex(w=>w.source==='1231732610');
const {points}=lines[shore];
lines.splice(shore,1,
  {source:'1231732610',kind:'park',points:points.slice(0,-7)},
  {source:'1231732610-crest',kind:'crest',points:points.slice(-8,-1)},
  {source:'1231732610-west',kind:'park',points:points.slice(-2)});

export const tracks=lines.map(w=>({...w,path:measuredPath(w.points)}));
const segmentCells=new Map();
const key=(x,z)=>Math.floor(x/64)*4096+Math.floor(z/64);
for(const {points,kind,source} of tracks)for(let j=1;j<points.length;j++){
  const [ax,az]=points[j-1],[bx,bz]=points[j];
  const dx=bx-ax,dz=bz-az,len2=dx*dx+dz*dz;
  if(!len2)continue;
  const line={ax,az,dx,dz,len2,kind,source};
  for(let x=Math.floor((Math.min(ax,bx)-8)/64);x<=Math.floor((Math.max(ax,bx)+8)/64);x++)
    for(let z=Math.floor((Math.min(az,bz)-8)/64);z<=Math.floor((Math.max(az,bz)+8)/64);z++){
      const k=x*4096+z;
      if(!segmentCells.has(k))segmentCells.set(k,[]);
      segmentCells.get(k).push(line);
    }
}
export function replacesLinhaiFootway(x,z,ux,uz,bridge) {
  return segmentCells.get(key(x,z))?.some(({ax,az,dx,dz,len2,kind,source})=>{
    if(existingGround.has(source)|| kind==='crest')return false;
    const isBridge=kind==='viaduct'||kind==='spiral';
    if(kind!=='stairs' && Boolean(bridge)!==isBridge)return false;
    if(Math.abs(ux*dx+uz*dz)<.86*Math.sqrt(len2))return false;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len2));
    return (ax+t*dx-x)**2+(az+t*dz-z)**2<2.8**2;
  })??false;
}
export function nearTrail(x,z,margin=5.2){
  return segmentCells.get(key(x,z))?.some(({ax,az,dx,dz,len2})=>{
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len2));
    return (ax+t*dx-x)**2+(az+t*dz-z)**2<margin*margin;
  })??false;
}
// The low planting beds on the photographed terrace have open sky above them.
export const terraceBeds=[[439,3592],[453,3584],[471,3576],[476,3583],[465,3603],[457,3613]];
export const inTerrace=(x,z)=>x>=439&&x<=476&&z>=3576&&z<=3613&&inRing(x,z,terraceBeds);
export const canopyPatch=(x,z)=>x>=-450 && x<380 && z>=3510 && z<4290 && inRing(x,z,survey.parkBoundary);
export function replacesTrailFootprint(x,z){
  // The 2025-08-06 tile shows the two viaducts and tree cover at this XMC1 block.
  if(Math.abs(x-2852.25)<.75 && Math.abs(z+2087.875)<.75)return true;
  return Math.abs(x-watchTower[0])<8 && Math.abs(z-watchTower[1])<8 && inRing(x,z,survey.towerFootprint);
}
