import { expoPoint } from './layout.js';

const site = 'xiangan-international-expo';
function pos([u,v,y]) {
  const [x,z]=expoPoint(u,v);
  return {x,z,y};
}

function view(id,name,target,eye,narrow,extra={}) {
  const {x,z,y:focusHeight}=pos(target);
  return {id,name,parent:site,x,z,focusHeight,groundRelative:true,view:pos(eye),
    portraitView:pos(narrow),portraitFovBoost:16,fov:58,...extra};
}

export const xianganExpoViews = [
  view(site,'厦门国际博览中心',[435,-47,13],[285,-906,696],[205,-1290,1090],{
    parent:undefined,kind:'翔安 · 展览中心与中央庭园',chartName:'厦门国际博览中心',
    chartOffset:[9,7],aliases:['翔安','翔安国博','厦门国博中心','厦门新会展中心','厦门国际博览中心展览中心','厦门国际博览中心（翔安）','国博展览中心'],
  }),
  view(site+'-west','西登录厅 · 进馆前场',[4,-63.5,8],[-102,-63.5,3.8],[-102,-63.5,4.6]),
  view(site+'-east','东登录厅 · 门前到达',[832,-28.5,8],[945,-28.5,3.8],[946,-28.5,4.6]),
  view(site+'-garden','中央廊道 · 露天庭园',[275,-63.5,6],[183,-63.5,2.4],[180,-63.5,2.9]),
  view(site+'-north','5号馆北侧 · 展会到达前场',[577,-347,8],[584,-388,3.3],[585,-388,4.4]),
  view(site+'-ridge','1号馆 · 西立面燕尾曲脊',[-55,-182,18],
    [-139.14,-131.5,2.4],[-139.14,-131.5,2.8],{fov:36,portraitFovBoost:16}),
  { id:site+'-coast', parent:site, name:'湖里五缘湾口 · 跨海看翔安国博',
    ...pos([465,60,15]), focusHeight:15, groundRelative:true,
    view:{x:4865,z:-6770,y:205},portraitView:{x:4865,z:-6770,y:275},fov:24,portraitFovBoost:16 },
];
