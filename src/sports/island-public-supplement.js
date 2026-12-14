import { geoPoint } from '../scenery-mesh.js';

const projectRing = ring => ring.map(([lon, lat]) => geoPoint(lon, lat));

const weiliWest = projectRing([
  [118.1435636, 24.5295262], [118.1437218, 24.5295750],
  [118.1438345, 24.5292846], [118.1436789, 24.5292334],
]);
const weiliEast = projectRing([
  [118.1437218, 24.5295750], [118.1438747, 24.5296213],
  [118.1439954, 24.5293383], [118.1438345, 24.5292846],
]);

// Fit the rounded east end beside the surveyed Xianhou house.
const skateRink = projectRing([
  [118.1469861, 24.5301240], [118.1471014, 24.5301508],
  [118.1473991, 24.5302167], [118.1474340, 24.5302021],
  [118.1474452, 24.5301338], [118.1474508, 24.5300776],
  [118.1474475, 24.5300410], [118.1474367, 24.5300240],
  [118.1470478, 24.5299166], [118.1470209, 24.5299288],
  [118.1469914, 24.5299776], [118.1469673, 24.5300752],
]);
const skateBasketball = projectRing([
  [118.1467393, 24.5300654], [118.1469458, 24.5301191],
  [118.1470075, 24.5299532], [118.1468010, 24.5298995],
]);

const songbaiWest = projectRing([
  [118.1171653, 24.4939586], [118.1173423, 24.4939977],
  [118.1174147, 24.4937463], [118.1172296, 24.4936999],
]);
const songbaiEast = projectRing([
  [118.1173423, 24.4939977], [118.1175032, 24.4940294],
  [118.1175810, 24.4937829], [118.1174147, 24.4937463],
]);

const districtRelease = 'https://fj.sina.cn/hulitoutiao/2024-08-08/detail-inchwxxq6884219.d.html?vt=81';
const imagery = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/9/query';
const imageMetadata = (lon, lat) => imagery +
  `?geometry=${lon}%2C${lat}&geometryType=esriGeometryPoint&inSR=4326` +
  '&outFields=SRC_DATE%2CSRC_DESC%2CSRC_RES%2CSRC_ACC&returnGeometry=false&f=pjson';

// The two Huli IDs replace pending rows. Songbai is the current use of the former tennis site.
export const sportsSites = [
  {
    id: 'sport-weili-court',
    name: '围里篮球场',
    district: '湖里区',
    type: 'court',
    group: '围里社区',
    status: 'built',
    evidence: {
      source: districtRelease,
      publicationDate: '2024-08-08',
      imageDate: '2025-02-11',
      imagery: imageMetadata(118.143779, 24.52943),
      note: '区方公告写围里社区246号。两块蓝底黄端区、停车场和围栏的布局与原报道照片吻合。绘制两片场坪和近景常规模型，未核定日常开放时段。',
    },
    parts: [
      { kind: 'surface', ring: [weiliWest[0], weiliEast[1], weiliEast[2], weiliWest[3]], color: '#478bad' },
      { kind: 'basketball', corners: weiliWest, color: '#478bad', onSurface: true },
      { kind: 'basketball', corners: weiliEast, color: '#478bad', onSurface: true },
    ],
  },
  {
    id: 'sport-banshang',
    name: '坂尚轮滑场',
    district: '湖里区',
    type: 'court',
    status: 'built',
    evidence: {
      source: districtRelease,
      publicationDate: '2024-08-08',
      openingBy: '2022-09-22',
      builtReport: 'https://news.xmnn.cn/bwkb/202209/t20220922_20574.html',
      imageDate: '2025-01-19',
      imagery: imageMetadata(118.1472333, 24.5300724),
      note: '围里路阳光公寓二期附近。圆角轮滑场、邻接西侧红黄小篮球场和北侧条形住宅的组合与区方照片吻合。按可见蓝色铺地及县后邻楼校准东缘，转角保留原片的圆弧趋势。标线及围栏待细化。',
    },
    parts: [
      { kind: 'surface', ring: skateRink, color: '#298bc0' },
      { kind: 'court', corners: skateBasketball, color: '#bb7458' },
    ],
  },
  {
    id: 'sport-songbai-park-courts',
    name: '松柏公园西侧篮球与羽毛球场',
    district: '思明区',
    type: 'court',
    group: '松柏公园',
    status: 'built',
    evidence: {
      source: 'https://www.sohu.com/a/1087142219_121106994',
      publicationDate: '2026-10-13',
      conversion: 'https://www.sohu.com/a/119765788_362254',
      imageDate: '2025-08-06',
      imagery: imageMetadata(118.117374, 24.4938699),
      note: '松柏公园西侧原经营性网球场的现役篮球和羽毛球用途。篮球标线可辨，东侧羽毛球区受树影遮盖，按通用蓝色铺地估绘外缘。',
    },
    parts: [
      { kind: 'surface', ring: [songbaiWest[0], songbaiEast[1], songbaiEast[2], songbaiWest[3]], color: '#596f81' },
      { kind: 'basketball', corners: songbaiWest, color: '#647c91', onSurface: true },
      { kind: 'court', corners: songbaiEast, color: '#526a83', onSurface: true },
    ],
  },
];
