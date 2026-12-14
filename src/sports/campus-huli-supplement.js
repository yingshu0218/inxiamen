import { localFrame, rect } from '../landmark-forms.js';
import { oval } from './geometry.js';

const color = { red: '#a86451', blue: '#587395', green: '#5d806e' };
const grass = '#748553';
const metadata = 'https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2026_r11/MapServer/5/query';
const xipingBuilder = 'https://4cd.cscec.com/ddjs/jcby/202209/3577748.html';

function imageEvidence([x, z], imageDate, note) {
  const lon = (118.125 + x / 101220).toFixed(7);
  const lat = (24.48 - z / 111100).toFixed(7);
  return {
    source: `${metadata}?f=pjson&geometry=${lon}%2C${lat}&geometryType=esriGeometryPoint&inSR=4326&outFields=*&returnGeometry=false`,
    imageDate,
    note,
  };
}

function groundSite(campus, slug, school, center, imageDate, part, infield, note, extra = {}) {
  const label = part.kind === 'pitch' ? '足球场' : '运动场';
  const { aliases = [], evidence = [], ...properties } = extra;
  const parts = [];
  if (part.kind === 'pitch') {
    parts.push({
      kind: 'football', surface: 'turf',
      corners: rect(localFrame(center, part.angle), 0, 0, part.length, part.width),
    });
  } else {
    parts.push(part);
    const frame = localFrame(center, part.angle);
    for (const {kind = 'football', length, width, offset = 0, color: surfaceColor} of infield) {
      parts.push({
        kind, corners: rect(frame, offset, 0, length, width), inTrack: true,
        ...(surfaceColor ? {color: surfaceColor} : {surface: 'turf'}),
      });
    }
  }
  return {
    id: `sport-campus-huli-${slug}`, campusId: `xm019-campus-${campus}`, name: `${school}·${label}`,
    group: school, district: '湖里区', aliases: [school, ...aliases], status: 'built',
    type: part.kind === 'pitch' ? 'pitch' : 'stadium',
    evidence: [imageEvidence(center, imageDate, note), ...evidence], parts, ...properties,
  };
}

function runningField(campus, slug, school, center, [angle, straight, radius, width, tint], date, note,
  { infield = grass, football, courts = [], level, supported = false, lanes, ...extra } = {}) {
  const uses = football ? [{length: football[0], width: football[1], offset: football[2]}, ...courts] : courts;
  return groundSite(campus, slug, school, center, date, {
    kind: 'track', center, angle, straight, radius, width, lanes, color: color[tint], infield,
    ...(level === undefined ? {} : {supported, level}),
  }, uses, note, extra);
}

function xipingField(slug, label, center, dimensions, level, layout) {
  const school = '厦门市华师希平双语学校';
  const field = runningField(120, slug, school, center, dimensions, '2025-08-06',
    '正射定位跑道和内场；钢结构承托由施工方确认。绝对标高、板厚、柱网和铺装细节按模型地形与可见关系估绘。', {
      level, supported: true, ...layout,
      aliases: ['华师希平', '厦门市华师希平双语高级中学', '吕岭路868号', '吕岭路876号', label],
      evidence: [{source: xipingBuilder, publicationDate: '2022-09', note: '施工方记载东、西地块均建钢结构操场，西区操场钢梁跨 32.6 米。'}],
    });
  const [angle, straight, radius, width] = dimensions;
  const frame = localFrame(center, angle);
  const sides = [-radius + 7, radius - 7];
  field.parts.unshift({
    kind: 'deck', level: level - 0.035, thickness: 0.78,
    corners: oval(straight, radius + width + 0.7, 24).map(([x, z]) => frame(x, z)),
    piers: [-straight, 0, straight].flatMap(x => sides.map(z => frame(x, z))),
  });
  field.name = `厦门市华师希平双语学校·${label}`;
  return field;
}

const xiamenFirstHuli = runningField(173, 'xiamen-first-huli', '福建省厦门第一中学湖里分校', [4417, -2524],
  [1.54, 42.195, 36.5, 9.76, 'red'], '2025-08-06', '施工期正射配准东侧主场地块与体育馆边界。完工实景和2026-11-30卫星原片确认东部主场。外缘、分道及地坪估绘。', {
    football: [103, 63], lanes: 8, view: {x: 4417, z: -2524}, aliases: ['厦门一中湖里分校', '钟山学校', '金洪路166号'],
    evidence: [
      {source: 'https://fj.sina.com.cn/news/2023-10-24/detail-imzsemwr3545978.shtml', publicationDate: '2023-10-24', note: '自然资源规划公示的东侧400米主场和西侧教学区。'},
      {source: 'https://dzb.sunnews.cn/html/2026-08/14/content_841158.htm?div=-1', publicationDate: '2026-08-14', openingDate: '2026-08-12', note: '校区正式启用。'},
      {source: 'https://news.ifeng.com/c/8wJDIYlGkJl', note: '联发集团交付后实景图支持主场红环、草地和南侧体育馆；该组照片拍摄日未注明。'},
      {source: 'https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_50RPN_20261130_0_L2A', imageDate: '2026-11-30', note: '10米原片确认红环、草面和蓝色馆顶；不用于识别屋顶标线。'},
    ],
  });
