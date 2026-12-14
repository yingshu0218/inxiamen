const maField = [[-6101.5,3921.4],[-6045.6,3897.8],[-6037.2,3903.3],[-6007.3,4009.6],[-6079.5,4025.6]];
const erTrack = [[-6384.2,3418.2],[-6381.1,3424.9],[-6362,3415.7],[-6365.1,3421.9],
  [-6364.6,3431.5],[-6359.7,3439.1],[-6353.6,3444.9],[-6345.9,3447.8],[-6336.1,3447.9],
  [-6350.6,3456.1],[-6346.8,3462.8],[-6291.8,3430.2],[-6285.3,3422.1],[-6282.9,3413.2],
  [-6281.9,3404.5],[-6283.8,3396],[-6288.6,3389.9],[-6298.2,3384.1],[-6290.3,3380],[-6294.1,3373.8]];
const erNorth = [[-6432.9,3277.1],[-6455.1,3288.3],[-6437.6,3322.6],[-6415.5,3311.3]];
const renPitch = [[-6437.9,3747.4],[-6435,3767.8],[-6404.4,3763.5],[-6407.3,3743]];
const renApron = [[-6435,3767.8],[-6404.4,3763.5],[-6406,3773],[-6424,3777],[-6433,3779]];
const sandField = [[-6956.4,3042.5],[-6878,3052.8],[-6885.2,3112],[-6965.1,3101.1]];

const imagery = 'Esri World Imagery / Vantor LG04 5297376';
const imageDate = '2025-03-20';

