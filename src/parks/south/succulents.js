import { drawLandmarkPart, skipLandmarkRegistration } from '../../landmark-detail.js';
import { ellipse, localFrame, paveFootprint, rect, terrace, up } from '../../landmark-forms.js';
import { pathTube } from '../../landmark-haicang.js';
import { measuredPath, ribbon } from '../../measured-path.js';
import { cylinder, groundY, inRing, litSurface, prism, randomSource } from '../../scenery-mesh.js';

const westHouse = {
  inner:[[-2990,3052],[-2983,3053],[-2977,3055],[-2971,3058]],
  outer:[[-2998,3039],[-2988,3030],[-2975,3031],[-2960,3044]],
};
const eastHouse = {
  inner:[[-2899,3048],[-2893,3045],[-2887,3045],[-2883,3042],[-2880,3035],[-2878,3030]],
  outer:[[-2901,3057],[-2893,3064],[-2882,3066],[-2867,3063],[-2862,3052],[-2866,3030]],
};
const forestHouse = [[-2797,3021],[-2782,3020],[-2779,3042],[-2794,3043]];
const footprint = house => [...house.inner,...house.outer.toReversed()];
const succulentHouses = [footprint(westHouse),footprint(eastHouse),forestHouse];

const road = measuredPath([[-3013,3168],[-3007,3143],[-3002,3119],[-2996,3106],[-2984,3099],[-2964,3100]]);
const lowerWalk = measuredPath([[-3007,3143],[-2988,3147],[-2966,3142],[-2941,3135],[-2919,3133],[-2895,3138],[-2872,3146]]);
const eastWalk = measuredPath([[-2919,3133],[-2893,3122],[-2891,3108],[-2891,3093],[-2895,3080],[-2887,3068]]);
const westWalk = measuredPath([[-2984,3099],[-2976,3087],[-2975,3072],[-2978,3058]]);
const timber = measuredPath([[-2975,3072],[-2966,3065],[-2958,3066],[-2951,3074],[-2946,3081]]);
const grating = measuredPath([[-2946,3081],[-2938,3088],[-2931,3089],[-2922,3084],[-2914,3083],[-2905,3089],[-2898,3091],[-2891,3093]]);
export const succulentWalks = [road,lowerWalk,eastWalk,westWalk,timber,grating];

const beds = [
  [[-2998,3118],[-2988,3108],[-2961,3109],[-2955,3117],[-2961,3133],[-2984,3141],[-3000,3136]],
  [[-2958,3082],[-2946,3075],[-2930,3067],[-2909,3071],[-2898,3081],[-2908,3099],[-2932,3105],[-2946,3101]],
  [[-2954,3106],[-2938,3098],[-2917,3101],[-2899,3104],[-2905,3122],[-2928,3128],[-2949,3131]],
];

export function succulentTreeGap(x,z) {
  if (x < -3017 || x > -2777 || z < 3017 || z > 3171) return false;
  return succulentHouses.some(ring=>inRing(x,z,ring)) || beds.some(ring=>inRing(x,z,ring)) ||
    succulentWalks.some(path=>path.nearest(x,z).distance < 3.2);
}

function renderGlasshouse(batch,geo,index,house,withDome,near) {
  const ring = footprint(house), y = terrace(batch,geo,ring,.28,'#b7b6a8');
  const rise = withDome ? 3.1 : 2.45;
  const roof = house.inner.map(([x,z],i)=> {
    const [u,v] = house.outer[i];
    return [up([x,z],y+3.1),up([x+(u-x)*.23,z+(v-z)*.23],y+3.6+rise*.56),
      up([(x+u)/2,(z+v)/2],y+3.6+rise),up([x+(u-x)*.79,z+(v-z)*.79],y+3.45+rise*.72),up([u,v],y+3.4)];
  });
  prism(batch,ring,y,y+3.32,'#7c938d','#a5bdb3',litSurface.greenGlass);
  for (let k=1;k<roof.length;k++) for (let j=1;j<roof[k].length;j++) {
    batch.top([roof[k-1][j-1],roof[k][j-1],roof[k][j],roof[k-1][j]],
      j%2 ? '#adbfba' : '#9eb6af',litSurface.greenGlass);
  }
  for (const rib of roof) pathTube(batch,rib,.08,'#d7e0d9',near ? 5 : 3);
  if (near) for (let j=0;j<roof[0].length;j++)
    pathTube(batch,roof.map(rib=>rib[j]),.068,'#dce1db',4);
  let high = y+3.6+rise;
  if (withDome) {
    const [x,z] = [-2891,3049.6], base=y+5.25;
    const frame = localFrame([x,z]);
    const levels = [[0,7.2],[1.3,7.2],[2.65,5.9],[3.75,4.4],[4.32,2.4],[4.6,.25]];
    const ribs=levels.map(([h,r])=>ellipse(frame,0,0,r,r,near?16:12).map(p=>up(p,base+h)));
    for (let j=1;j<ribs.length;j++) for (let i=0;i<ribs[j].length;i++) {
      const next = (i+1)%ribs[j].length;
      batch.top([ribs[j-1][i],ribs[j][i],ribs[j][next],ribs[j-1][next]],'#b8cbc4',litSurface.greenGlass);
    }
    for (let i=0;i<ribs[0].length;i+=near?1:3)
      pathTube(batch,ribs.map(level=>level[i]),.075,'#e1e6de',4);
    if (near) for (const row of ribs.slice(0,-1)) pathTube(batch,[...row,row[0]],.064,'#e0e5df',4);
    high=base+4.6;
  }
  index.add(ring,high);
}

