import { registerLandmarkDetail } from '../landmark-detail.js';
import { inRing } from '../scenery-mesh.js';
import { partRing, renderSportsSite } from './geometry.js';

const baseModules = import.meta.glob(
  ['./island.js', './campus.js', './gulangyu.js', './city-center.js'],
  { eager: true, import: 'sportsSites' },
);
const campusSupplements = import.meta.glob('./campus-*-supplement.js', {
  eager: true, import: 'sportsSites',
});
const sitesById = new Map(
  [...Object.values(campusSupplements).flat(), ...Object.values(baseModules).flat()]
    .map(site => [site.id, site]),
);
export const sportsSites = [...sitesById.values()];

const built=sportsSites.filter(site=>site.status==='built' && site.parts?.length);
function extent(points) {
  const x=points.map(point=>point[0]),z=points.map(point=>point[1]);
  return [Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];
}
const cells=new Map(),cell=240;
function bin(x,z){return Math.floor(x/cell)+','+Math.floor(z/cell);}
for(const site of built)for(const part of site.parts){
  const ring=partRing(part);
  if(!ring.length)continue;
  const [x0,z0,x1,z1]=extent(ring);
  for(let ix=Math.floor(x0/cell);ix<=Math.floor(x1/cell);ix++)for(let iz=Math.floor(z0/cell);iz<=Math.floor(z1/cell);iz++){
    const key=ix+','+iz;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push({x0,z0,x1,z1,ring});
  }
}

export function sportsReserved(x,z){
  return cells.get(bin(x,z))?.some(part=>x>=part.x0 && x<=part.x1 && z>=part.z0 && z<=part.z1 && inRing(x,z,part.ring))??false;
}

export const sportsViews=built.map(site=>{
  const span=site.parts.flatMap(part=>partRing(part));
  const [a,b,c,d]=extent(span);
  const x=(a+c)*.5,z=(b+d)*.5,width=Math.max(26,c-a,d-b);
  const name=site.aliases?.includes('人民体育场') && site.group
    ? site.name+' · '+site.group : site.name;
  return {x,z,groundRelative:true,focusHeight:site.type==='hall'?6:1,fov:49,
    view:{x:x+width*.65,z:z+width*.95,y:Math.max(46,width*.83)},
    portraitView:{x:x+width*.62,z:z+width*.97,y:Math.max(62,width*1.25)},portraitFovBoost:16,
    locationNote:site.id.startsWith('sport-campus-') && !site.parts.some(p=>p.kind==='hall')
      ? '此观景位对应校园运动场地，校园通行情况待核。' : undefined,
    kind:site.group??site.district,aliases:site.aliases,...site.view,id:site.id,name};
});

export function registerSports(parent,geo,material,obstacles) {
  for(const site of built)
    registerLandmarkDetail(parent,material,site.name,batch=>renderSportsSite(batch,geo,site,obstacles),{scale:2.1});
}
