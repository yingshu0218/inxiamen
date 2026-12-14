// OSM ground outlines in the game frame. The long connected hotel / conference
// footprint is split at the sky lobby, not at the apparent roof in oblique imagery.
import {localFrame, rect, ellipse} from './landmark-forms.js';
import {inRing} from './scenery-mesh.js';

export const mallA=[[6188.7,392.9],[6142.1,473.1],[6207.4,509.1],[6251.7,430.4]];
export const mallNorth=[
  [[6249.4,264.8],[6227.6,317],[6257,329.3],[6278.8,277.1]],
  [[6294.9,283.9],[6317.2,292.9],[6298.4,339.3],[6276.1,330.3]],
];
export const headquarters=[[6217.2,342.1],[6199.1,366.8],[6209,393.9],[6223.8,404.6],[6243.6,411.1],[6265,382.4],[6268.3,353.6],[6253.5,338.8],[6240.3,337.2]];
export const hotel=[[6103,513.6],[6105.2,557],[6090,586.3],[6070.4,617.8],[6037.8,648.1],[6011.8,665.5],[5984,690],[6011.8,704.6],[6040,693.7],[6085.6,663.3],[6107.4,630.8],[6126.9,592.8],[6153,557],[6163.8,528.8]];
export const meetingHall=[[5984,690],[6011.8,665.5],[5955.3,636.2],[5924.9,625.4],[5829.3,833.7],[5861.9,857.5],[5898.8,870.5],[5931.4,881.4],[5944.4,840.2],[5951,778.3],[5981.4,737.1],[6011.8,704.6]];
export const musicFrame=localFrame([6011,749],-.47);
export const musicRing=ellipse(musicFrame,0,0,21.5,31,32);
export const hallD=[[5126.6,645.4],[5032.4,853.1],[5111,888.7],[5205.3,681]];
export const mallFrame=localFrame([6197.5,451.2],.496);
export const dFrame=localFrame([5118.8,767.1],.426);
export const northCourt=rect(localFrame([6272,305],.399),0,0,20,42);
const parcels=[mallA,...mallNorth,headquarters,hotel,meetingHall,musicRing,hallD,northCourt];
export function jfcReserved(x,z) {
  if(x<5028 || x>6320 || z<260 || z>892) return false;
  return parcels.some(poly=>inRing(x,z,poly));
}

export const jfcViews=[
  {id:'jfc-pinshang',name:'建发 JFC 品尚中心',kind:'从滨海侧看建发国际大厦塔冠、南侧 A 馆与北侧商业组团',
    x:6235,z:370,focusHeight:69,fov:57,view:{x:6558,z:503,y:179},portraitView:{x:6625,z:541,y:181},
    portraitFovBoost:19,chartName:'JFC',chartOffset:[10,14]},
  {id:'conference-hotel',name:'厦门国际会议中心酒店',kind:'由海侧看弧形客房翼、会议中心与音乐厅',
    x:6044,z:671,focusHeight:25,fov:58,view:{x:6370,z:805,y:128},portraitView:{x:6425,z:875,y:176},portraitFovBoost:26},
  {id:'jfc-coast-low',name:'JFC 至会展海岸',kind:'顺环岛东路向西南，右侧依次是商场、酒店和会展前广场',
    x:6362,z:315,lookAt:{x:6110,z:831},focusHeight:40,fov:65,view:{x:6362,z:315,y:79}},
  {id:'exhibition-roofs',name:'会展中心 · 展厅屋面',kind:'俯看西侧 D 馆、场内主轴与临海广场',
    x:5368,z:1022,focusHeight:17,fov:61,view:{x:4910,z:462,y:370},portraitView:{x:4790,z:280,y:510},portraitFovBoost:26},
];
