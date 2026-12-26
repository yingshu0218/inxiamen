import sites from './island-profile-sources.json' with { type: 'json' };

const views = [
  ...sites,
  {id:'jinshang-northwest', name:'金尚路北段西侧', district:'湖里区', view:[717,-5512,335]},
  {id:'jinshang-northeast', name:'金尚路北段东侧', district:'湖里区', view:[890,-5590,179]},
  {id:'dongdu-east', name:'东渡路东侧', district:'湖里区', view:[-3558,-3193,154]},
  {id:'lvling-north', name:'吕岭路北侧', district:'湖里区', view:[1458,-1557,263]},
  {id:'gaoqi-pond', name:'高崎池塘东侧', district:'湖里区', view:[-1890,-7815,208]},
  {id:'lianqian-south', name:'莲前西路南侧', district:'思明区', view:[48,606,364]},
  {id:'xianyue-south', name:'仙岳路南侧', district:'思明区', view:[-742,-1944,173]},
  {id:'yunding-west', name:'云顶中路西侧', district:'湖里区', view:[2452,-1968,260]},
  {id:'gaoqi-northwest', name:'高崎西北街坊', district:'湖里区', view:[-1562,-7834,207]},
  {id:'shapowei-north', name:'沙坡尾避风坞北侧', district:'思明区', view:[-4283,4090,270]},
  {id:'fangzhong-south', name:'枋钟路南侧', district:'湖里区', view:[340,-5398,163]},
  {id:'jiahe-west', name:'嘉禾路西侧', district:'湖里区', view:[-1248,-3456,269]},
  {id:'fanghu-north', name:'枋湖北二路南侧', district:'湖里区', view:[2002,-4627,222]},
  {id:'gaoqi-north', name:'高崎北侧街坊', district:'湖里区', view:[-824,-7575,178]},
  {id:'huandao-east', name:'环岛东路辅路东侧', district:'湖里区', view:[5881,-4185,220]},
  {id:'zengcuoan', name:'曾厝垵西侧', district:'思明区', view:[-515,5630,212]},
  {id:'xinglong-west', name:'湖里大道西段以南', district:'湖里区', view:[-3448,-3371,181]},
  {id:'weili', name:'围里社北段', district:'湖里区', view:[1731,-5830,213]},
  {id:'jinhu', name:'金湖路南侧', district:'湖里区', view:[2806,-3549,226]},
  {id:'andou', name:'安兜社中段', district:'湖里区', view:[593,-5095,224]},
  {id:'linhou', name:'林后社南侧', district:'湖里区', view:[586,-5258,192]},
];

export const islandResidentialProfileViews = views.map(({id, name, district, view:[x,z,y]}) => ({
  id:'island-home-'+id,
  name, kind:district+' · 普通住宅',
  x,z,groundRelative:true,focusHeight:10,fov:54,portraitFovBoost:19,
  view:{x:x-y*.40,z:z+y*.56,y},
}));