export const sportsSites = [
  {
    id:'sport-gulangyu-mayuehan', name:'马约翰体育场', district:'思明', type:'stadium',
    group:'鼓浪屿', aliases:['人民体育场','鼓浪屿人民体育场','马约翰足球场','番仔球埔','洋人球埔'],
    status:'built',
    evidence:{
      source:'https://news.xmnn.cn/bwkb/202611/t20261102_459318.html', imagery, imageDate,
      activityDate:'2026-10-31',
      note:'航片定草坪和边界，2026-10-17 至 10-31 实际办赛及居民、游客场边观赛。中华路19号，北侧接晃岩路。西侧场边低台、分段围界和入场地面高差为估绘。常态开放窗口待核。',
    },
    parts:[
      {kind:'surface', ring:maField, color:'#52794b', level:19.02},
      {kind:'football', corners:[[-6091,3928],[-6041,3914],[-6017,4001],[-6067,4015]], surface:'grass', color:'#557c4d', level:19.05},
      {kind:'surface', ring:[[-6045.6,3897.8],[-6034,3894],[-6029.6,3908],[-6035,3911],[-6042,3907]], color:'#a7a792', followTerrain:true},
      {kind:'stand', corners:[[-6042.2,3899.25],[-6037.4,3901.65],[-6039.15,3905.16],[-6043.95,3902.76]],
        height:1.04, level:18.01, front:[-6036,3895]},
      {kind:'surface', ring:[[-6101.5,3921.4],[-6097,3920],[-6074.4,4024.6],[-6079.5,4025.6]], color:'#a09d8b', level:19.07},
      {kind:'stand', corners:[[-6099,3945],[-6095.5,3944.2],[-6088,3976],[-6091.5,3976.8]], height:1.55, level:19.07, front:[-6054,3961]},
      {kind:'fence', line:[[-6101.5,3921.4],[-6045.6,3897.8]], height:2.4},
      {kind:'fence', line:[[-6035.5,3911],[-6007.3,4009.6],[-6079.5,4025.6]], height:2.4},
    ],
    view:{x:-6054,z:3961,groundRelative:false,focusHeight:19.2,fov:51,view:{x:-6002,y:75,z:3856},portraitFovBoost:20},
  },
  {
    id:'sport-gulangyu-erzhong', name:'厦门二中鼓浪屿校区运动场', district:'思明', type:'pitch',
    group:'厦门二中鼓浪屿校区', aliases:['厦门二中鼓浪屿校区','福建省厦门第二中学鼓浪屿校区运动场','英华书院运动场'],
    status:'built',
    evidence:{
      source:'https://hxdb.fjdaily.com/pc/con/202604/25/content_530021.html', imagery, imageDate,
      note:'安海路校内，南段主场实见短跑道及小足球场，北段旧足球小场保留绿地形体。教学及校内赛事使用，社会开放待核。',
    },
    parts:[
      {kind:'surface', ring:erTrack, color:'#925c4e', level:24.83},
      {kind:'track', center:[-6323,3415.3], angle:-.459, straight:25, radius:16.1, width:3.2, level:24.87, infield:'#658650'},
      {kind:'football', corners:[[-6310.2,3391.4],[-6296,3419.5],[-6336.2,3439.7],[-6350.3,3411.5]], surface:'turf', inTrack:true},
      {kind:'surface', ring:[[-6351,3449],[-6300,3424],[-6297,3427],[-6348,3452]], color:'#b6ad98', level:24.89},
      {kind:'surface', ring:erNorth, color:'#4e654a', level:41.25},
      {kind:'surface', ring:[[-6425,3289],[-6413,3283],[-6401,3306],[-6414,3313]], color:'#a6675a', followTerrain:true},
    ],
    view:{x:-6330,z:3412,groundRelative:false,focusHeight:25,fov:52,view:{x:-6256,y:106,z:3481},portraitFovBoost:18},
  },
  {
    id:'sport-gulangyu-renmin-primary', name:'人民小学鼓浪屿校区操场', district:'思明', type:'pitch',
    group:'厦门市人民小学鼓浪屿校区', aliases:['厦门市人民小学鼓浪屿校区','鼓浪屿人民小学运动场','人民小学鼓浪屿校区足球场'],
    status:'built',
    evidence:{
      source:'https://www.mnw.cn/xiamen/news/3100187.html', imagery, imageDate,
      activityDate:'2026-06-01',
      note:'2026-06-01 校内班级足球活动。航片见绿场及南侧红色铺地，树下标线和墙高估绘。校内场地，社会开放待核。',
    },
    parts:[
      {kind:'surface', ring:renApron, color:'#a95e4e', level:27.07},
      {kind:'surface', ring:renPitch, color:'#5b7948', level:27.04},
      {kind:'football', corners:renPitch, surface:'turf', level:27.08},
    ],
    view:{x:-6422,z:3757,groundRelative:false,focusHeight:27.1,fov:47,view:{x:-6365,y:81,z:3803},portraitFovBoost:18},
  },
  {
    id:'sport-gulangyu-zhaoheshan', name:'兆和山公园沙滩足球场', district:'思明', type:'pitch',
    group:'兆和山公园', aliases:['鼓浪屿沙滩足球场','鼓浪屿沙滩球场','鼓浪屿国家沙滩足球训练基地','中国国家沙滩足球队训练场','兆和山足球场'],
    status:'built',
    evidence:{
      source:'https://news.xmnn.cn/bwkb/202611/t20261124_463324.html', imagery, imageDate, completionDate:'2005-04',
      note:'2005年4月建成，曾为沙足国家队训练场。2025-03-20 影像见公园内完整围合沙地。近期对外开放、活动、固定球门和看台待核。',
    },
    parts:[
      {kind:'surface', ring:sandField, color:'#caad79', level:8.33},
      {kind:'surface', ring:[[-6878,3052.8],[-6872,3056],[-6875,3069],[-6880,3067]], color:'#ad9f85', followTerrain:true},
    ],
    view:{x:-6920,z:3077,groundRelative:false,focusHeight:8.3,fov:51,view:{x:-6840,y:70,z:3118},portraitFovBoost:18},
  },
].map(site=>({...site,view:{...site.view,aliases:site.aliases}}));

export const gulangyuSportsGrades = [
  {ring:maField, height:18.8},
  {ring:erTrack, height:24.6},
  {ring:erNorth, height:41},
  {ring:[[-6437.9,3747.4],[-6433,3779],[-6406,3773],[-6404.4,3763.5],[-6407.3,3743]], height:26.8},
  {ring:sandField, height:8.1},
];
