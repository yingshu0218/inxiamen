function viewpoint(id, name, aliases, point, eye, focusHeight = 5) {
  const [x, z] = point;
  const [vx, y, vz] = eye;
  return {
    id, name, aliases, x, z, focusHeight, fov: 57, portraitFovBoost: 25,
    view: { x: vx, y, z: vz },
    entryLight: 'afternoon',
  };
}

export const neighborhoodRoadViews = [
  viewpoint('district-road-guanren', '滨北建业路站 · 官任路与建兴路',
    ['官任社区路口', '建兴路', '筼筜路'], [-4484, 91], [-4751, 142, 197]),
  viewpoint('district-road-yuxiu', '育秀东路—体育路 · 松柏支路',
    ['育秀中路', '育秀路', '松柏路', '莲岳路', '体育中心道路'], [-1532, -1304], [-1788, 151, -1067], 10),
  viewpoint('district-road-wuyuan', '五缘湾营运中心 · 泗水道与办公区联络路',
    ['海富中心道路', '湖里大厦道路', '五缘湾道', '缘通路', '木浦路', '缘东一路', '缘东路'], [5784, -5603],
    [6076, 214, -5398], 22),
  viewpoint('district-road-wuyuan-arena-entry', '五缘湾运动馆 · 缘通路西侧场馆入口',
    ['五缘湾运动馆门前', '缘通路场馆停车入口'], [5855.37, -5576.74], [5822, 29, -5590], 7.54),
  viewpoint('district-road-gaolin', '五缘湾道 · 高林居住区北侧路口',
    ['高林住区', '高林居住区北侧支路', '五缘湾道金山路'], [4859, -3957], [4970, 116, -3738], 7),
  viewpoint('street-frontage-lanwan', '蓝湾国际 · 育秀路住宅侧临街铺装',
    ['蓝湾育秀路', '育秀路人行道'], [-1903, -1156], [-1967, 10.08, -1164], 5),
  viewpoint('street-frontage-tiyu', '蓝湾国际 · 体育路南侧绿带',
    ['体育路南侧人行道', '蓝湾北侧绿带'], [-1815, -1271], [-1888, 41, -1293], 8),
  viewpoint('street-frontage-yuxiu-south', '育秀里 · 湖滨北路南门接驳',
    ['育秀里南门', '育秀东路以东', '育秀里临街通道'], [-1428.862, -1073.459], [-1403, 29, -998], 7),
  viewpoint('street-frontage-jinzhong', '高林居住区北区 · 金钟路出入口',
    ['高林南门', '金钟路人行道'], [5907, -3080], [5910, 23.088, -2994], 17),
  viewpoint('street-frontage-gaoqi', '高崎社 · 东侧村巷贴屋路面',
    ['高崎社村巷', '高崎社共享巷'], [-2017, -7890], [-1907, 25, -7914], 12),
  viewpoint('street-frontage-hubin-west', '湖滨西路 · 西幅外侧人行带',
    ['湖滨西路人行道', '筼筜湖外侧人行道'], [-5225, 595], [-5239, 22, 624], 7),
];
