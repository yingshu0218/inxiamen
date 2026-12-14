import { localFrame, paveFootprint, rect } from './landmark-forms.js';
import { measuredPath, ribbon } from './old-town-layout.js';
import { litSurface, mix, prism } from './scenery-mesh.js';

const simingHall = [[-2041,118],[-2026.5,114],[-2010.5,168],[-2024.5,172]];
const simingRoof = [[-2037.5,120],[-2029,117.7],[-2024.4,133.7],[-2032.6,136.2]];
const simingDatum = 6.4;

export const civicServiceViews = [
  {id:'xiamen-gov-service',name:'厦门市政务服务中心',aliases:['厦门市行政服务中心','行政服务中心','政务服务中心','云顶北路842号',
    '市行政服务中心外侨办分中心','厦门市民政局婚姻登记处'],
    kind:'市级办事大厅 · 云顶北路842号',chartName:'市政务服务中心',chartOffset:[9,10],
    x:3006,z:-4150,focusHeight:21,fov:53,view:{x:2760,y:128,z:-4100},portraitView:{x:2688,y:174,z:-4080},portraitFovBoost:23},
  {id:'siming-gov-service',name:'思明区政务服务中心',aliases:['厦门市思明区政务服务中心','思明区行政服务中心','行政服务中心','政务服务中心','湖滨东路109号'],
    kind:'湖滨东路109号 · 公共入口与地铁5B口',chartName:'思明政务服务',chartOffset:[9,-9],
    x:-2020,z:154,focusHeight:17,fov:49,view:{x:-1898,y:77,z:134},portraitView:{x:-1836,y:100,z:128},portraitFovBoost:24},
  {id:'huli-gov-service',name:'湖里区政务服务中心',aliases:['厦门市湖里区政务服务中心','湖里区行政服务中心','行政服务中心','政务服务中心','枋湖南路29号'],
    kind:'枋湖南路29号 · 西南侧办事入口',chartName:'湖里政务服务',chartOffset:[9,-7],
    x:839,z:-3760,focusHeight:39,fov:54,view:{x:790,y:122,z:-3584},portraitView:{x:779,y:156,z:-3544},portraitFovBoost:25},
];

function wallPanel(batch, [a,b], datum) {
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  const position=(t,y,depth)=>[mix(a[0],b[0],t)+dz*depth/length,datum+y,mix(a[1],b[1],t)-dx*depth/length];
  function band(left,right,low,high,color,style=22,depth=.17) {
    batch.face([position(left,low,depth),position(left,high,depth),position(right,high,depth),position(right,low,depth)],
      color,style,.35,[[0,0],[0,high-low],[(right-left)*length,high-low],[(right-left)*length,0]]);
  }
  function sign(signs,label,y,height,left,right) {
    const [xa,ya,za]=position(left,y,.34), [xb,,zb]=position(right,y,.34);
    signs.push({label,a:[xa,za],b:[xb,zb],y:ya,height,ink:'#273d59'});
  }
  return {band,sign};
}

function forecourt(batch,geo,plaza,path) {
  const ground=(x,z)=>geo.heightAt(x,z)+.16;
  paveFootprint(batch,plaza,ground,'#bab5a7',2);
  ribbon(batch,measuredPath(path).sections(2.5),-1.6,1.6,ground,'#c7beb0',22);
}

export function buildMunicipalServiceFront(batch,geo,lamps,index,signs) {
  const {band,sign}=wallPanel(batch,[[2978.5,-4139.5],[2975,-4157]],9.5);
  band(0,1,1,17.8,'#617677',litSurface.railGlass);
  band(.09,.15,1,18,'#b3b0a7',litSurface.paleStone,.26);
  band(.82,.88,1,18,'#b3b0a7',litSurface.paleStone,.26);
  band(0,1,17.8,21.8,'#c6c1b6',litSurface.paleStone,.26);
  band(.07,.93,6.0,6.5,'#c5c1b7',litSurface.railEave,.26);
  sign(signs,'厦门市行政服务中心',18.9,1.65,.08,.92);
  forecourt(batch,geo,[[2947,-4149],[2973,-4154],[2976,-4140],[2950,-4135]],
    [[2912,-4145],[2930,-4143],[2948,-4142]]);
  const approach=localFrame([2959,-4144.5],-.197);
  const grade=geo.heightAt(2959,-4144.5);
  for(let i=0;i<5;i++){
    const tread=rect(approach,i*.94,0,.95,9.3);
    prism(batch,tread,grade-.7,grade+.18*(i+1),'#a7a196','#c4bcac');
  }
}

export function buildHuliServiceFront(batch,geo,lamps,index,signs) {
  const {band,sign}=wallPanel(batch,[[878,-3741],[814,-3734]],21.2);
  band(.06,.94,0,9.3,'#64787a',litSurface.office);
  band(.08,.94,10,12.8,'#c5c0b5',litSurface.paleStone,.23);
  for (const y of [14.1,18.1,22.1,26.1,30.1,34.1]) {
    band(.07,.95,y,y+2.6,'#768b92',litSurface.office);
  }
  band(.44,.80,1.0,5.9,'#51676f',litSurface.railGlass,.22);
  sign(signs,'湖里区政务服务中心',10.3,1.65,.32,.71);
  forecourt(batch,geo,[[811,-3733],[879,-3740],[881,-3734],[815,-3728]],
    [[810,-3733],[829,-3733],[848,-3735],[871,-3738]]);
}

export function buildSimingServiceFront(batch,geo,lamps,index,signs) {
  const {band,sign}=wallPanel(batch,simingHall.slice(1,3),simingDatum);
  band(0,1,0,19.65,'#637d8b',litSurface.railGlass);
  for (const y of [4.1,8.05,11.9,15.8,19.2]) {
    band(.02,.98,y,y+.78,'#d4d0c8',litSurface.railEave,.25);
  }
  band(.71,.97,0,4.0,'#506c78',litSurface.shopfront,.26);
  band(.67,.99,4.85,5.65,'#d7d2c8',litSurface.railEave,.26);
  sign(signs,'思明区政务服务中心',4.9,1.0,.62,.97);
  forecourt(batch,geo,[[-2012,151],[-1999,146],[-1980,173],[-1986,177],[-2004,177]],
    [[-2010,166],[-1996,170],[-1984,179],[-1973,187]]);
}

export function buildSimingServiceBody(batch,geo,index) {
  const ground=Math.min(...simingHall.map(([x,z])=>geo.heightAt(x,z)))-.5;
  const roof=simingDatum+20.5;
  prism(batch,simingHall,ground,roof,'#c7c7c4','#9ba4a7',litSurface.office);
  prism(batch,simingRoof,roof,roof+1.9,'#aeb4b6','#939b9d');
  index.add(simingHall,roof);
  index.add(simingRoof,roof+1.9);
}
