import {signView} from './huangcuo-sign-layout.js';

// The flight approaches from open water with the mainland off its left wing.
export const coastalFlight = [
  [-2950,5270,141],[-2470,5610,110],[-1900,5680,96],[-1090,5710,87],
  [-660,5975,78],[-160,6125,80],[650,6370,85],[1190,5780,90],
  [2010,5180,90],[2580,4620,88],[3240,4100,88],[3950,3570,94],
  [4660,2990,102],[5280,2510,108],[6010,1820,110],[6410,1080,128],
  [7440,100,223],[7560,-780,223],[7470,-1690,241],[7700,-2350,263],
  [7390,-3300,237],[7350,-5050,245],[6640,-6110,245],[5630,-6780,255],
  [5190,-6960,260],
];
const vantage=(id,name,x,z,cx,cz,y,focusHeight=4)=>({
  id,parent:'huandao',name,x,z,focusHeight,fov:49,view:{x:cx,z:cz,y},
});
// Match the north-facing baseline shots for the two building surveys.
const buildingView=(id,name,x,z,chartName,description)=>({
  ...vantage(id,name,x,z,x,z+260,145,11),fov:55,portraitFovBoost:24,kind:description,
  chartName,chartOffset:[12,-13],
});
export const coastalViews=[
  vantage('huandao-overview','白城至曾厝垵 · 总览',-1930,5390,-1700,6810,718),
  vantage('island-tio-beach','海洋三所 · 演武桥内侧沙滩',-3540,4954,-3690,5160,69,2),
  {...vantage('island-pearl-beach','珍珠湾 · 双沙湾与书法广场',-1660,5495,-1740,5810,86,2),
    aliases:['珍珠湾沙滩','珍珠湾海滨浴场','书法广场沙滩']},
  vantage('baicheng-beach','白城沙滩与天桥',-2783,4983,-2710,5118,78),
  vantage('huli-revetment','胡里山驳岸',-2498,5270,-2660,5320,88),
  vantage('zengcuoan-fish','曾厝垵渔桥',-674,5722,-612,5838,64,9),
  {...vantage('zengcuoan-beach','曾厝垵西沙湾与排水边',-803,5715,-819,5765,24,1),
    aliases:['曾厝垵沙滩','曾厝垵浴场']},
  buildingView('zengcuoan-east-houses','曾厝垵东口 · 屋排与斜巷',-315,5620,'曾厝垵东口','从海侧正看东口后街与分开的屋面'),
  vantage('huandao-tianquan','天泉步道广场 · 环岛路出口',142,5889,112,5948,31,5),
  vantage('island-tianquan-shingle','天泉湾 · 砾石滩与盼归塔岬角',222,6000,343,6275,58,2),
  {...vantage('sunbay-beach','太阳湾沙滩 · 溪头下',1072,5720,1130,5795,42,1),
    aliases:['太阳湾东段','溪头下沙滩']},
  vantage('huandao-reef','椰风寨 · 岸侧礁线',3765,3553,3820,3615,31,2),
  buildingView('huangcuo-community-houses','黄厝社 · 岸后住宅楼排',2866,3532,'黄厝社','从南向北看坡顶住宅和分开的楼前巷道'),
  vantage('huangcuo-wave','黄厝海浪平台',4480,2767,4625,2972,112),
  signView,
  {...vantage('yefeng-beach','椰风寨岸滩',3915,3320,4080,3525,138),aliases:['椰风寨沙滩','黄厝沙滩']},
  {...vantage('huandao-exhibition','会展海岸',5846,1250,6410,1610,275),aliases:['会展中心沙滩','会展沙滩']},
  {...vantage('guanyin-coast','观音山海滨与在建沙滩桥',7160,-2100,7590,-1740,231,35),aliases:['观音山沙滩']},
  vantage('guanyin-north-beach','观音山北沙滩 · 补砂岸肩',7135,-2690,7242,-2640,52,1),
  vantage('huandao-pearl-crossing','珍珠湾 · 双幅过街与浴场入口',-1570,5435,-1465,5550,124,11),
  vantage('huandao-xitou-walk','溪头下 · 礁岸步道接黄厝',1680,5371,1820,5480,84,5),
  vantage('huandao-exhibition-underpass','环岛东路 · 会展南下穿与岸侧慢行',5778,1290,6136,1495,177,6),
  vantage('huandao-guanyin-north-access','观音山北 · 海滨步道至沙滩',7070,-2838,7195,-2955,94,5),
  vantage('huandao-wutong','五通 · 横三路口与木浦天桥',6133,-5453,6615,-5457,339,8),
  vantage('island-wutong-beach','长尾礁至五通 · 沙岸与港口',6960,-4840,7240,-4800,84,2),
  {...vantage('island-wuyuan-sand','五缘湾北岸沙滩与天圆桥',4222,-5730,4485,-5730,74,1),
    aliases:['五缘湾沙滩','红十字广场沙滩']},
  vantage('wuyuan-north-beach-low','五缘湾北岸沙滩 · 临水低空',4210,-5797,4265,-5824,24,1),
  {...vantage('island-wuyuan-wetland-sand','五缘湾 · 湿地入口沙角',5030,-5230,5055,-5390,58,2),
    aliases:['五缘湾湿地公园沙滩','五缘湾湿地沙角']},
  {...vantage('wuyuan-wetland-mudflat','五缘湾湿地公园 · 内湾浅滩',4900,-4980,4825,-4954,31,1),
    aliases:['五缘湾湿地泥滩','五缘湾湿地内湾浅滩']},
  vantage('huandao-wuyuan','五缘湾 · 东路终点',5194,-6652,5480,-6980,189),
];
