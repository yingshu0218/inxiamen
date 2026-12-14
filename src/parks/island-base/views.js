import atlas from './atlas.json' with { type: 'json' };

const modeled = atlas.sites.map(({id, name, district, bounds, look: [x,z], camera}) => {
  const extent = Math.max(bounds[2],bounds[3]);
  const distance = Math.max(78,extent*.59);
  const view = camera
    ? {x:camera.view[0],z:camera.view[1],y:camera.view[2]}
    : {x:x-distance*.45,z:z+distance*.73,y:Math.max(68,extent*.7)};
  return {
    id: 'island-park-base-' + id,
    name, kind: district + ' · ' + (camera?.description ?? '公园基础地形'),
    x,z,groundRelative:true,focusHeight:2,fov:camera?.fov ?? 53,portraitFovBoost:18,
    view,
  };
});

export const islandParkBaseViews = [
  ...modeled,
  // OpenStreetMap node 2891287479 is a location reference without a park outline.
  {
    id:'island-park-location-gaolin',name:'高林公园',kind:'湖里区 · 园址定位',
    x:6042.55,z:-3216.16,groundRelative:true,focusHeight:2,fov:53,
    view:{x:5987,z:-3114,y:123},
  },
];
