import { localFrame } from '../landmark-forms.js';
import plan from '../hubin-plan.json' with {type:'json'};
import islandSurvey from './island-survey.json' with {type:'json'};

export const outdoorFootball = [
  [-2464,-889.4],[-2391.5,-911],[-2360,-804.6],[-2432.5,-783],
];
export const indoorTennis = [
  [-2363,-1027],[-2322,-1040],[-2309,-998],[-2352,-986],
];
export const tennisFrame = localFrame([-2326,-1077],-.288);
export const tennisCourts = [-31,-10.3,10.3,31].map((u,i)=>[
  tennisFrame(u-9.75,i===0?-14.6:-19),tennisFrame(u+9.75,i===0?-14.6:-19),
  tennisFrame(u+9.75,19),tennisFrame(u-9.75,19),
]);
export const southCourts=plan.courts.map((ring,i)=>i===10
  ? [[-2238.3,-831.6],ring[1],ring[2],[-2227.2,-795.1]] : ring);

export const stadiumEntrances = [
  // South 1 from Hubin North Road, west from Hubin East Road and east from Yuxiu Road.
  {id:'south',name:'南一门',ring:[[-2276,-787],[-2265,-790],[-2300,-908],[-2310,-905]],
    ends:[[-2276,-787],[-2265,-790]]},
  {id:'west',name:'西门',ring:[[-2492,-909],[-2496,-900],[-2331,-938],[-2328,-948]],
    ends:[[-2497,-903],[-2493,-911]]},
  {id:'east',name:'东门',ring:[[-1899,-1005],[-1902,-1015],[-1925,-1008],[-1922,-998]],
    ends:[[-1902,-1015],[-1899,-1005]]},
];

export const sportsViews = [
  {id:'sports',name:'厦门市体育中心',chartName:'市体育中心',kind:'俯瞰体育场、综合健身馆与西侧室外场',
    x:-2190,z:-991,focusHeight:13,fov:49,portraitFovBoost:37,
    view:{x:-2200,z:-612,y:275},portraitView:{x:-2198,z:-505,y:500}},
  {id:'sport-city-center-bowl',name:'厦门市体育中心体育场',kind:'正看红色跑道、两侧白棚、南看台计分屏',
    x:-2164,z:-995,focusHeight:14,fov:48,portraitFovBoost:25,
    view:{x:-2260,z:-1266,y:144},portraitView:{x:-2250,z:-1300,y:198}},
  {id:'sport-city-center-south',name:'市体育中心南一门',kind:'从湖滨北路看入场步道、环廊与外梯',
    x:-2239,z:-865,focusHeight:11,fov:55,portraitFovBoost:18,
    view:{x:-2278,z:-746,y:29},portraitView:{x:-2273,z:-720,y:47}},
  {id:'sport-city-center-gym',name:'厦门市体育中心综合健身馆',kind:'看育秀路一侧的长馆、分段屋顶与相邻环廊',
    aliases:islandSurvey.find(site=>site.id==='sport-sports-center-gym').aliases,
    x:-1984,z:-1030,focusHeight:14,fov:50,portraitFovBoost:23,
    view:{x:-2142,z:-833,y:121},portraitView:{x:-2175,z:-761,y:156}},
  {id:'sport-city-center-tennis',name:'厦门市体育中心网球馆',kind:'辨认体育场西侧的室内网球馆和蓝色室外场',
    x:-2345,z:-1048,focusHeight:10,fov:50,portraitFovBoost:21,
    view:{x:-2471,z:-1090,y:118},portraitView:{x:-2520,z:-1130,y:160}},
  {id:'sport-city-center-outdoor',name:'厦门市体育中心户外足球场',kind:'看西侧人造草场和相邻的露天草地',
    x:-2370,z:-854,focusHeight:6,fov:48,portraitFovBoost:32,
    view:{x:-2490,z:-683,y:130},portraitView:{x:-2480,z:-595,y:218}},
];
