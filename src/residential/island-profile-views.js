import sites from './island-profile-sources.json' with { type: 'json' };

export const islandResidentialProfileViews = sites.map(({id, name, district, view:[x,z,y]}) => ({
  id:'island-home-'+id,
  name, kind:district+' · 普通住宅',
  x,z,groundRelative:true,focusHeight:10,fov:54,portraitFovBoost:19,
  view:{x:x-y*.40,z:z+y*.56,y},
}));
