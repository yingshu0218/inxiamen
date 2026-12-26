import { expoGardenViews } from './expo/views.js';
import { eastParkViews } from './east/views.js';
import {southParkViews} from './south/views.js';
import { islandParkViews } from './island/views.js';
import { yunhaiViews, bayAccessViews } from './yunhai/views.js';
import { linhaiViews } from './linhai/views.js';
import { islandParkBaseViews } from './island-base/views.js';
import { islandParkLocationViews } from './island-locations/views.js';
import { cityGardenCloseViews, cityGardenView } from './city-gardens/views.js';
import { nanhuDistrictViews } from './nanhu/views.js';

export const parkViews=[
  {id:'haiwan-pool-wing',name:'海湾公园 · 南园泳池',kind:'室外泳池与沿东侧展开的低层馆舍',
    x:-5297,z:624,groundRelative:true,focusHeight:4,fov:54,view:{x:-5356,z:707,y:85}},
  {id:'lujiang-garden',name:'鹭江社区公园',kind:'从社区一侧看街边绿地与楼间树阵',
    x:-5314,z:1423,groundRelative:true,focusHeight:5,fov:54,view:{x:-5382,z:1282,y:157}},
  {id:'east-sculpture',name:'厦门国际雕塑公园',kind:'特房波特曼西侧的带状林地与园路',
    x:5864,z:209,groundRelative:true,focusHeight:6,fov:54,view:{x:5691,z:312,y:210}},
  {id:'old-theatre-garden',name:'老剧场文化公园',kind:'开元路街坊中的小广场',
    x:-5393,z:2295,groundRelative:true,focusHeight:3,fov:54,view:{x:-5414,z:2348,y:96}},
  {id:'gaoqi-roof-garden',name:'高崎东侧上盖绿地',kind:'机场东北 · 俯瞰厂房上方花园与两块蓝色球场',
    x:2187,z:-7935,groundRelative:true,focusHeight:13,fov:54,view:{x:1905,z:-7733,y:390}},
  ...expoGardenViews,
  ...eastParkViews,
  ...islandParkViews,
  ...islandParkBaseViews.map(cityGardenView),
  ...islandParkLocationViews.map(cityGardenView).map(site =>
    /周边定位|项目范围参考|邻近位置参考|门牌定位/.test(site.kind)
      ? {...site,locationNote:site.locationNote??site.kind+'。可在附近查看，园界及入口待核。'} : site),
  ...cityGardenCloseViews,
  ...linhaiViews,
  ...southParkViews,
  ...yunhaiViews,
  ...bayAccessViews,
  ...nanhuDistrictViews,
  {id:'jinbang-park',name:'金榜公园',kind:'从厦禾路北门望金榜山西部登山线',
    x:-2006,z:1271,groundRelative:true,focusHeight:4,view:{x:-1916,z:1031,y:165},
    portraitView:{x:-1932,z:1003,y:200},fov:51,portraitFovBoost:15},
  {id:'jinbang-north',name:'金榜公园北门',kind:'厦禾路南侧 · 从树阵广场上金榜山',
    x:-1992,z:1126,groundRelative:true,focusHeight:1.7,view:{x:-1990,z:1109,y:3.5},fov:63},
  {id:'jinbang-grotto',name:'金榜山 · 陈黯隐居石室',kind:'西北侧石级、洞口与钓隐题字',
    x:-1997,z:1326,groundRelative:true,focusHeight:5.2,view:{x:-2011,z:1308,y:10},fov:54},
  {id:'haiwan-park',name:'海湾公园',kind:'西海岸、星光大道与北园草坡',x:-5428,z:436,
    view:{x:-5940,z:603,y:387},portraitView:{x:-5620,z:1045,y:476},focusHeight:6,fov:50,portraitFovBoost:25},
  {id:'haiwan-terraces',name:'海湾公园北园草坡',kind:'沿草阶望向园内林地与海岸',x:-5335,z:239,
    view:{x:-5244,z:273,y:45},portraitView:{x:-5210,z:280,y:65},focusHeight:9,fov:49,portraitFovBoost:25},
  {id:'xianyue-fude',name:'仙岳山土地公庙',kind:'东侧土地公庙与西南侧天竺岩寺分处两院',x:-1954,z:-2537,
    view:{x:-2130,z:-2725,y:268},portraitView:{x:-2270,z:-2850,y:327},focusHeight:101,fov:52,portraitFovBoost:22},
  {id:'xianyue-fude-court',name:'土地公庙双阁与庙埕',kind:'从福德广场看石阶、双阁与正殿',x:-1895,z:-2577,
    view:{x:-1951,z:-2579,y:109},portraitView:{x:-1975,z:-2580,y:112},focusHeight:103,fov:44,portraitFovBoost:25},
  {id:'zhongshan-park',name:'中山公园',kind:'老城南门、园湖与湖心岛',
    x:-4045,z:2045,focusHeight:9,view:{x:-4115,z:2535,y:395},portraitView:{x:-4130,z:2635,y:480},fov:49,portraitFovBoost:22},
  {id:'zhongshan-gate',name:'中山公园南门',kind:'低空看三连拱与绿瓦挑檐',
    x:-4123,z:2291,groundRelative:true,focusHeight:6.8,view:{x:-4124,z:2323,y:12},fov:43,portraitFovBoost:32},
  {id:'wuyuan-wetland',name:'五缘湾湿地公园',kind:'迷宫湿地、天鹅湖与内湾',
    x:4550,z:-4300,focusHeight:3,view:{x:4280,z:-3460,y:485},portraitView:{x:4400,z:-3020,y:565},fov:54,portraitFovBoost:23},
  {id:'wuyuan-maze',name:'五缘湾迷宫湿地',kind:'暂停参观维修 · 2026年11月列入招标计划',
    x:4396,z:-4017,focusHeight:4,view:{x:4340,z:-3918,y:61},fov:52,portraitFovBoost:26},
  {id:'garden-expo',name:'厦门园博苑（厦门园林博览苑）',aliases:['厦门园博苑','园林博览苑','集美园博苑','园博园'],kind:'主展岛、闽台岛、温泉岛、中华教育岛、D 岛及海洋岛',
    x:-5900,z:-11250,focusHeight:8,view:{x:-6670,z:-13100,y:578},portraitView:{x:-6750,z:-13850,y:582},fov:54,portraitFovBoost:25},
  {id:'xinglin-tower',name:'闽台岛杏林阁',kind:'近看七级八面的阁身与出檐',
    x:-5864,z:-11852,groundRelative:true,focusHeight:25,view:{x:-5958,z:-11949,y:67},fov:40,portraitFovBoost:20},
];
