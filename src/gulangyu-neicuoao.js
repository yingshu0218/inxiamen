import lanes from './gulangyu-lane-houses.json' with { type: 'json' };
import survey from './gulangyu-neicuoao.json' with { type: 'json' };

export const neicuoaoSurvey = survey;
const surveyed = new Map(survey.buildings.map(record => [record.match, record]));

export function neicuoaoFootprintKey(ring) {
  let x = 0, z = 0;
  for (const point of ring) {
    x += point[0];
    z += point[1];
  }
  return [Math.round(2*x/ring.length),Math.round(2*z/ring.length),ring.length].join(',');
}

const laneHomes = new Map(lanes.flatMap(site => site.buildings.map(h => [JSON.stringify(h.original),h])));
export function islandLanePieces(building) {
  const ring = building.rings[0], [x,z] = ring[0];
  if (x < -7030 || x > -6360 || z < 3300 || z > 3815) return;
  const house = laneHomes.get(JSON.stringify(ring));
  if (house) return [{...building,...neicuoaoHouse(house),rings:[house.ring]}];
}

export function neicuoaoPieces(building) {
  const point = building.rings[0][0];
  if (point[0] < -6755 || point[0] > -6490 || point[1] < 3400 || point[1] > 3600)
    return undefined;
  const record = surveyed.get(neicuoaoFootprintKey(building.rings[0]));
  return record?.pieces.map(piece => ({
    ...building,
    ...neicuoaoHouse(piece),
    rings: piece.ring ? [piece.ring] : building.rings,
  }));
}

function neicuoaoHouse({ roof }) {
  return { base:0, use:1, height:roof[1]+roof[2], neicuoaoRoof:roof, reviewedDistrict:true };
}

export const neicuoaoImageHouses = survey.imageBuildings.map(piece => ({
  ...neicuoaoHouse(piece), rings:[piece.ring],
}));

export const neicuoaoViews = [
  {id:'neicuo-forest-mouth',name:'康泰路 · 林缘巷口',aliases:['康泰路林缘巷口'],viewOnly:true,
    x:-6841,z:3352,focusHeight:17,fov:57,portraitFovBoost:20,view:{x:-6820,y:46,z:3380}},
  {id:'neicuo-court-lane',name:'内厝澳 · 院间生活巷',aliases:['内厝澳院间生活巷','内厝社区生活巷'],viewOnly:true,
    x:-6822,z:3332,focusHeight:20,fov:57,portraitFovBoost:20,view:{x:-6795,y:49,z:3302}},
  {id:'rock-west-steps',name:'日光岩西侧石阶 · 岩肩折返',aliases:['日光岩西侧岩肩','日光岩西侧石阶'],viewOnly:true,
    x:-6369.52,z:3938.02,focusHeight:52.62,fov:68,portraitFovBoost:16,view:{x:-6379.48,y:57.15,z:3925.79}},
  {id:'rock-west-return',name:'日光岩西侧岩肩 · 回望石阶',aliases:['岩肩回望','西侧石阶回看'],viewOnly:true,
    x:-6379.48,z:3925.79,focusHeight:52.55,fov:66,portraitFovBoost:16,view:{x:-6370.797,y:57.449,z:3936.452}},
  {id:'huangyan-homes',name:'晃岩路 · 坡脚屋排',aliases:['晃岩路民居','日光岩山脚民居'],viewOnly:true,
    x:-6421,z:3984,focusHeight:34,fov:54,portraitFovBoost:20,view:{x:-6454,y:65,z:4012}},
  {id:'huangyan-stairs',name:'日光岩西林门 · 上坡石阶',aliases:['西林大门','晃岩路石阶'],viewOnly:true,
    x:-6434,z:3894,focusHeight:38.5,fov:56,portraitFovBoost:22,view:{x:-6440,y:56,z:3884}},
  {id:'huangyan-terrace',name:'日光岩寺外 · 挡墙与林缘',aliases:['晃岩路挡墙','日光岩寺外坡地'],viewOnly:true,
    x:-6392,z:3948,focusHeight:44,fov:52,portraitFovBoost:22,view:{x:-6418,y:70,z:3975}},
  {id:'longtou-corner',name:'龙头路 · 转角店屋',aliases:['龙头路南段','龙头路店屋'],viewOnly:true,
    x:-5936,z:3681,focusHeight:14,fov:55,portraitFovBoost:20,view:{x:-5961,y:47,z:3702}},
  {id:'longtou-garden',name:'龙头路 · 晃岩路街角',aliases:['龙头路与晃岩路'],viewOnly:true,
    x:-5944,z:3777,focusHeight:10,fov:53,portraitFovBoost:20,view:{x:-5923,y:34,z:3799}},
  {id:'bishan-steps', name:'笔山路 · 坡巷与阶梯', aliases:['笔山路石阶','笔山路私巷口'],viewOnly:true,
    x:-6416.3,z:3463.8,focusHeight:41.71,fov:56,portraitFovBoost:28,view:{x:-6387.74,y:66.71,z:3468.84}},
  {id:'sanming-walls', name:'三明路 · 和记洋行遗址步巷',aliases:['和记洋行仓库遗址','三明路步巷'],viewOnly:true,
    x:-6147.05,z:3217.67,focusHeight:11.2,fov:61,view:{x:-6151.1,y:12.25,z:3208.1}},
  {id:'anhai-court-lane',name:'安海路 · 宅院折巷',aliases:['安海路小巷'],viewOnly:true,
    x:-6243.5,z:3586,focusHeight:18.9,fov:62,view:{x:-6244.6,y:22.3,z:3571.3}},
  {id:'ganghou-lane',name:'港后路 · 延平公园岔口',aliases:['港后路','港后路巷口'],viewOnly:true,
    x:-6163.6,z:4165.9,focusHeight:9.17,fov:56,portraitFovBoost:28,view:{x:-6157.7,y:16.17,z:4199.38}},

  {id:'kangtai-alley',name:'康泰路 · 折巷街口',viewOnly:true,x:-6858.56,z:3451.57,focusHeight:8.9,fov:66,view:{x:-6873.29,y:9.2,z:3433.16}},
  {id:'gongping-alley',name:'公平路 · 台地巷口',viewOnly:true,x:-6472.66,z:3701.26,focusHeight:39.2,fov:66,view:{x:-6497.07,y:40.2,z:3706.88}},
  {id:'kangtai-houses',name:'康泰路 · 折巷民居',viewOnly:true,x:-6846,z:3431,focusHeight:13,fov:52,view:{x:-6911,y:75,z:3510}},
  {id:'gongping-houses',name:'公平路 · 台地民居',viewOnly:true,x:-6489,z:3703,focusHeight:43,fov:52,view:{x:-6550,y:84,z:3782}},
  {id:'neicuoao-roofs',name:'内厝澳 · 屋顶低空',viewOnly:true, x:-6631,z:3508,focusHeight:22,fov:54,portraitFovBoost:29,
    view:{x:-6752,y:118,z:3570}, portraitView:{x:-6804,y:161,z:3582}},
  {id:'bishan-lane',name:'笔山路 · 坡巷街口',viewOnly:true, x:-6573,z:3558,focusHeight:26,fov:63,
    view:{x:-6615,y:25.6,z:3552}},
];
