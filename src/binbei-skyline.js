import { drawLandmarkPart, skipLandmarkRegistration } from './landmark-detail.js';
import { foundation, localFrame, paveFootprint, rect, up } from './landmark-forms.js';
import { pathTube } from './landmark-haicang.js';
import { cylinder, groundY, litSurface, prism } from './scenery-mesh.js';

const stone = '#c9c1b1';
const blue = '#68848d';
const westWing = [[-4762.5,18.5],[-4756.5,18.5],[-4750.5,7],[-4750,-1],[-4771,-.5],[-4771,6]];
const eastWing = [[-4733.5,-8],[-4731,-2],[-4724,-2],[-4719.5,-7],[-4718,-4],[-4715,-1.5],
  [-4714,2.5],[-4695,1],[-4691.5,-7],[-4690.5,-19.5],[-4694.5,-23.5],[-4710.5,-24.5],[-4738,-23],[-4737,-8.5]];
const jianyeHall = [[-4770,-32],[-4750,-38],[-4736,-23],[-4748,-4],[-4770,-7],[-4778,-19]];
const bankPodium = [[-4653.5,17],[-4653,28.5],[-4646,34],[-4637,34],[-4629,41.5],[-4606,40],
  [-4597,30],[-4588,29.5],[-4583,23.5],[-4584.5,10.5],[-4602.5,-3.5],[-4617,14],[-4617,19],[-4621,19],[-4621,13.5],[-4637.5,0]];
const bankBase = [[-4637.5,0],[-4621,13.5],[-4621,19],[-4617,19],[-4617,14],[-4602.5,-3.5],[-4596.5,-4],[-4596.5,-6.5],
  [-4602.5,-6],[-4620.5,-22.5],[-4621,-30.5],[-4624,-30],[-4623.5,-22.5],[-4638.5,-3.5],[-4644,-3],[-4643.5,.5]];
const bankCore = [[-4638,-3.5],[-4622,-21.5],[-4603,-5],[-4620,13.2]];
const zhongminPodium = [[-4330.5,8],[-4327,12.5],[-4261.5,4],[-4257,-3],[-4259.5,-27.5],
  [-4264.5,-35.5],[-4276.5,-34.5],[-4276.5,-31],[-4333.5,-26]];

export const binbeiSkylineOccupancy = [
  {id:'jianye-west-wing',rings:[westWing]}, {id:'jianye-east-wing',rings:[eastWing]},
  {id:'jianye-hall',rings:[jianyeHall]}, {id:'boc-podium',rings:[bankPodium]},
  {id:'boc-base',rings:[bankBase]}, {id:'zhongmin-podium',rings:[zhongminPodium]},
];

function grade(geo,ring) {
  const heights=ring.map(p=>groundY(geo,...p)).sort((a,b)=>a-b);
  return heights[heights.length>>1]+.19;
}

function apron(batch,geo,ring) {
  paveFootprint(batch,ring,(x,z)=>Math.max(geo.roadTerrainAt(x,z),groundY(geo,x,z))+.29,'#aaa698',2,litSurface.railPlaza);
}

function slab(batch,geo,index,ring,y,height,wall,roof,style) {
  foundation(batch,geo,ring,y,'#8e8779','#b0aa9f');
  prism(batch,ring,y,y+height,wall,roof,style);
  index.add(ring,y+height);
}

function entrance(batch,geo,lamps,signs,first,near,{at,angle,y,width,label,ink}) {
  const xy=localFrame(at,angle);
  prism(batch,rect(xy,0,-.17,width,.45),y,y+3.4,'#40535a','#6a7b7d',litSurface.hallWindow);
  prism(batch,rect(xy,0,-1.6,width+1.5,3.8),y+3.15,y+3.55,stone,'#aaa598',litSurface.graniteFacing);
  for (const u of [-.42,.42]) {
    const [x,z]=xy(width*u,-2.67);
    cylinder(batch,x,z,groundY(geo,x,z)+.13,y+3.19,.16,.16,stone,near?8:5);
  }
  if (first) {
    const [x,z]=xy(0,-1.8);
    lamps.add(x,y+3.04,z,'#eed0a2',1.25);
    signs.push({label,a:xy(-width*.42,-3.52),b:xy(width*.42,-3.52),y:y+3.24,height:.27,ink});
  }
}

