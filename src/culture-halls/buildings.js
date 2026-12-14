import { culturePoint as xy } from '../venue-layout.js';
import { rect, up } from '../landmark-forms.js';
import { groundY, litSurface as mat, mix, prism } from '../scenery-mesh.js';
import { museumDoor, scienceDoor } from './layout.js';

const roof = '#99978d', trim = '#c9cbc2', glass = '#6f8e98', stone = '#bebfba';
export const at=(u,v,y)=>up(xy(u,v),y);
export function box(mesh, a,b,c,d, low,high, wall, cap=wall, style=0, roofStyle=0) {
  prism(mesh,rect(xy,(a+b)/2,(c+d)/2,b-a,d-c),low,high,wall,cap,style,0,0,roofStyle);
}

export const northRoof = (geo) => groundY(geo,...xy(12,-83))+18.6;

function facadePanel(mesh,u,v0,v1,low,high,color,style=0) {
  mesh.face([at(u,v1,low),at(u,v1,high),at(u,v0,high),at(u,v0,low)],color,style,.27,
    [[0,0],[0,high-low],[v1-v0,high-low],[v1-v0,0]]);
}

export function drawNorthShed(mesh,geo,tier,initial,index) {
  const west=-85.5,east=111.4,north=-157.1,south=-7.45;
  const roofY=northRoof(geo);
  // A single continuous factory roof spans the two cultural institutions.
  box(mesh,west,east,north,south,roofY-.65,roofY,trim,roof,mat.railEave,mat.studioRoof);
  box(mesh,west+.28,east-.28,north+.29,south-.29,roofY,roofY+.27,'#aaa99d',null);
  const mid=17.8;
  const section=t=>roofY+.65+1.36*Math.sin(Math.PI*t);
  for(let i=0;i<6;i++) {
    const t=i/6,r=(i+1)/6;
    mesh.top([at(mid+5.4*t,north+2,section(t)),at(mid+5.4*r,north+2,section(r)),
      at(mid+5.4*r,south-2,section(r)),at(mid+5.4*t,south-2,section(t))],'#95a7a9',mat.railGlass);
  }
  for(const end of [north,south]) {
    const floor=groundY(geo,...xy(0,end));
    const direction=end===north?-1:1;
    const a=end-.16,b=end+.16;
    box(mesh,west,east,a,b,floor-3,floor+5.75,'#879d9c',null,mat.railGlass);
    box(mesh,west,east,a,b,floor+5.75,roofY-.64,stone,null,mat.studioRibbon);
    if(tier) for(let u=west+3.5;u<east;u+=6.5)
      box(mesh,u,u+.19,a-.13,b+.13,floor+.15,roofY-.6,'#acb0a7');
    if(end===north && tier) for(let u=west+9;u<east-10;u+=13)
      box(mesh,u-1.6,u+1.6,Math.min(end,end+1.4*direction),Math.max(end,end+1.4*direction),floor+4.9,floor+5.2,trim);
  }
  for(const [u,v,w,d] of [[-72,-135,3,2],[-66,-99,3,2],[-71,-40,4,2],[-51,-131,4,2],
    [-44,-38,4,4],[-31,-80,2.6,3],[35,-119,5,4],[47,-138,7,3],[59,-82,4,2],
    [68,-55,8,2.4],[83,-104,3,3],[99,-87,4,3],[69,-21,6,4],[92,-25,3,3]]) {
    box(mesh,u-w/2,u+w/2,v-d/2,v+d/2,roofY,roofY+(w>6?1.5:.68),'#83857c','#b2b1a5',mat.ribbedReturn);
  }
  if(tier) {
    for(let v=north+6;v<south-6;v+=5.8)
      box(mesh,mid-.08,mid+5.48,v-.08,v+.08,roofY+.33,roofY+.56,'#afb7b2');
    for(let u=west+6;u<east-5;u+=12)
      box(mesh,u,u+.13,north+1,south-1,roofY+.003,roofY+.035,'#aaa599');
  }
  if(initial) {
    index.add(rect(xy,(west+east)/2,(north+south)/2,east-west,south-north),roofY+1.5);
    index.add(rect(xy,mid+2.7,(north+south)/2,5.4,south-north-4),roofY+2.02);
  }
}

function doorGlass(mesh,u,c,floor,width,height,tier) {
  facadePanel(mesh,u,c-width/2,c+width/2,floor+.03,floor+height,glass,mat.railGlass);
  if(tier) for(let v=c-width/2;v<c+width/2;v+=1.55)
    box(mesh,u-.14,u+.14,v-.045,v+.045,floor+.03,floor+height,'#d7d9d3');
}

