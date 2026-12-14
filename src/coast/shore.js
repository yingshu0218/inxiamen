import beaches from './beaches.json' with {type:'json'};
import {survey} from './layout.js';
import {wuyuanBeachWalk} from './beach-access.js';
import {inRing} from '../scenery-mesh.js';

const outline=survey.beaches.find(f=>f.id===164688343).points;
export function baichengGrade(coastDistance) {
  return {bounds:[-3050,4900,-2350,5500], grade(x,z,original){
    let ground=original;
    if(inRing(x,z,outline)){
      // Blend from sea level to the DEM berm over the mapped beach.
      const shore=Math.max(0,coastDistance(x,z)), blend=Math.min(1,shore/36);
      ground=Math.min(original,.55+.045*shore+(original-.55)*blend*blend);
    }
    // Local revetment at the new beach access. Preserve the upper walk grade.
    const dx=x+2612,dz=z-5075, along=.915*dx+.404*dz, seaward=-.404*dx+.915*dz;
    const side=Math.max(0,Math.min(1,(17-Math.abs(along))/7));
    const apron=Math.max(0,Math.min(1,seaward/5.5,(22-seaward)/10));
    return ground-1.6*side*apron;
  }};
}

function edgeClearance(points,x,z,limit=20) {
  let squared=limit*limit;
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i],dx=bx-ax,dz=bz-az;
    const length2=dx*dx+dz*dz;
    if(!length2)continue;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/length2));
    squared=Math.min(squared,(x-ax-t*dx)**2+(z-az-t*dz)**2);
  }
  return Math.sqrt(squared);
}

const feather=t=>{
  const w=Math.max(0,Math.min(1,t));
  return w*w*(3-2*w);
};

const profiledBeaches=new Set([
  'pearl-west','pearl-east','zeng-west','zeng-east','sunbay','sunbay-apron',
  'wuyuan-north','wuyuan-south','wuyuan-marsh-mouth','guanyin-north','guanyin-south',
]);
const existingProfiles=new Set(['pearl-west','pearl-east','zeng-east','wuyuan-north']);

function legacyBeachHeight(original,shore,slope,edge) {
  const wet=.34+slope*Math.min(shore,38);
  const t=Math.min(1,shore/40);
  const target=wet+(original-wet)*t*t;
  const grade=Math.max(.26+slope*Math.min(shore,11),Math.min(original,target));
  const edgeFade=grade>original&&original<.12?1:feather(edge/12);
  return original+(grade-original)*edgeFade;
}

function shoreProfile(original, shore, slope) {
  // The representative sea plane is Y=.12. Ease across its signed edge
  // before blending inland into the DEM berm and the existing approach.
  const ramp=.40+(shore<0?.12:slope)*Math.min(shore,48);
  if(shore<0) return original+(ramp-original)*feather(1+shore/17);
  return ramp+(original-ramp)*feather((shore-23)/43);
}

// Flatten the visible sandy or gravel intertidal berm only within the traced
// footprint. Walking surfaces outside it keep their existing terrain grade.
export function islandBeachGrades(coastDistance) {
  const regions=new Map(beaches.regions.map(region=>[region.id,region]));
  const places=[
    [[-4050,4700,-3050,5200],['tio'],.045],
    [[-2350,5250,-900,5750],['pearl-west','pearl-east','calligraphy'],.070],
    [[-900,5500,-650,5850],['zeng-west'],.062],
    [[-550,5800,850,6300],['zeng-east','tianquan','tianquan-east'],.085],
    [[850,5400,1450,6150],['sunbay','sunbay-apron'],.061,12.5],
    [[3900,-6350,4650,-5350],['wuyuan-north'],.040],
    [[4800,-5350,5250,-5100],['wuyuan-south'],.052],
    [[4850,-5100,5000,-4850],['wuyuan-marsh-mouth'],.028],
    [[4350,1050,6100,3100],['sign-sand','exhibition'],.045],
    [[6750,-5550,7250,-3050],['changwei'],.038],
    [[6950,-3050,7300,-2200],['guanyin-north'],.040,12.5],
    [[7000,-1650,7350,-1300],['guanyin-south'],.046,12.5],
  ];
  const travel=[...survey.walks,...survey.bikes].map(track=>track.points).concat([wuyuanBeachWalk]);
  return places.map(([bounds,ids,slope,step])=>{
    const nearby=line=>line.some(([x,z])=>
      x>=bounds[0]-60&&x<=bounds[2]+60&&z>=bounds[1]-60&&z<=bounds[3]+60);
    const roads=survey.roads.map(road=>road.points).filter(nearby);
    const paths=travel.filter(nearby);
    const rings=ids.map(id=>{
      const region=regions.get(id);
      const points=region.polygon??survey.beaches.find(feature=>feature.id===region.base).points;
      const [x0,z0,x1,z1]=points.reduce(([west,north,east,south],[x,z])=>
        [Math.min(west,x),Math.min(north,z),Math.max(east,x),Math.max(south,z)],
        [Infinity,Infinity,-Infinity,-Infinity]);
      return {points:[...points,points[0]], profile:profiledBeaches.has(id),
        existing:existingProfiles.has(id), bounds:[x0,z0,x1,z1]};
    });
    return {bounds,step,grade(x,z,original){
      const shore=coastDistance(x,z);
      let site,inside=false;
      for (const ring of rings) {
        const [x0,z0,x1,z1]=ring.bounds;
        const margin=ring.profile?14:0;
        if(x<x0-margin || x>x1+margin || z<z0-margin || z>z1+margin)continue;
        if(inRing(x,z,ring.points)) {
          site=ring; inside=true; break;
        }
        if(ring.profile && shore<11 && edgeClearance(ring.points,x,z,14)<14)site=ring;
      }
      if(!site || (shore<0 && !site.profile))return original;
      const clear=Math.min(20,...roads.map(line=>edgeClearance(line,x,z)));
      const roadFade=feather((clear-9)/10);
      const edge=edgeClearance(site.points,x,z);
      const previous=shore>=0 && inside && (!site.profile || site.existing)
        ? original+(legacyBeachHeight(original,shore,slope,edge)-original)*roadFade : original;
      if(site.profile) {
        const pathClear=Math.min(12,...paths.map(line=>edgeClearance(line,x,z,12)));
        const pathFade=feather((pathClear-3.5)/6);
        const footprint=inside
          ? 1-feather((shore-9)/15)*(1-feather(edge/12))
          : 1-feather(edge/14);
        const ramp=shoreProfile(original,shore,slope);
        return previous+(ramp-previous)*roadFade*pathFade*footprint;
      }
      return previous;
    }};
  });
}
