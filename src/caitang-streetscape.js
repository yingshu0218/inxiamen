import { localFrame, paveFootprint, rect } from './landmark-forms.js';
import { litSurface } from './scenery-mesh.js';
import { measuredPath, ribbon } from './old-town-layout.js';

export const caitangViews = [
  {id:'caitang-district',name:'蔡塘 · 吕岭路居住与商业街区',kind:'从城区看爱琴海、金厝边邻里中心与蔡塘住宅',
    x:2780,z:-1056,focusHeight:42,fov:56,chartName:'蔡塘街区',chartOffset:[7,12],
    view:{x:2370,y:276,z:-716},portraitView:{x:2290,y:365,z:-651},portraitFovBoost:22},
  {id:'caitang-courts',parent:'caitang-district',name:'蔡塘 · 水库南岸住宅院落',kind:'从湖边看 G19、G22 的楼排、庭院和沿街裙房',
    x:2810,z:-1098,focusHeight:43,fov:56,
    view:{x:3060,y:348,z:-1508},portraitView:{x:3196,y:454,z:-1610},portraitFovBoost:23},
];

const walks = [
  [[2644,-1162],[2693,-1151],[2722,-1144],[2775,-1131],[2819,-1125],[2849,-1117]],
  [[2641,-1094],[2703,-1087],[2777,-1077],[2839,-1060]],
  [[2907,-1081],[2955,-1070],[3007,-1062],[3063,-1051],[3109,-1043]],
];
const courts = [[2708,-1144,18,17],[2786,-1075,24,15],[2971,-1071,18,16],[3048,-1054,20,16]];

export function buildCaitangStreetscape(batch,geo,lamps,index,signs) {
  const ground=(x,z)=>geo.heightAt(x,z)+.23;
  for(const [x,z,w,d] of courts){
    const frame=localFrame([x,z],.14);
    paveFootprint(batch,rect(frame,0,0,w,d),ground,'#879775',2);
  }
  for(const path of walks)ribbon(batch,measuredPath(path).sections(3),-1.6,1.6,
    (x,z)=>ground(x,z)+.04,'#c0b9a6',22);
  paveFootprint(batch,[[2637,-941],[2682,-931],[2758,-926],[2782,-931],[2781,-908],
    [2710,-914],[2667,-920]],ground,'#c1baa9',2);
  // The renewed entry wall is oriented along the frontage facing Lüling Road.
  const a=[2681,-916.3],b=[2729,-911.8],floor=geo.heightAt(2705,-914);
  const point=(t,y,out=0)=>[a[0]+(b[0]-a[0])*t,floor+y,a[1]+(b[1]-a[1])*t-out];
  for(let i=0;i<12;i++){
    const lo=i/12,hi=(i+1)/12;
    batch.face([point(lo,5.8,.14),point(lo,18,.14),point(hi,18,.14),point(hi,5.8,.14)],
      i%2?'#8d9da0':'#9ea9a7',litSurface.railGlass,.31,[[0,0],[0,12.2],[4,12.2],[4,0]]);
  }
  const y=floor+12.15;
  signs.push({label:'蔡塘爱琴海',a:[2693,-916.1],b:[2718,-913.7],y,height:2.45,ink:'#f0dfd5'});
}