function renderGrating(batch,geo,near) {
  const deck = (x,z,s)=>groundY(geo,x,z)+.23+.19*Math.min(1,(grating.length-s)/5);
  const rows = grating.sections(2.4);
  ribbon(batch,rows,-2.4,2.4,(x,z)=>groundY(geo,x,z)+.18,'#b8aa96');
  ribbon(batch,rows,-1.24,1.24,deck,'#91a7ad',litSurface.stone);
  const edge = (row,side,raise) => {
    const x=row.x+side*1.24*row.rx, z=row.z+side*1.24*row.rz;
    return [x,deck(x,z,row.s)+raise,z];
  };
  for (const side of [-1,1]) pathTube(batch,rows.map(row=>edge(row,side,-.04)),.11,'#627c80',4);
  const guarded = rows.filter(row=>row.s<11);
  for (const side of [-1,1]) {
    pathTube(batch,guarded.map(row=>edge(row,side,.88)),.048,'#828f8f',5);
    for (let i=0;i<guarded.length;i+=2) {
      const [x,y,z]=edge(guarded[i],side,0);
      cylinder(batch,x,z,y-.42,y+.93,.048,.048,'#7d8c8a',5);
    }
  }
  if (near) for (const row of grating.sections(.72))
    pathTube(batch,[edge(row,-1,.017),edge(row,1,.017)],.018,'#bcc9c8',3);
}

function renderBeds(batch,geo,near) {
  for (const [bed,ring] of beds.entries()) {
    const random=randomSource(21192+bed);
    const [xs,zs] = [0,1].map(k=>ring.map(p=>p[k]));
    const [x0,z0,x1,z1]=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
    paveFootprint(batch,ring,(x,z)=>groundY(geo,x,z)+.12,'#bfa984',3,litSurface.stone);
    for (let i=0;i<(near?155:75);i++) {
      const x=x0+(x1-x0)*random(), z=z0+(z1-z0)*random();
      if (!inRing(x,z,ring) || succulentWalks.some(path=>path.nearest(x,z).distance<2.8)) continue;
      const y=groundY(geo,x,z)+.17, spread=random(), width=.14+random()*.16;
      if (spread>.49) {
        const height=1.5+random()*3.1;
        const green=['#54674a','#687f4c','#78864f'][i%3];
        cylinder(batch,x,z,y,y+height,width,width*.78,green,5);
        if (near || spread>.82) pathTube(batch,[[x,y+height*.31,z],[x+.48,y+height*.48,z+.23],
          [x+.57,y+height*.81,z+.28]],width*.68,green,5);
      } else {
        const size=.21+random()*.23;
        cylinder(batch,x,z,y,y+.36,size,size*.66,spread>.2?'#7b854e':'#8c826d',6);
      }
    }
  }
}

export function buildSucculents(batch,geo,lamps,obstacles) {
  drawLandmarkPart(batch,'多肉植物区 · 两座玻璃展馆和旱河环路',(part,first)=> {
    const near=part.landmarkTier===undefined || part.landmarkTier===2;
    const index=first ? obstacles : skipLandmarkRegistration;
    renderGlasshouse(part,geo,index,westHouse,false,near);
    renderGlasshouse(part,geo,index,eastHouse,true,near);
    const boxY=terrace(part,geo,forestHouse,.24,'#c7c5b6');
    prism(part,forestHouse,boxY,boxY+3.6,'#a6b0a7','#758f87',litSurface.greenGlass);
    paveFootprint(part,rect(localFrame([-2787.3,3030],-.08),0,0,10,14),()=>boxY+3.67,'#91aca4',0,litSurface.greenGlass);
    index.add(forestHouse,boxY+3.67);
    renderBeds(part,geo,near);
    const level=(x,z)=>groundY(geo,x,z)+.23;
    for (const [i,path] of [road,lowerWalk,eastWalk,westWalk].entries())
      ribbon(part,path.sections(2.3),i?-1.38:-2.45,i?1.38:2.45,level,i?'#c6b898':'#b8ac99',litSurface.stone);
    const timberLevel=(x,z,s)=>groundY(geo,x,z)+.23+.19*Math.max(0,1-(timber.length-s)/5);
    ribbon(part,timber.sections(2.15),-1.08,1.08,timberLevel,'#8f7358');
    renderGrating(part,geo,near);
  },2.55);
}