function jianye(batch,geo,lamps,index,signs,first,near) {
  for (const [i,ring] of [westWing,eastWing].entries()) {
    const y=grade(geo,ring), top=[29.5,32.8][i];
    slab(batch,geo,index,ring,y,top,'#b2a898','#777d79',litSurface.office);
    const xy=localFrame(i===0?[-4761,7.3]:[-4706,-11.2],.03);
    const cap=rect(xy,0,0,i===0?11:15,10);
    prism(batch,cap,y+top,y+top+1.85,'#a2a19a','#c9c3aa');
    index.add(cap,y+top+1.85);
  }
  const y=grade(geo,jianyeHall), top=y+9.3;
  slab(batch,geo,index,jianyeHall,y,9.3,'#9b9383','#555e5b',litSurface.shopfront);
  const xy=localFrame([-4756,-22],-.75);
  const fins=[[-13,-5,9,10],[4,5,12,10],[10,-5,9,9]];
  for (const [u,v,w,d] of fins) {
    const ring=[xy(u-w/2,v+d/2),xy(u+w/2,v+d/2),xy(u+1,v-d/2)];
    prism(batch,ring,top-.16,top+2.85,'#7c8079','#a3a99f',litSurface.graniteFacing,0,1.9,0,[],.017);
    index.add(ring,top+4.75);
  }
  apron(batch,geo,[[-4779,-38],[-4746,-41],[-4741,-34],[-4770,-30],[-4779,-24]]);
  entrance(batch,geo,lamps,signs,first,near,{at:[-4762,-33],angle:-.22,y,width:9,label:'建业大厦',ink:'#ece6d0'});
}

function bank(batch,geo,lamps,index,signs,first,near) {
  const y=grade(geo,bankPodium), xy=localFrame([-4621,-4.1],-.78);
  slab(batch,geo,index,bankPodium,y,8.4,'#ab8870','#a97658',litSurface.graniteFacing);
  slab(batch,geo,index,bankBase,y,8.4,'#ab8870','#a97658',litSurface.graniteFacing);
  prism(batch,bankCore,y+8.37,y+31.2,'#848b8c','#9a8b7b',litSurface.hallWindow);
  const upper = [xy(-16,0),xy(-2,-14),xy(14,-2),xy(1,15)];
  prism(batch,upper,y+31.15,y+35.5,'#aaad9f','#928a77',litSurface.graniteFacing);
  index.add(upper,y+35.5);
  for (const angle of [-.78,.79]) {
    const rib=rect(localFrame([-4621,-4.1],angle),0,0,40,1.35);
    prism(batch,rib,y+35.4,y+36.2,'#bcbfb4','#dbd5c7',litSurface.paleStone);
    index.add(rib,y+36.2);
  }
  apron(batch,geo,[[-4647,-38],[-4618,-39],[-4600,-32],[-4599,-24],[-4618,-26],[-4633,-24],[-4649,-25]]);
  entrance(batch,geo,lamps,signs,first,near,{at:[-4622,-21.4],angle:.42,y,width:10.4,label:'中国银行',ink:'#f3ede9'});
}

function zhongmin(batch,geo,lamps,index,signs,first,near) {
  const floor=grade(geo,zhongminPodium);
  slab(batch,geo,index,zhongminPodium,floor,14.4,'#a56f54','#a4907e',litSurface.graniteFacing);
  const xy=localFrame([-4302,-11.5],-.134), tower=rect(xy,0,0,47,30.5);
  const [base,top]=[floor+14.2,floor+164.3];
  prism(batch,tower,base,top,blue,'#a9b5b4',litSurface.office);
  for(const height of [51.9,99,145.5,160.4])
    prism(batch,rect(xy,0,0,47.26,30.76),floor+height,floor+height+1.68,'#b2afa1','#b2afa1');
  for (const [along,across] of [[47,30.5],[30.5,47]]) {
    const frame=along===47?xy:localFrame(xy(0,0),Math.PI/2-.134);
    const divisions=along===47?8:5;
    for (const side of [-1,1]) for (let i=0;i<=divisions;i++) {
      const u=(i/divisions-.5)*(along-.45);
      if (!near && i%2 && i!==divisions) continue;
      prism(batch,rect(frame,u,side*across/2,i===0||i===divisions?.69:.29,.21),base,top,
        '#d7d0bc','#d7d0bc',litSurface.graniteFacing);
    }
  }
  prism(batch,rect(xy,0,0,48.2,31.7),top,top+1.55,'#c4b8a1','#b8af98');
  prism(batch,rect(xy,0,0,40,26),top+1.55,floor+168.1,'#b9b2a0','#bbb39d');
  index.add(tower,floor+168.1);
  apron(batch,geo,[[-4261,-33],[-4250,-33],[-4247,-15],[-4249,11],[-4261,11],[-4256,-3]]);
  if (first) signs.push({label:'中闽大厦',a:xy(2,-15.86),b:xy(17,-15.86),y:floor+14.42,height:1.75,ink:'#a64e38'});
  entrance(batch,geo,lamps,signs,first,near,{at:[-4262,-12],angle:Math.PI/2,y:floor,width:8.1,label:'中闽大厦东门',ink:'#f3e5d6'});
}

export function buildBinbeiSkyline(batch,geo,lamps,index,signs) {
  for (const [name,draw] of [['建业大厦',jianye],['中银大厦',bank],['中闽大厦',zhongmin]])
    drawLandmarkPart(batch,name,(part,first)=>draw(part,geo,lamps,first?index:skipLandmarkRegistration,
      signs,first,part.landmarkTier!==0),2.1);
}
