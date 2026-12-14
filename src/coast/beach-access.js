import {sections, pointAt, ribbon} from './geometry.js';
import {pathTube} from '../landmark-haicang.js';

// Ends are game X/Z metres. The start belongs to the existing promenade.
// A path ends on exposed ground. The stair dimensions are visual estimates.
export const beachEntries=[
  {id:'pearl-west',line:[[-2193.3,5486.6],[-2192,5497],[-2189,5507]],width:2.9},
  {id:'pearl-east',line:[[-1587.4,5485.8],[-1584,5493],[-1582,5506]],width:3.5},
  {id:'zengcuoan',line:[[-814.5,5675.2],[-816,5684],[-818,5694]],width:3.1},
  {id:'calligraphy',line:[[-1117,5543.8],[-1120,5552],[-1118,5568]],width:4.4},
  {id:'sunbay',line:[[1037.4,5700.7],[1046,5706],[1057,5714]],width:3.2},
  {id:'huangcuo',line:[[3418.3,3662.5],[3427,3667],[3434,3673]],width:3.4,lift:.54},
  {id:'yefeng',line:[[3888,3378],[3900,3385],[3910,3398]],width:3.5,lift:.54},
  {id:'exhibition',line:[[5839.7,1291.4],[5847,1298],[5855,1304]],width:3.6,lift:.51},
  {id:'guanyin-south',line:[[7066,-1004],[7082,-1009],[7110,-1019]],width:4},
  {id:'guanyin-north',line:[[7049.4,-2840],[7061,-2837],[7080,-2833]],width:3.5,lift:.51},
  {id:'wutong',line:[[6897,-5010],[6909,-5012],[6932,-5012]],width:3},
  {id:'wuyuan-north',line:[[4182.4,-5776.7],[4195,-5788],[4212,-5800]],width:4.4},
  {id:'wuyuan-south',line:[[5050.2,-5200.2],[5048,-5211],[5043,-5218]],width:3.2}
];

export const wuyuanBeachWalk=[
  [4056.7,-6195.7],[4048.6,-6158.5],[4046.5,-6117.7],[4044.6,-6081.4],
  [4042.9,-6020.7],[4043.1,-5987.3],[4056.6,-5930.9],[4085.4,-5890.9],
  [4182.4,-5776.7],[4318.2,-5612.1],[4377.5,-5553.3],[4412.6,-5505.5],
  [4436.9,-5460.4],[4462.2,-5405.7],[4465.2,-5393.5]
];

export function buildBeachEntries(paths,details,geo) {
  const terrain=(x,z)=>geo.roadTerrainAt(x,z);
  const boards=(x,z)=>Math.max(.89,terrain(x,z));
  ribbon(paths,sections(wuyuanBeachWalk,4),-1.58,1.58,boards,'#b6a696',.38);
  for(const {id,line,width,lift=id.startsWith('wuyuan-')?.38:.54} of beachEntries){
    const frames=sections(line,.75),total=frames.at(-1).distance;
    const toe=terrain(...line.at(-1))+.075;
    const top=boards(...line[0])+lift;
    const height=(x,z,f)=>{
      const t=f.distance/total;
      const clearance=.075+.23*Math.sin(Math.PI*t);
      return Math.max(terrain(x,z)+clearance,top+(toe-top)*t);
    };
    const half=width/2;
    for(let i=1;i<frames.length;i++){
      const a=frames[i-1],b=frames[i];
      const tone=i%3===0?'#b9b3a2':'#c3b9a7';
      for(let j=0;j<4;j++)ribbon(paths,[a,b],half*(j/2-1),half*(j/2-.5),height,tone);
      for(const side of [-half,half]){
        const u=pointAt(a,side,height),v=pointAt(b,side,height);
        details.face([u,v,[v[0],terrain(v[0],v[2])-.08,v[2]],[u[0],terrain(u[0],u[2])-.08,u[2]]],'#958b7d');
      }
    }
    if(top-height(...line.at(-1),frames.at(-1))>1.7){
      for(const side of [-half,half]){
        pathTube(details,frames.map(f=>pointAt(f,side,height,.86)),.043,'#858d85',5);
        for(let i=0;i<frames.length;i+=3){
          const f=frames[i],p=pointAt(f,side,height);
          pathTube(details,[p,[p[0],p[1]+.86,p[2]]],.047,'#91988c',4);
        }
      }
    }
  }
}
