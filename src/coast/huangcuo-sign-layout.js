// Front corners of the monument plot (OSM way 813742092).
const west = [4431.6,2719.8], east = [4524.3,2656.2];
const span = Math.hypot(east[0]-west[0],east[1]-west[1]);
const ux = (east[0]-west[0])/span, uz = (east[1]-west[1])/span;
export const signCenter = {x:(west[0]+east[0])/2,z:(west[1]+east[1])/2};
export const signFront = {x:-uz,z:ux};
export const signPoint = (along,depth) => [
  signCenter.x+along*ux+depth*signFront.x,
  signCenter.z+along*uz+depth*signFront.z,
];
export const signText = '一国两制统一中国';
export const signCells = Array.from(signText,(letter,i)=>({letter,along:(i-3.5)*13.8}));
export const signWidth = 11.4;
export const signHeight = 18.5;
// The maintained viewing strip is low planting, in front of the eight bays.
export function inSignForeground(x,z) {
  if(x<4428 || x>4550 || z<2655 || z>2746)return false;
  const dx=x-signCenter.x,dz=z-signCenter.z;
  const along=dx*ux+dz*uz,depth=dx*signFront.x+dz*signFront.z;
  return Math.abs(along)<56 && depth>=0 && depth<29;
}

export const signView = {
  id:'huangcuo-inscription', parent:'huandao', name:'黄厝 · 一国两制 统一中国标语',
  kind:'从海浪平台一侧看环岛路对面的八个红字与落地钢桁架',
  ...signCenter, view:{x:4522,z:2752,y:14.8}, focusHeight:25.5,
  portraitView:{x:4581,z:2837,y:39}, portraitFovBoost:35,
  fov:53, chartName:'黄厝标语', chartOffset:[18,12],
};