export function drawScience(mesh,geo,tier,initial,signs) {
  const [u,v]=scienceDoor, floor=groundY(geo,...xy(u-1,v))+.17,y=northRoof(geo)-.64;
  const threshold=u+2.65;
  const a=v-7.5,b=v+7.5;
  for(const [a0,b0] of [[-157.1,a],[b,-7.45]])
    facadePanel(mesh,u,a0,b0,floor-1.9,y,'#b7b9b8',mat.paleStone);
  facadePanel(mesh,u,a,b,floor+7.3,y,'#c7c9c7',mat.paleStone);
  doorGlass(mesh,threshold,v,floor,14.2,5.6,tier);
  mesh.top([at(u,a,floor+7.3),at(u,b,floor+7.3),
    at(threshold,b,floor+5.5),at(threshold,a,floor+5.5)],'#a5a9a8');
  for(const w of [a,b])mesh.face([at(u,w,floor),at(u,w,floor+7.3),
    at(threshold,w,floor+5.5),at(threshold,w,floor)],'#b6b8b8');
  if(tier) {
    for(let h=floor+.55;h<y-1;h+=1.18) {
      facadePanel(mesh,u-.025,b,-7.6,h,h+.025,'#909999');
      facadePanel(mesh,u-.025,-156.9,a,h,h+.025,'#909999');
    }
    for (const [j,line] of [
      [[0,.1],[.6,.6],[1.3,-.05],[1.9,.45],[2.5,.4],[3,.08]],
      [[0,0],[.45,.31],[1.1,.42],[1.5,-.05],[2.1,.04]],
    ].entries()) for(let r=0;r<3;r++) {
      const row=floor+3.6+j*1.35+r*2.7, along=v+10+r*4.4;
      for(let i=1;i<line.length;i++) {
        const [p0,y0]=line[i-1],[p1,y1]=line[i];
        mesh.face([at(u-.035,along+p0,row+y0),at(u-.035,along+p1,row+y1),
          at(u-.035,along+p1,row+y1+.038),at(u-.035,along+p0,row+y0+.038)],'#7f8788');
      }
    }
  }
  const plinthV=v+13.8, base=groundY(geo,...xy(u-6,plinthV));
  box(mesh,u-7.5,u-5.8,plinthV-3.1,plinthV+3.1,base+.05,base+1.22,'#616961','#737c70');
  if(initial)signs.push({label:'厦门科技馆',a:xy(u-7.53,plinthV-2.7),b:xy(u-7.53,plinthV+2.7),
    y:base+.39,height:.61,ink:'#e8d39a'});
}

export function drawMuseum(mesh,geo,tier,initial,index,signs) {
  const [u,v]=museumDoor,y=northRoof(geo)-.64, floor=groundY(geo,...xy(u+1,v))+.17;
  const width=15.4, outer=u+3.15;
  facadePanel(mesh,u,-157.1,-7.45,floor+13.6,y,'#b7bcb8',mat.paleStone);
  facadePanel(mesh,u,-157.1,-7.45,floor+7.6,floor+13.6,'#829697',mat.railGlass);
  facadePanel(mesh,u,-157.1,v-width/2,floor-2,floor+7.6,'#80969a',mat.railGlass);
  facadePanel(mesh,u,v+width/2,-7.45,floor-2,floor+7.6,'#80969a',mat.railGlass);
  doorGlass(mesh,u+.06,v,floor,width,6.45,tier);
  if(tier) {
    for(let j=0;j<28;j++) {
      const a=mix(-156,-8,j/27);
      const low=Math.abs(a-v)<width/2 ? floor+7.55 : floor+.1;
      box(mesh,u-.06,u+.16,a-.045,a+.045,low,floor+13.6,'#c0c6c1');
    }
    for(let h=floor+.9;h<floor+13.5;h+=1.15) {
      if(h>=floor+7.6)facadePanel(mesh,u+.125,-157.1,-7.45,h,h+.085,'#c2cac8');
      else for(const [a,b] of [[-157.1,v-width/2],[v+width/2,-7.45]])
        facadePanel(mesh,u+.125,a,b,h,h+.085,'#c2cac8');
    }
  }
  // Slim high steel sunshade with the visible diagonal supports in front of
  // the glass wall. The lower projecting gate remains separately legible.
  box(mesh,u-.18,u+4.0,-144,-19,floor+12.9,floor+13.14,'#848f8b','#afb7b0',mat.railEave);
  if(tier)for(let q=-142;q<-19;q+=7.2) {
    mesh.face([at(u,q,floor+11.1),at(u,q,floor+11.26),
      at(u+3.89,q,floor+13.13),at(u+3.89,q,floor+12.96)],'#8b9791');
  }
  const cover='#a6aeac';
  box(mesh,u-.25,outer,v-10.6,v+10.6,floor+6.6,floor+6.84,cover,'#b4bbb5');
  for(const q of [-9,-3,3,9]) {
    mesh.face([at(u+.1,v+q,floor+6.6),at(outer,v+q,floor+6.6),at(u+.1,v+q,floor+5.9)],cover);
  }
  box(mesh,u+2.4,outer+.2,v-5.1,v-4.68,floor,floor+5.4,'#c7ccc7');
  box(mesh,u+2.4,outer+.2,v+4.68,v+5.1,floor,floor+5.4,'#c7ccc7');
  box(mesh,u+2.4,outer+.2,v-5.1,v+5.1,floor+4.94,floor+5.4,'#c7ccc7');
  if(initial) {
    index.add(rect(xy,u+1.45,v,3.4,21.2),floor+6.84);
    // The sign atlas runs left to right as seen from the east forecourt.
    signs.push({label:'厦门市博物馆',a:xy(u+.15,-84),b:xy(u+.15,-98),y:floor+7.72,height:1.3,ink:'#eae4d7'});
  }
}
