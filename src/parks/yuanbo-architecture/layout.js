import { localFrame, rect } from '../../landmark-forms.js';
import { inRing } from '../../scenery-mesh.js';
import { expoExhibitionPlantingGap } from './exhibition-layout.js';

const hallCentre = [-5567, -10571];
const hallFrame = localFrame(hallCentre, -54 * Math.PI / 180);

// Paired outer and inner roof edges of the two seed shells. These are survey
// coordinates in the hall's metre frame, with eave heights above its base.
export const hallShells = [
  [
    [[-53.3,-1.2,5.6],[-51.6,1.3,6.1]],
    [[-49.3,-16.9,7.2],[-38.8,3.8,9.1]],
    [[-37.9,-25.1,8.7],[-26.5,2.1,13.2]],
    [[-19.7,-31,10.3],[-13.1,-.8,16.3]],
    [[-5.1,-33.1,11.3],[1,-4.3,19.1]],
    [[13.2,-31.4,11.7],[14.9,-7.4,20.2]],
    [[27,-26.3,11.5],[24.4,-3.3,19.2]],
    [[38.9,-17.2,10.1],[31.9,3.6,17]],
    [[45.9,-8.5,8],[41.3,-3.8,11.7]],
  ],
  [
    [[-33,25.4,4.7],[-30.9,23.8,5.1]],
    [[-20.4,32,8.2],[-23.2,19.9,8.1]],
    [[-2.8,33.6,10.7],[-16.9,18,11.3]],
    [[11.5,32.6,12.2],[-4.1,15.4,14.4]],
    [[27.3,28.2,14.2],[6.3,13.9,17.4]],
    [[40.5,22.3,15.1],[18.8,10.9,19.7]],
    [[46.8,17.1,14.5],[29.1,6.1,20.5]],
    [[49.6,9,12.9],[33.9,2.2,17.8]],
    [[49.6,-.7,9.8],[39.5,1.2,12.4]],
  ],
];

export const hallSkylight = [
  [[-31,5.8,5.9],[-30,23.9,5.1]],
  [[-21,1,7.6],[-18,18.3,7.5]],
  [[-8,-2.5,9.7],[-4.1,15.4,9.6]],
  [[5,-5.7,11.5],[7,13.7,11.3]],
  [[15,-7.2,14.5],[19,10.7,13.2]],
  [[23.9,-2.9,15.4],[29,6.1,14.4]],
  [[31.9,3.6,13.6],[33.9,2.2,11.8]],
];

const jiayinCentre = [-5667, -11220];
const jiayinFrame = localFrame(jiayinCentre, -17 * Math.PI / 180);
const jiayin = [
  {id:'rear-hall', at:[2,-18.9], size:[19,11.2], eave:5.2, rise:2.9, kind:'hall'},
  {id:'front-gate', at:[0,19.2], size:[20,8.8], eave:4.15, rise:2.1, kind:'gate'},
  {id:'west-gallery', at:[-17.5,0], size:[4.8,30], eave:3.05, rise:1.04, kind:'gallery'},
  {id:'east-gallery', at:[14.8,-1.8], size:[5.2,22], eave:3.15, rise:1.08, kind:'gallery'},
  {id:'east-wing', at:[13.9,14], size:[6.5,9.4], eave:3.65, rise:1.38, kind:'wing'},
];

const academyCentre = [-6284, -12157];
const academyFrame = localFrame(academyCentre, -.012);
const academy = [
  {id:'north-hall', at:[0,-40.5], size:[20.4,13.1], eave:5, rise:2.6, kind:'hall'},
  {id:'library', at:[0,-9], size:[26,15.4], eave:6.25, rise:3.55, kind:'hall'},
  {id:'middle-gate', at:[-.5,19.2], size:[20,11], eave:4.15, rise:2.2, kind:'gate'},
  {id:'south-gate', at:[.5,54.1], size:[16.4,10.6], eave:4.9, rise:2.4, kind:'gate'},
  {id:'west-front-wing', at:[-35,37], size:[10.7,30.2], eave:3.8, rise:1.65, kind:'wing'},
  {id:'east-front-wing', at:[33.2,37.3], size:[10.6,29.3], eave:3.9, rise:1.64, kind:'wing'},
  {id:'west-return', at:[-47.4,-9.6], size:[4,48], eave:3.05, rise:1.1, kind:'gallery'},
  {id:'west-cross-wing', at:[-31,-4.9], size:[22.3,9], eave:3.8, rise:1.46, kind:'wing'},
  {id:'west-north-wing', at:[-30.8,-34.2], size:[22.6,5.4], eave:3.45, rise:1.3, kind:'wing'},
  {id:'east-north-wing', at:[31,-29.4], size:[28.3,9.3], eave:3.8, rise:1.53, kind:'wing'},
  {id:'east-middle-wing', at:[31.5,-8.7], size:[28.2,13.4], eave:3.95, rise:1.72, kind:'wing'},
  {id:'east-south-wing', at:[32,9.9], size:[28.0,12.5], eave:3.88, rise:1.55, kind:'wing'},
];

