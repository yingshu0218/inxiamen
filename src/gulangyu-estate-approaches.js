import { groundY, prism } from './scenery-mesh.js';
import { localFrame, paveFootprint, rect, sweptRoof, up } from './landmark-forms.js';
import { estateCourt } from './gulangyu-layout.js';

const granite='#ada692', lime='#d2c5ad', brick='#978170';
const paving=(geo,x,z)=>groundY(geo,x,z)+.16;

function ribbon(batch,geo,points,width,color,offset=0) {
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const frame=localFrame(a,Math.atan2(b[1]-a[1],b[0]-a[0]));
    paveFootprint(batch,rect(frame,len*.5,0,len+.16,width),(x,z)=>paving(geo,x,z)+offset,color,2);
  }
}

// The landing ties the sea-facing stairs to the diagonal branch visible below
// the loggia. Preserve the existing slope and the independently mapped roofs.
export const baguaForecourtRing=[[-6245.2,3294.5],[-6238.5,3289.6],[-6227.8,3294],[-6222.1,3304.8],
  [-6226.3,3314.2],[-6236,3304]];
export function buildBaguaForecourt(batch,geo,xy) {
  const edge=baguaForecourtRing;
  paveFootprint(batch,edge,(x,z)=>paving(geo,x,z),'#c4b8a0',4);
  ribbon(batch,geo,[xy(0,-27.3),[-6234.5,3301.9],[-6236,3304]],5.5,'#c9bda9',.04);
  ribbon(batch,geo,[[-6241.7,3291.1],[-6251,3281.8],[-6259.8,3281.5],[-6270,3291.8]],2.6,'#ad9f89',.03);
  ribbon(batch,geo,[[-6226.3,3314.2],[-6222.6,3310.4],[-6215.6,3303.6]],2.4,'#b3a78e',.02);
  for(const [a,b] of [[edge[0],edge[1]],[edge[1],edge[2]],[edge[2],edge[3]]]){
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const frame=localFrame(a,Math.atan2(b[1]-a[1],b[0]-a[0]));
    for(let start=0;start<len;start+=1.55){
      const size=Math.min(1.55,len-start);
      const ring=rect(frame,start+size*.5,0,size,.54);
      const level=paving(geo,...frame(start+size*.5,0));
      prism(batch,ring,level-.58,level+.54,granite,lime,13);
    }
  }
}

const gateXY=(u,v)=>estateCourt(u,v-51);
export const haitianGatewayRoof=rect(gateXY,0,0,8.52,4.76);

export function buildHaitianGateway(batch,geo,obstacles) {
  const xy=gateXY;
  const base=Math.max(...rect(xy,0,0,6.6,3.8).map(([x,z])=>paving(geo,x,z)));
  const eave=base+3.68;
  ribbon(batch,geo,[xy(0,-3.3),xy(0,0),xy(0,6.8),xy(0,15),xy(0,27)],3.25,'#c7baa5');
  for(const side of [-1,1]){
    const pier=rect(xy,side*2.7,0,1.9,3.44);
    const low=Math.min(...pier.map(p=>groundY(geo,...p)))-.25;
    prism(batch,pier,low,base+2.86,granite,granite,13);
    const trim=rect(xy,side*1.82,-.44,.36,2.95);
    prism(batch,trim,base-.12,eave,brick,brick);
    prism(batch,rect(xy,side*2.69,-1.757,1.15,.095),base+.91,base+2.58,lime,lime);
    const screen=rect(xy,side*2.69,-1.817,.91,.08);
    prism(batch,screen,base+1.02,base+2.49,'#675d51','#675d51');
    for(let j=0;j<5;j++){
      const u=side*2.69+(j-2)*.16;
      prism(batch,rect(xy,u,-1.88,.037,.07),base+1.06,base+2.45,lime,lime);
    }
    for(let j=0;j<6;j++){
      const y=base+1.15+j*.24;
      prism(batch,rect(xy,side*2.69,-1.89,.83,.078),y,y+.037,lime,lime);
    }
    for(let j=0;j<3;j++)
      prism(batch,rect(xy,side*2.05,-1.25,1.04+j*.16,.52+j*.10),eave-.45+j*.13,eave-.32+j*.13,brick,lime);
    obstacles.add(pier,eave);
  }
  prism(batch,rect(xy,0,0,7.36,3.57),base+2.83,eave,'#968675','#b09978');
  prism(batch,rect(xy,0,-1.84,2.46,.12),base+3.03,base+3.50,'#594337','#594337');
  sweptRoof(batch,xy,0,0,8.52,4.76,eave,1.18,'#807b6b',lime,.66);
  sweptRoof(batch,xy,0,-.08,5.75,2.8,eave+1.08,.96,'#87806d',lime,.57);

  // The axis opens into the broader forecourt only after the entrance.
  const court=[[-2.2,-44],[2.2,-44],[2.5,-28],[10.5,-22],[10.5,-16],[-10.5,-16],[-10.5,-22],[-2.5,-28]]
    .map(p=>estateCourt(...p));
  paveFootprint(batch,court,(x,z)=>paving(geo,x,z)+.098,'#bdae97',3);
  for(const side of [-1,1]){
    const bed=rect(estateCourt,side*3.3,-32,1.16,6.5);
    paveFootprint(batch,bed,(x,z)=>paving(geo,x,z)+.22,'#64724d',3);
  }
  // An overhead roof envelope allows camera/aircraft clearance checks.
  obstacles.add(haitianGatewayRoof,eave+2.04);
}
