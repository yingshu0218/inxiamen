// Metres in the city frame. See the dated survey in the XM-007 acceptance record.
import { westDikeReserved, westDikeViews } from './yundang-west-dike-layout.js';
import { measuredPath } from './measured-path.js';
import { inRect } from './landmark-forms.js';

export const academyCentre = [-3294.2,-140.1];
export const academyAngle = -.373;
export const theatreCentre = [-4314.0,576.4];
export const theatreRadius = 48.5;

const alignments = [
  ['coffee', 3.1, [[-5067.2,341.3],[-5059,348],[-4970,350],[-4840,345],[-4680,337],[-4561,330],[-4540,331],[-4521,339],[-4507,349],[-4498,365],[-4491,453],[-4446,435],[-4353,403],[-4272.6,382.6]]],
  ['north-bridge', 4.4, [[-4272.6,382.6],[-4250.4,457.1]]],
  ['west-park', 3.3, [[-4250.4,457.1],[-4246,479],[-4265,495],[-4289,506],[-4306,512],[-4322,520],[-4332,533],[-4345,545],[-4354,561],[-4357,581],[-4353,598],[-4344,611],[-4330,620],[-4312,624],[-4295,621],[-4291,617]]],
  ['theatre-exit', 3.3, [[-4291,617],[-4270,617],[-4242,611],[-4231,615],[-4226,632],[-4220,655.9]]],
  ['south-bridge', 4.7, [[-4220,655.9],[-4209,737.9]]],
  ['south-west', 2.5, [[-4921,1027],[-4804,994],[-4655,949],[-4511,902],[-4493,894],[-4468,891],[-4465,868],[-4465,818],[-4464,784],[-4462,770],[-4450,764],[-4421,757],[-4322,744],[-4209,737.9]]],
  ['south-east', 2.5, [[-4209,737.9],[-4050,716],[-3908,697.6],[-3855.7,691.1]]],
  ['academy-loop', 2.8, [[-3407,-165],[-3401,-168],[-3393,-169],[-3324,-248],[-3318.9,-259.1],[-3309.5,-250.8],[-3302.6,-244.5],[-3286,-239],[-3266,-237.8],[-3237,-233.6],[-3225,-220],[-3215,-207],[-3212,-183],[-3211,-170],[-3207,-145],[-3206,-120]]],
  ['academy-garden', 2.2, [[-3291.7,-193.9],[-3277.5,-174.8],[-3270.9,-153.2],[-3260.8,-123.8],[-3263.4,-103.9],[-3262.2,-96.8]]],
  ['guide-bank', 2.8, [[-3215.5,-343.4],[-3193.5,-356.2],[-3159.8,-370.6],[-3116.1,-385.2],[-3096.8,-391.7],[-3061,-403.6],[-2927.7,-442.4],[-2777.8,-486.4],[-2628,-530.6]]],
];

export const waterfrontWalks = alignments.map(([id,width,points]) => {
  const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
  return { id, width, points, line:measuredPath(points), bridge:id.endsWith('-bridge'),
    bounds:[Math.min(...xs)-5, Math.min(...zs)-5, Math.max(...xs)+5, Math.max(...zs)+5] };
});

export function corridorPathAt(x,z,ux,uz,bridge) {
  if (x < -5075 || x > -2622 || z < -537 || z > 1032) return false;
  return waterfrontWalks.some(walk => {
    const [x0,z0,x1,z1] = walk.bounds;
    if (walk.bridge !== bridge || x<x0 || z<z0 || x>x1 || z>z1) return false;
    const near=walk.line.nearest(x,z);
    return near.distance < walk.width/2+1.1 && Math.abs(ux*near.ux+uz*near.uz)>.88;
  });
}

export function corridorReserved(x,z) {
  if (westDikeReserved(x,z)) return true;
  if (x < -5075 || x > -2622 || z < -537 || z > 1032) return false;
  if (Math.abs(x-academyCentre[0])<33 && Math.abs(z-academyCentre[1])<32 &&
      inRect(x,z,academyCentre,academyAngle,24.2,19.5)) return true;
  if (Math.abs(x+4058)<40 && Math.abs(z+110)<42 && inRect(x,z,[-4058,-110],-.35,24.3,20.6)) return true;
  if (Math.abs(x-theatreCentre[0])<theatreRadius && Math.hypot(x-theatreCentre[0],z-theatreCentre[1])<theatreRadius) return true;
  return waterfrontWalks.some(({bounds:[x0,z0,x1,z1],line,width}) =>
    x>=x0 && x<=x1 && z>=z0 && z<=z1 && line.nearest(x,z).distance<width/2+.4);
}

export const yundangViews = [
  ...westDikeViews,
  {id:'yundang-west-theatre',name:'白鹭洲西公园 · 水上广场',kind:'沿南侧步桥望扇形看台与筼筜路北岸',
    x:-4314,z:576,focusHeight:3.6,fov:55,view:{x:-4352,z:793,y:105},
    portraitView:{x:-4371,z:825,y:155},portraitFovBoost:18,chartName:'西公园',chartOffset:[-15,23]},
  {id:'yundang-academy',name:'筼筜书院 · 东公园',kind:'从东岸半圆平台看灰瓦合院与导流堤',
    x:-3294,z:-140,focusHeight:5.4,fov:47,view:{x:-3143,z:-97,y:84},
    portraitView:{x:-3140,z:-67,y:107},portraitFovBoost:23,chartName:'筼筜书院',chartOffset:[12,22]},
  {id:'yundang-civic-garden',name:'湖滨北路 · 人民会堂街廓',kind:'从会堂东侧回看北广场、滨北路口与市府',
    x:-4058,z:-110,focusHeight:5,fov:58,view:{x:-3850,z:68,y:137},
    portraitView:{x:-3807,z:108,y:178},portraitFovBoost:18},
  {id:'yundang-guide-bank',name:'筼筜湖 · 导流堤桥头',kind:'沿堤看跨水步桥、湖滨北路与广电中心',
    x:-2668,z:-543,focusHeight:4.6,fov:62,view:{x:-2927,z:-324,y:81},
    portraitView:{x:-2949,z:-270,y:122},portraitFovBoost:15},
];
