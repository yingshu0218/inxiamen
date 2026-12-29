import {MeshBatch, box, prism, ringRect} from '../scenery-mesh.js';
import {beam,gangway,cruiser} from './marina-objects.js';

// The four rows on the southern fingers and a house on the next
// point to the north. [east, south, width, depth, rotation in degrees]. The roofs
// were checked against the 2025-08-06 image and fitted inside the dry
// area between the existing access street and water. Heights inferred.
const villas=[
  [6586,605,17,18,24],[6575,630,17,18,23],[6565,656,17,18,21],
  [6555,682,17,18,19],[6547,708,17,18,15],[6539,734,17,18,14],
  [6537,758,17,18,6],[6533,787,17,18,-4],[6537,816,17,18,-11],
  [6544,841,17,18,-20],[6552,869,17,18,-25],[6562,889,17,18,-31],
  [6580,912,17,18,-39],[6618,617,14,17,27],[6604,645,14,17,23],
  [6594,668,14,17,24],[6586,692,14,17,15],[6581,713,14,17,12],
  [6576,735,14,17,7],[6573,757,14,17,-1],[6572,784,14,17,2],
  [6573,809,14,17,-11],[6577,830,14,17,-14],[6585,850,14,17,-32],
  [6600,869,14,17,-38],[6723,606,16,17,37],[6699,621,16,17,34],
  [6683,646,16,17,33],[6664,678,16,17,24],[6654,703,16,17,18],
  [6642,732,14,15,13],[6636,761,14,15,7],[6646,792,16,17,-6],
  [6719,639,15,17,26],[6709,661,15,17,24],[6698,687,15,17,22],
  [6685,716,15,17,15],[6676,740,15,17,16],[6667,766,15,17,10],[6883,422,11,14,15],
];

// Pontoons traced in the west basin. Keep the surveyed spacing and
// adjust only each landward ramp to meet the displayed bank. Entries
// are [inner end, outer end, slips, optional shore landing].
const piers=[
  [[6674,201],[6615,177],4],[[6674,252],[6596,220],6],
  [[6655,301],[6574,269],7,[6668.02,306.14]],[[6645,352],[6553,307],7,[6654.4,356.6]],
  [[6612,405],[6524,364],7],[[6583,467],[6497,426],5],
  [[6597,571],[6462,508],8],[[6378,635],[6450,647],5,[6368.14,633.36]],
  [[6367,702],[6437,714],5,[6365.5,705.8]],[[6352,761],[6420,767],5],
  [[6340,827],[6429,829],7,[6342.6,827.1]],
];

function houses(batch,geo,obstacles){
  for(const [i,[x,z,w,d,angle]] of villas.entries()){
    const a=angle*Math.PI/180, seed=41+i*13, footprint=ringRect(x,z,w,d,a);
    const grade=Math.max(1.1,geo.roadTerrainAt(x,z)+.15);
    const eaves=grade+7.6+(i%4)*.19, top=eaves+3.2;
    const stone=i%3===0?'#c0b7a4':'#d2ceb9';
    // Solid plinth and recessed first storey, stone strip below a setback
    // glazed upper floor. Roof garden and stair hall face the inner lane.
    prism(batch,footprint,-.35,grade,'#8c8a7d','#afa48b');
    box(batch,x,z,w-.8,d-.8,grade,eaves,stone,'#a8a595',4,seed,a);
    prism(batch,footprint,eaves,eaves+.37,'#e3dfd3','#aca68e');
    box(batch,x,z,w*.77,d*.71,eaves+.37,top,'#98aaa6','#e2ded0',2,seed,a);
    const upper=ringRect(x,z,w*.81,d*.76,a);
    prism(batch,upper,top,top+.25,'#e6e2d3','#a5a49a');
    box(batch,x,z,w*.72,d*.67,top+.25,top+.38,'#727760','#78895b',0,0,a);
    box(batch,x+d*.16*Math.sin(a),z-d*.16*Math.cos(a),w*.49,d*.24,
      top+.38,top+1.32,'#aba89a','#ddd9c6',0,0,a);
    obstacles.add(footprint,eaves+.37);
    obstacles.add(upper,top+1.32);
  }
}

function garden(batch){
  // Narrow causeway to the planted oval at the south-west entrance.
  const wall=[[6339,933],[6370,910],[6404,900],[6426,898],[6446,901],
    [6449,885],[6454,876],[6463,872],[6471,876],[6478,887],[6478,901],
    [6474,911],[6467,918],[6456,923],[6447,924],[6436,917],[6417,914],
    [6403,914],[6372,922],[6345,945]];
  prism(batch,wall,-.35,1.13,'#897c6a','#b7aa96');
  const green=[[6428,900],[6448,903],[6451,885],[6456,878],[6463,876],
    [6470,880],[6475,889],[6475,901],[6469,911],[6459,917],
    [6451,921],[6446,920],[6435,914],[6428,912]];
  prism(batch,green,1.13,1.39,'#c0b6a4','#788a56');
  for(const [a,b] of [[[6345,940],[6371,918]],[[6371,918],[6404,909]],[[6404,909],[6430,908]]])
    beam(batch,a,b,4.4,1.13,1.19,'#bfa68e');
}

export function buildXiangshanMarina(group,geo,material,obstacles){
  const batch=new MeshBatch();
  houses(batch,geo,obstacles);
  garden(batch);
  for(const [i,[a,b,n,land=a]] of piers.entries()){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]), dx=(b[0]-a[0])/length, dz=(b[1]-a[1])/length;
    const pos=(u,v)=>[a[0]+u*dx-v*dz,a[1]+u*dz+v*dx];
    const step=(length-13)/n;
    const dock=pos(13,0);
    const sill=Math.max(1.02,geo.roadTerrainAt(...land)+.13);
    // A concrete abutment seals the gap where the coarse terrain
    // slopes away beneath the landward end of a pontoon ramp.
    const foot=land.map((v,j)=>v+(dock[j]-v)*.04);
    beam(batch,land,foot,3.04,-.32,Math.min(sill,1.03)-.035,'#b5b1a4','#918f84');
    gangway(batch,land,dock,3.1,sill,1.03);
    beam(batch,dock,b,3.1,.36,.99,'#c2ad8f');
    const size=i===6?22:i===5?17:11;
    for(let j=0;j<=n;j++){
      const u=13+j*step;
      beam(batch,pos(u,-size),pos(u,size),1.1,.39,.94,'#b5aa97');
      if(j===n || ![0,1,4,5,9,10].includes(i))continue;
      for(const side of [-1,1]){
        const id=i*33+j*3+side;
        if((id+2)%5===0 || j===0 || (i===5 && side>0))continue;
        const len=size*(.82+.035*((id+2)%7));
        cruiser(batch,obstacles,...pos(u+step*.5,side*(len*.5+2.6)),-dz*side,dx*side,len,id+3);
      }
    }
  }
  batch.finish(group,material,'香山游艇港 · 南侧院落、绿岛和内港浮桥');
}
