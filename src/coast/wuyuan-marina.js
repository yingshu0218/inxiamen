import {beam,gangway,cruiser} from './marina-objects.js';
import {MeshBatch, prism, cylinder} from '../scenery-mesh.js';
import {sections, pointAt} from './geometry.js';

// Inner east bank. See docs/acceptance/island-11.md for survey dates.
// The marina's visitors' walk bows AWAY from the seawall. Keep the pool
// between them open, including the two slips south of the landing.
const bank=[
  [5160.9,-6305.26],[5157.8,-6290.6],[5154.8,-6267],[5150.6,-6220.2],
  [5151.4,-6187.9],[5153.1,-6157.3],[5160.8,-6118.2],[5175.2,-6068.8],
  [5188,-6028],[5202.4,-5977],[5219.5,-5925],[5242.4,-5861],[5267,-5793],
  [5282,-5751],[5299,-5699],[5304,-5668],[5309,-5635],[5310,-5599],
];
const promenade=[
  [5153,-6194],[5142.9,-6174.3],[5134.4,-6153],[5129.3,-6134.3],
  [5127.6,-6107.9],[5130.2,-6080.7],[5141.2,-6049.3],[5153.1,-6024.6],
  [5167.6,-6005],[5185.4,-5989.7],[5204,-5977],
];
// Coordinates of the spine and side pontoons, in metres. No connection
// across the entrance at the north end, even at distant detail levels.
const spine=[
  [5130.2,-6337.6],[5119.9,-6265.3],[5112.3,-6190.5],[5102.9,-6113.1],
  [5097.8,-6075.6],[5116.5,-6020.3],[5150,-5926.6],[5188,-5819.6],
  [5214,-5744.3],[5239,-5671.4],[5264,-5596],
];
// [root at spine, outer tip, berths per side, nominal hull length]
const piers=[
  [[5122.3,-6282],[5159,-6275.5],0,1.12],[[5124.2,-6295],[5160.8,-6287.4],0,1.11],
  [[5116.9,-6239.6],[5081.7,-6243.2],5,10],
  [spine[2],[4938.8,-6213.4],15,10.5],[spine[3],[4960.9,-6130.1],9,13.5],
  [spine[5],[5006,-5984.6],10,16.5],[spine[6],[5043,-5882.3],9,14],
  [spine[7],[5067,-5777],10,12.5],[spine[8],[5092,-5702],10,13],
  [spine[9],[5121,-5627],9,14],[spine[10],[5147,-5549],9,13],
  [spine[6],[5216,-5950],0,1.49],[[5205,-5770],[5272,-5793],0,1.49],
];

// Leave the original through lane visible above the quay and grade only the
// previously missing foot of the embankment. Its old DEM dips below -6 m.
function embankment(batch,geo){
  const edge=sections(bank,2);
  let prev;
  for(let i=0;i<edge.length;i++){
    // A wide inner apron cannot use the tangent of just two samples at
    // the bends. Average over six metres on each side to avoid folds.
    const a=edge[Math.max(0,i-3)], b=edge[Math.min(edge.length-1,i+3)];
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    const f={...edge[i],nx:-dz/len,nz:dx/len};
    const row=[];
    const flare=Math.max(0,Math.min(6,(f.z+6210)/4,(-6080-f.z)/4));
    const width=Math.min(23+flare,11.45+f.distance*.56);
    for(let j=0;j<=8;j++){
      const p=pointAt(f,-width*j/8,geo.roadTerrainAt);
      const raised=Math.max(0,Math.min(1,(p[2]+6270)/52,(-5599-p[2])/30));
      p[1]=Math.max(1.07+.36*raised,p[1]+.09);
      row.push(p);
    }
    if(prev){
      for(let j=0;j<8;j++){
        batch.top([prev[j],prev[j+1],row[j+1],row[j]],j===0?'#bdb8a9':
          j<3?'#a49b8b':f.distance>18&&j>5?'#788361':'#acaa9e');
      }
      for(const j of [0,8]){
        const [x,y,z]=row[j], p=prev[j];
        batch.face([p,[x,y,z],[x,-.8,z],[p[0],-.8,p[2]]],'#807e72');
      }
    }
    prev=row;
  }
  // Lower tide step at the squared-off end of the existing quay.
  prism(batch,[[5154.7,-6306.3],[5161.1,-6305.1],[5158,-6289],
    [5155,-6275],[5148,-6276]],-.72,.86,'#747668','#96978a');
  for(let i=1;i<promenade.length;i++)
    beam(batch,promenade[i-1],promenade[i],i>4&&i<8?5.6:3.5,.33,1.47+i*.003,'#b2997b');
  prism(batch,[[5130,-6126],[5151,-6122],[5153,-6108],[5157,-6083],
    [5142,-6061],[5132,-6069],[5128,-6102]],-.38,1.56,'#727068','#b8a890');
  gangway(batch,[5131,-6125],[5165.9,-6118.02],3,1.58,1.74);
  beam(batch,[5140,-6063.1],[5189.2,-6024.9],3.3,.1,1.62,'#b7a284');
}

export function buildWuyuanMarina(group,geo,material,obstacles){
  const batch=new MeshBatch();
  embankment(batch,geo);
  for(let j=1;j<spine.length;j++)beam(batch,spine[j-1],spine[j],3.6,.08,.86+j*.006,'#b89b76');
  for(const [x,z] of spine)cylinder(batch,x,z,-.31,1.78,.42,.38,'#748287',6,0,'#eae5d8');
  const floating=(a,b,w,h=.81)=>beam(batch,a,b,w,.05,h,'#b89b76');
  for(let i=0;i<4;i++){
    const p=[5130.2-3*i,-6337.6+20.8*i];
    floating(p,[p[0]-16,p[1]-2.4],2.1);
  }
  floating([5166.7,-6499.2],[5159.1,-6458.4],3.5);
  gangway(batch,[5162.5,-6478.8],[5190,-6472],2.9,.84,1.72);
  let i=0;
  for(const [a,b,count,size] of piers){
    if(!count){
      gangway(batch,a,b,3.2,.91,size);
      continue;
    }
    floating(a,b,2.5);
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]), dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
    const offset=(u,v)=>[a[0]+dx*u-dz*v,a[1]+dz*u+dx*v];
    const step=(len-5)/count;
    for(let j=0;j<=count;j++){
      const u=5+j*step;
      floating(offset(u,-size*.86),offset(u,size*.86),.93,.776);
      if(j===count)break;
      for(const side of [-1,1]){
        i++;
        if(!((i*17)%7) || i%5===1 || (j===0 && side<0))continue;
        const l=size*(.84+.032*(i*7%11));
        const center=offset(u+step*.5,side*(l*.5+2.4));
        cruiser(batch,obstacles,...center,-dz*side,dx*side,l,i);
      }
    }
  }
  batch.finish(group,material,'五缘湾内湾 · 岸台、浮桥与系泊艇');
}
