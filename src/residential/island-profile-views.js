import sites from './island-profile-sources.json' with { type: 'json' };

const views = [
  ...sites,
  {id:'andou', name:'安兜社中段', district:'湖里区', view:[593,-5095,224]},
  {id:'linhou', name:'林后社南侧', district:'湖里区', view:[586,-5258,192]},
];

export const islandResidentialProfileViews = views.map(({id, name, district, view:[x,z,y]}) => ({
  id:'island-home-'+id,
  name, kind:district+' · 普通住宅',
  x,z,groundRelative:true,focusHeight:10,fov:54,portraitFovBoost:19,
  view:{x:x-y*.40,z:z+y*.56,y},
}));
