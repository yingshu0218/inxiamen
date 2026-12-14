import { measuredPath } from './measured-path.js';

// OpenStreetMap 1250798684/5 and the lower step of 651901706.
// Bay Park owns the bridge, stair and west-side crossing up to this foot.
export const bayBridgeSouthFoot = [-5202,473.3];
export const westLakeBridgeJoin = [-5204,367.9];
export const westDikeSouthTurn = [-5164.4,1097.2];

export const westDikeWalkLevel = (geo,x,z) =>
  Math.max(1.12,geo.heightAt(x,z)+.23,geo.roadTerrainAt(x,z)+.23);

export const westDikeWalks = [
  { id:'west-to-south', width:2.5, points:[[-5210.8,291.2],westLakeBridgeJoin,[-5198.6,429],[-5197.8,442.7],
    [-5196.25,473.3],[-5189.1,616.3],westDikeSouthTurn,[-5159,1098],[-5141,1095],[-5110,1088],
    [-5053,1070],[-4992,1050],[-4956,1038],[-4921,1027]] },
  { id:'stair-foot-south', width:2.24, points:[bayBridgeSouthFoot,[-5197.5,473.3]] },
  { id:'stair-foot-north', width:2.24, points:[[-5201.4,443],[-5199.05,443]] },
].map(walk=>({...walk,line:measuredPath(walk.points)}));

const aroundWestDike = (x,z) => x>=-5215 && x<=-4918 && z>=286 && z<=1102;

export function westDikeReserved(x,z) {
  return aroundWestDike(x,z) && westDikeWalks.some(({line,width})=>line.nearest(x,z).distance<width/2);
}

export function replacesWestDikePath(x,z,ux,uz,bridge) {
  if (bridge || !aroundWestDike(x,z)) return false;
  return westDikeWalks.some(path=>{
    const near=path.line.nearest(x,z);
    return near.distance < path.width/2+.8 && Math.abs(ux*near.ux+uz*near.uz)>.9;
  });
}

export const westDikeViews = [
  {id:'yundang-west-dike-crossing',name:'筼筜湖 · 海湾公园天桥湖侧',
    kind:'俯看湖侧梯脚、湖滨西路与东门方向的街面',
    x:-5203,z:456,focusHeight:4,fov:53,view:{x:-5126,z:553,y:78},
    portraitView:{x:-5113,z:572,y:103},portraitFovBoost:18,chartName:'海湾公园天桥',chartOffset:[-22,13]},
  {id:'yundang-west-dike-south-turn',name:'筼筜湖 · 西堤南岸转角',
    kind:'回看湖滨西路沿湖步道转向白鹭洲南岸的交接',
    x:-5119,z:1085,focusHeight:2,fov:55,view:{x:-4980,z:896,y:95},portraitFovBoost:18},
  {id:'yundang-west-dike-low',name:'筼筜湖 · 西岸至南岸步道',
    kind:'沿湖滨西路湖侧向南，经过天桥与西南转角，回到白鹭洲南岸',
    x:-5093,z:379,lookAt:{x:-5050,z:1000},focusHeight:28,fov:65,view:{x:-5093,z:379,y:64}},
];