xiamenFirstHuli.parts.push({
  kind: 'hall', height: 8.5, wall: '#c5c6c2', roof: '#6485ad',
  ring: [[4408, -2426], [4442, -2426], [4460, -2415], [4456, -2367],
    [4442, -2341], [4411, -2341], [4400, -2354], [4400, -2418]],
});

export const sportsSites = [
  runningField(109, 'wuyuan-second-middle-dormitory', '福建省厦门第二中学五缘校区', [3314, -6627],
    [1.32, 34, 28, 5.2, 'red'], '2025-01-19', '五缘西四里1号东南角宿舍区八人制足球场及跑道。西侧主场内足球场已有同址模型。', {
      football: [83, 45], aliases: ['厦门二中五缘校区', '厦门二中宿舍区足球场', '五缘西四里1号'],
      evidence: [
        {source: 'https://www.sohu.com/a/273783031_515187', note: '报道区分五缘教学区十一人主场和宿舍区八人制足球场。'},
        {source: 'https://dzb.sunnews.cn/m/html/2026-07/23/content_840666.htm?div=-1', publicationDate: '2026-07-23', note: '五缘校区仍在现有四校区方案中，安仁为集美新增校区。'},
      ],
    }),
  runningField(113, 'shuangshi-huli', '厦门双十中学湖里分校', [3550, -5378],
    [2.05, 35, 29, 6, 'red'], '2025-01-19', '校园内东西楼组间独立环跑道；地面下方结构、道数和标高待实测。', {
      football: [82, 50], aliases: ['钟宅民族学校', '凤展路66号'],
      evidence: [{source: 'https://fj.sina.cn/hulitoutiao/2025-11-20/detail-infxzkvh1030887.d.html', eventDate: '2025-11-19', publicationDate: '2025-11-20', note: '区校园开放活动现场可见运动场。'}],
    }),
  runningField(114, 'foreign-language-huli', '厦门外国语学校湖里分校', [-2778, -5648],
    [1.59, 27, 21, 4.8, 'blue'], '2025-03-20', '长岸路1862号校内蓝色跑道，绿红色内场为多用途硬地；道路南侧另一块蓝环有独立地块。', {
      infield: '#576d64', aliases: ['厦外湖里分校', '长岸路1862号'],
      courts: [-22, 21].map(offset => ({kind: 'court', length: 38, width: 31, offset, color: '#587966'})),
      evidence: [{source: 'https://news.sina.com.cn/o/2010-06-23/171717697796s.shtml', publicationDate: '2010-06-23', note: '建成报道确认长岸路校址和围墙内操场。'}],
    }),
  runningField(116, 'dongdu-primary', '厦门市东渡小学', [-4473, -1226],
    [2.0735, 28, 15.5, 5, 'red'], '2025-03-20', '东兴路8号校界内的东侧地面操场；标线细节估绘。', {football: [58, 25]}),
  xipingField('xiping-west', '西区架空运动场', [1823, -1134],
    [1.716, 44, 37, 7, 'red'], 33.2, {football: [108, 65]}),
  xipingField('xiping-east', '东区架空运动场', [2133, -1019],
    [-0.56, 34, 21, 5.2, 'red'], 28.7, {
      football: [33, 28, -29],
      courts: [{kind: 'court', length: 44, width: 27, offset: 14, color: '#7194a7'}],
    }),
  runningField(123, 'nanshan-experimental', '厦门市南山实验学校', [-2979, -2709],
    [-0.13, 29, 24.3, 5.1, 'blue'], '2025-03-20', '南山路南侧9-1号独立学校，蓝色跑道与足球内场；地坪标高按山脚运动台地估绘；北侧湖里中学有独立既有模型。', {
      level: 30.75, football: [64, 42], aliases: ['南山路9-1号'],
      evidence: [{source: 'https://xiamen.manmankan.com/jiaoyu/3044/', note: '项目报道明确校园在湖里中学南侧及独立运动场。'}],
    }),
  runningField(125, 'jiahe', '厦门市嘉禾学校', [1644, -5420],
    [1.228, 25, 14, 4.2, 'green'], '2025-02-11', '坂上社36号校园细长跑道；相邻巷道及教学体量保留。', {football: [58, 23]}),
  groundSite(127, 'andou-primary', '厦门市安兜小学', [761, -4770], '2025-02-11',
    {kind: 'pitch', angle: 1.53, length: 44, width: 28}, [],
    '安兜站北侧安兜社1236号；政务实景与正射支持校园内足球铺装，转弯和完整跑道线待核。', {
      evidence: [{source: 'https://www.thepaper.cn/newsDetail_forward_22187682', note: '湖里政务校园图可分辨红色跑道、足球面、树带和教学楼。'}],
    }),
  runningField(130, 'kangle-primary', '厦门市康乐小学', [-1696, -3017],
    [1.754, 27.5, 15, 4.6, 'red'], '2025-03-20', '南山路247号独立校内红色跑道；与凯兴路15号康乐第二小学分开。', {football: [52, 25]}),
  runningField(132, 'wutong', '厦门市梧桐实验学校', [2191, -3985],
    [1.374, 27.1, 23, 6, 'red'], '2025-02-11', '枋湖路386号校界南端红色环，原片内场多为浅褐色，南端有绿红色活动地；2026 足球场改造后铺装待核。', {
      infield: '#9e9276', aliases: ['厦门市五缘实验学校梧桐分校', '枋湖路386号'],
      courts: [{kind: 'court', length: 23, width: 28, offset: 32, color: '#789075'}],
      evidence: [{source: 'https://m.thepaper.cn/newsDetail_forward_26150820', openingDate: '2021-09', note: '湖里政务资料确认250米跑道及开办时间。'}, {source: 'https://www.yfbzb.com/purchaser/150213.html', publicationDate: '2026-07-22', note: '足球场地及运动周边辅助区改造目录，未取得验收或正射。'}],
    }),
  runningField(134, 'jiangtou-third', '厦门市江头第三小学', [-165, -2055],
    [1.405, 26.5, 13.8, 4.8, 'red'], '2025-08-06', '江华里5号校内红色运动环和绿内场；铺装边线估绘。', {football: [53, 23]}),
  runningField(138, 'innovation', '厦门市湖里创新实验学校', [2468, -6369],
    [1.25, 34, 24, 7.5, 'blue'], '2025-01-19', '护安路866号西侧蓝色跑道与原片可见黄绿内场；原片未辨足球白线。', {
      infield: '#9a9167', aliases: ['墩上学校', '护安路866号'],
      evidence: [{source: 'https://news.xmnn.cn/xmxw/202303/t20230303_66500.html', publicationDate: '2023-03-03', note: '墩上学校工程三边道路与现校园一致。'}],
    }),
  runningField(142, 'huayue', '厦门市湖里区华悦学校', [-2947, -4288],
    [1.475, 21.3, 17, 4.2, 'red'], '2025-03-20', '昌宾路67号院内独立环和绿内场；街坊空地未计入。', {football: [49, 26]}),
  runningField(156, 'heshan-middle', '厦门市禾山中学', [1217, -2311],
    [0.048, 37, 22, 6.3, 'red'], '2025-08-06', '仙岳路1868号校园内跑道及中部球场，毗邻公共道路保持原样。', {football: [72, 39], evidence: [{source: 'https://m.thepaper.cn/newsDetail_forward_7365756', note: '街道记载扩建工程增设操场，以及扩建地块原宿舍、住宅拆除。'}]}),
  runningField(164, 'jinlinwan', '厦门市金林湾实验学校', [4615, -3746],
    [1.749, 34, 26.5, 6, 'blue'], '2025-08-06', '高林西里20号校园内蓝色跑道和足球主场。', {football: [77, 47]}),
  groundSite(166, 'gaoqi-primary', '厦门市高崎小学', [-1825, -7624], '2025-03-20',
    {kind: 'pitch', angle: -0.32, length: 46, width: 26}, [], '高崎村2232号校园南侧可辨足球面；北侧小活动区继续单独核查。'),
  runningField(167, 'gaodian-primary', '厦门市高殿中心小学', [-1997, -5900],
    [-0.20, 27, 15, 5, 'blue'], '2025-03-20', '以殿前六路6189号实际校址确定蓝环和内场，另一个底图候选没有沿用。', {football: [56, 25]}),
  runningField(168, 'longqiuting', '厦门市龙湫亭实验学校', [4236, -1713],
    [1.56, 24, 19, 5.2, 'red'], '2025-08-06', '校址运动区的暗红跑道与绿内场；北侧小型屋面活动区保持独立。', {
      football: [57, 29],
      evidence: [{source: 'https://news.xmnn.cn/bwkb/202505/t20250517_342682.html', publicationDate: '2025-05-17', note: '校方现场介绍校园各层活动空间。'}],
    }),
  runningField(118, 'wushipu-primary', '厦门市乌石浦小学', [-209, -3068],
    [1.32, 23, 16, 5, 'red'], '2025-08-06', '乌石浦二里107–109号地块西侧闭环及绿内场。原片东缘有树影，场线按可见边界估绘。', {
      football: [51, 25, 10], aliases: ['乌石浦二里107-109号'],
      evidence: [{source: 'https://www.amap.com/place/B025003F9Z', note: '学校与南门锚定在同一校园。'}],
    }),
  runningField(141, 'xincheng-huoju', '厦门市湖里区信成火炬学校', [121, -4890],
    [2.20, 31.5, 23, 4.5, 'red'], '2025-02-11', '禾山路信成校区西侧红环及校内草地；东列小场和新校址仍为相互独立的位置。', {
      football: [57, 34], aliases: ['厦门市火炬学校信成校区', '信成火炬学校', '禾山路1601号'],
      evidence: [{source: 'https://hxdb.fjdaily.com/pc/con/202610/13/content_569594.html', publicationDate: '2026-10-13', eventDate: '2026-10-11', note: '校方在禾山路信成校区活动，高林新校址仍为未来迁建，高中校址单独。'}],
    }),
  runningField(144, 'qitai', '厦门市湖里区启泰学校', [-1839, -3662],
    [1.57, 9.8, 8.4, 2.4, 'red'], '2025-03-20', '华光路12-2号现址西南侧紧凑闭合跑道。无独立足球主场，内场保留小型活动铺装。', {
      infield: '#576e5e', aliases: ['启泰学校', '华光路12-2号'],
      evidence: [{source: 'https://xiamen.manmankan.com/zixun/5951/', publicationDate: '2022-12-20', openingDate: '2020年秋季迁入', note: '校方招生资料转载，现址为整校搬迁后门牌。'}],
    }),
  groundSite(148, 'liren-guoguang', '厦门市湖里区立人国光学校', [2908, -604], '2025-08-06',
    {kind: 'pitch', angle: 0.02, length: 58, width: 29}, [],
    '学校北门和食堂定位蔡岭路1045–1048号校址；主足球面居校区西侧蓝色铺地，北面隔街活动场另属地块。', {
      aliases: ['国光学校', '国光民办学校', '立人国光学校'],
      evidence: [{source: 'https://www.amap.com/place/B0LAMCAR6P', note: '现学校北门定位。'}],
    }),
  groundSite(158, 'xianglu-primary', '厦门市翔鹭小学', [-2804, -5460], '2025-03-20',
    {kind: 'pitch', angle: 2.12, length: 55, width: 39}, [],
    '长浩路268号校园西北场区的独立足球草面和蓝色铺场；南端篮球场另处，蓝色跑道闭环待核。', {
      aliases: ['翔鹭小学体育场', '长浩路268号'],
      evidence: [{source: 'https://dzb.sunnews.cn/page/2026-01/06/A05/hxcb20260106A05.pdf', publicationDate: '2026-01-06', eventDate: '2026-01-05', note: '现校区操场活动。'}],
    }),
  runningField(163, 'jinshan-primary', '厦门市金山小学', [2959, -2753],
    [1.59, 27, 13, 4.1, 'red'], '2025-08-06', '金山西里80号东侧细长红环，北端蓝绿球场与南端绿色足球面。另期原片可补树影下的跑道轮廓。', {
      football: [39, 21, 17],
      courts: [{kind: 'court', length: 25, width: 18, offset: -24, color: '#527b88'}],
      evidence: [{source: 'https://jyt.fujian.gov.cn/xxgk/gggs/202511/P020251127422885245749.pdf', note: '省教育厅2025年度校园足球特色学校名单确认当期办学。'}],
    }),
  groundSite(170, 'axis', '厦门长菁外籍人员子女学校', [1985, -4981], '2025-02-11',
    {kind: 'pitch', angle: 1.30, length: 45, width: 32}, [],
    '枋湖北二路877号西侧学校足球面，南面原片红色运动铺地。区分校外北侧另一足球块及五缘第二实验学校。', {
      aliases: ['厦门长菁国际学校', 'AXIS', '枋湖北二路877号'],
      evidence: [{source: 'https://www.axisschool.org.cn/zh/campus-2/', note: '学校场地实景确认草坪足球面及红色跑道，原图拍摄日待核。'}],
    }),
  xiamenFirstHuli,
];
