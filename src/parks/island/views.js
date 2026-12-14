import { islandParks } from './layout.js';

const cameras = {
  hongshan:[-4382,3367,91,-4662,3454,213,52],
  huli:[-2465,-2980,24,-2312,-2690,230,53],
  lotus:[-149,-930,11,-26,-820,164,51],
  jiangtou:[67,-2041,5,225,-1847,250,51],
  zhonglun:[1748,-769,35,1355,-988,360,52],
  xueling:[1740,-3090,50,1840,-2850,235,51],
  haiti:[-2166,-8060,12,-2300,-8209,154,54],
  lighthouse:[6384,-5265,31,6745,-5161,325,52],
  friendly:[5724,482,14,5583,690,235,51],
  songbai:[-582,-1507,7,-336,-1390,240,50],
  haibin:[-5847,2308,7,-5956,2422,114,52],
};

export const islandParkViews = islandParks.map(({id,name,description})=>{
  const [x,z,focusHeight,viewX,viewZ,y,fov]=cameras[id];
  return {id:'island-park-'+id,name,kind:description,x,z,focusHeight,view:{x:viewX,z:viewZ,y},fov};
});
