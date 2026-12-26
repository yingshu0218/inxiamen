import sites from './island-profile-sources.json' with { type: 'json' };

const views = [
  ...sites,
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