const moonCentre = [-6098.5, -12299.8];
const moonFrame = localFrame(moonCentre, -13.6 * Math.PI / 180);
export const moonPlatform = [[-6114,-12226],[-6048,-12242],[-6038,-12196],[-6103,-12179]];

const shellRing = sections => [
  ...sections.map(([a])=>hallFrame(a[0],a[1])),
  ...sections.toReversed().map(([,b])=>hallFrame(b[0],b[1])),
];
const courtRings = (frame, pieces) => pieces.map(({at,size})=>rect(frame,...at,...size));

export const expoArchitectureSites = [
  {id:'garden-expo-main-hall', name:'园博苑主展馆', island:'main', point:hallCentre, frame:hallFrame,
    footprints:[...hallShells.map(shellRing),shellRing(hallSkylight)]},
  {id:'garden-expo-jiayin', name:'北方园嘉荫堂', island:'main', point:jiayinCentre, frame:jiayinFrame,
    buildings:jiayin, footprints:courtRings(jiayinFrame,jiayin)},
  {id:'garden-expo-academy', name:'杏林书院', island:'education', point:academyCentre, frame:academyFrame,
    buildings:academy, footprints:courtRings(academyFrame,academy)},
  {id:'garden-expo-moon-ring', name:'月光环', island:'education-water', point:moonCentre, frame:moonFrame,
    footprints:[rect(moonFrame,0,0,35.6,6.9)], platform:moonPlatform},
];

const solidGround = [...expoArchitectureSites.slice(0,3).flatMap(site=>site.footprints),moonPlatform];
export const expoArchitecturePlantingGap = (x,z) =>
  solidGround.some(ring=>inRing(x,z,ring)) || expoExhibitionPlantingGap(x,z);

export const expoArchitectureViews = [
  {id:'garden-expo-main-hall',name:'园博苑主展馆',kind:'园博广场北缘 · 双弧展馆与中央采光带',
    aliases:['主展馆','主展览馆','明清园','园博广场'],x:-5567,z:-10571,focusHeight:14,fov:50,
    view:{x:-5677,y:92,z:-10448},portraitView:{x:-5692,y:119,z:-10432},portraitFovBoost:20},
  {id:'garden-expo-jiayin',name:'北方园 · 嘉荫堂',kind:'南门、回廊与北正厅围合的露天庭院',
    aliases:['嘉荫堂','嘉萌堂','北方园'],x:-5667,z:-11220,focusHeight:8,fov:51,
    view:{x:-5636,y:54,z:-11143},portraitView:{x:-5632,y:68,z:-11127},portraitFovBoost:25},
  {id:'garden-expo-academy',name:'中华教育岛 · 杏林书院',kind:'沿南轴看门厅、藏书楼与北院',
    aliases:['杏林书院','园林书院','藏书楼','至圣祠','中华教育岛'],x:-6284,z:-12157,focusHeight:9,fov:49,
    view:{x:-6251,y:94,z:-12026},portraitView:{x:-6261,y:119,z:-12013},portraitFovBoost:22},
  {id:'garden-expo-moon-ring',name:'月光环 · 海上生明月',kind:'观景台北侧水面的钢与玻璃圆环',
    aliases:['月光环','海上生明月','水月光华'],x:-6098.5,z:-12299.8,focusHeight:14.2,fov:42,
    view:{x:-6077,y:13.6,z:-12216},portraitView:{x:-6078,y:22,z:-12202},portraitFovBoost:23},
];
