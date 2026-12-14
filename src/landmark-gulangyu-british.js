import { groundY, litSurface, prism } from './scenery-mesh.js';
import { foundation, localFrame, paveFootprint, rect, up } from './landmark-forms.js';
import { consularResidenceFootprint as footprint, consularResidenceXY as xy } from './gulangyu-british-layout.js';
import { stairFlight } from './landmark-gulangyu.js';

const ivory='#e0dbca', trim='#ebe1c9', green='#354a42', granite='#9d9180';
const outline=[[.35,2.4],[.35,18.45],[17.58,18.45],[17.58,28.35],[32.5,28.35],[32.5,2.4]];
const world = points => points.map(p=>xy(...p));

function segmentFrame(a,b) {
  return localFrame(a,Math.atan2(b[1]-a[1],b[0]-a[0]));
}

function cornice(batch,a,b,y,width,height,color) {
  const frame=segmentFrame(a,b),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  prism(batch,rect(frame,len*.5,0,len+.16,width),y,y+height,color,color);
}

function glazedBay(batch,frame,u,z,y,w,h,opening=false,outside=-1) {
  const cap=opening ? .48 : .19;
  const at=(du,h)=>up(frame(u+du,z),y+h);
  const arc=Array.from({length:9},(_,i)=>{
    const t=i/8;
    return at(w*(t-.5),h-cap+cap*Math.sin(Math.PI*t));
  });
  const door=opening?'#b9aa78':green;
  const pane=[at(-w/2,0),...arc,at(w/2,0)];
  batch.face(outside>0?pane.toReversed():pane,door,litSurface.glass);
  for(const dx of [-w*.49,0,w*.49]){
    const x=u+dx;
    prism(batch,rect(frame,x,z,.084,.085),y,y+h-cap,green,green);
  }
  prism(batch,rect(frame,u,z,w,.09),y+h*.61,y+h*.61+.075,green,green);
}

function veranda(batch,a,b,floor,ceiling,bays,facing,entry=-1) {
  const frame=segmentFrame(a,b),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const span=len/bays, plinth=floor+.77, spring=ceiling-1.10;
  const balcony=[a,b,frame(len,2.035*facing),frame(0,2.035*facing)];
  prism(batch,balcony,floor-.13,floor,ivory,'#a88570');
  for(let i=0;i<bays;i++) {
    const start=i*span, finish=(i+1)*span, middle=(start+finish)/2;
    const inset=.28, width=span-inset*2, depth=.22;
    prism(batch,rect(frame,start,0,.46,.54),floor-.05,ceiling,ivory,trim);
    prism(batch,rect(frame,start,0,.59,.63),spring-.14,spring,trim,trim);
    if(i!==entry){
      prism(batch,rect(frame,middle,0,width,depth),floor-.03,floor+.12,ivory,trim);
      prism(batch,rect(frame,middle,0,width,depth),plinth-.09,plinth,trim,trim);
      for(let j=1;j<=6;j++){
        const u=start+inset+width*j/7;
        prism(batch,rect(frame,u,0,.093,.13),floor+.09,plinth-.08,green,green);
      }
    }
    const arch=Array.from({length:9},(_,j)=>{
      const t=j/8;
      return [start+inset+width*t,spring+.58*Math.sin(Math.PI*t)];
    });
    for(let j=1;j<arch.length;j++){
      const [x,y]=arch[j-1],[xx,yy]=arch[j];
      for(const side of [-.095,.095]){
        const face=[up(frame(x,side),y),up(frame(x,side),ceiling),up(frame(xx,side),ceiling),up(frame(xx,side),yy)];
        batch.face(side<0?face:face.toReversed(),ivory);
      }
      batch.face([up(frame(x,-.10),y),up(frame(xx,-.10),yy),
        up(frame(xx,.10),yy),up(frame(x,.10),y)],trim);
      const n=-facing*.117;
      batch.face([up(frame(x,n),y),up(frame(x,n),y+.115),
        up(frame(xx,n),yy+.115),up(frame(xx,n),yy)],trim);
    }
    glazedBay(batch,frame,middle,1.96*facing,floor+.09,Math.min(1.63,width*.69),
      ceiling-floor-.62,i===entry || i%4===0,-facing);
  }
  prism(batch,rect(frame,len,0,.46,.55),floor-.05,ceiling,ivory,trim);
  cornice(batch,a,b,ceiling-.023,.65,.24,ivory);
  cornice(batch,a,b,ceiling+.24,.73,.11,trim);
}

function roof(batch,eave,obstacles) {
  const roots=outline.map(p=>up(xy(...p),eave));
  const ridges=[[8.15,10.1],[24.5,10.1],[24.5,21.4]].map(p=>up(xy(...p),eave+2.75));
  const verts=[...roots,...ridges];
  const planes=[[5,0,6,7],[0,1,6],[1,2,7,6],[2,3,8,7],[3,4,8],[4,5,7,8]];
  for(const indices of planes){
    const face=indices.map(i=>verts[i]);
    batch.top(face,'#ad6447',5,0,face.map(([x,y,z])=>[.6*x+.8*z,(y-eave)*1.6]));
  }
  for(const [u,v] of [[10.8,11.9],[25,23.2]]) {
    const p=xy(u,v),frame=localFrame(p,Math.atan2(30,18));
    prism(batch,rect(frame,0,0,.78,.62),eave+1.1,eave+3.62,'#d7cdb5',trim);
    const cap=rect(frame,0,0,.95,.8);
    prism(batch,cap,eave+3.58,eave+3.73,'#c7b9a3','#998b76');
    obstacles.add(cap,eave+3.73);
  }
}

export function buildBritishResidence(batch,geo,obstacles) {
  const base=Math.max(...footprint.map(p=>groundY(geo,...p)))+.21;
  const floor=base+2.45, ceiling=floor+4.4;
  foundation(batch,geo,footprint,base,granite,'#aa9c87');
  prism(batch,footprint,base-.12,floor,ivory,ivory);
  prism(batch,footprint,base+.02,base+.57,granite,granite,13);
  prism(batch,footprint,floor-.18,floor-.04,'#b3a493',trim);
  const inset=world([[.16,2.23],[.16,18.68],[17.2,18.77],[17.2,28.63],[32.78,28.63],[32.78,2.23]]);
  prism(batch,inset,floor-.035,ceiling+.15,ivory,ivory);
  const terraces=[world([[0,0],[35,0],[35,2.37],[0,2.37]]),
    world([[32.63,2.37],[35,2.37],[35,28.73],[32.63,28.73]])];
  for(const pad of terraces)prism(batch,pad,ceiling+.12,ceiling+.35,trim,'#adad9f');
  veranda(batch,xy(.25,.23),xy(34.85,.23),floor,ceiling,10,-1);
  veranda(batch,xy(34.85,.23),xy(34.85,28.53),floor,ceiling,7,-1,3);
  const end=segmentFrame(xy(0,2.6),xy(0,18.65));
  for(const u of [4.1,11.9]){
    glazedBay(batch,end,u,-.065,base+.70,1.36,1.07,false);
    glazedBay(batch,end,u,-.065,floor+.48,1.25,2.79,false);
  }
  const seaWall=segmentFrame(xy(35,0),xy(35,28.7));
  for(let u=1.65;u<28;u+=3.57)glazedBay(batch,seaWall,u,.045,base+.79,.82,.57,false,1);
  roof(batch,ceiling+.29,obstacles);
  // The counted courtyard is outside the south veranda, below the granite base.
  const approach=world([[1.1,-3.45],[33.5,-3.45],[35.8,-1.7],[35.8,.0],[.8,0]]);
  paveFootprint(batch,approach,(x,z)=>groundY(geo,x,z)+.12,'#b3a68a',4,22);
  const lawn=world([[39,.6],[45,-.4],[52,2.4],[55,7.3],[56,13.3],[54,20.3],[49,25.5],[39.5,26.8]]);
  const yardY=(x,z)=>groundY(geo,x,z)+.18;
  paveFootprint(batch,lawn,yardY,'#78854c',4,14);
  const landing=rect(xy,36.15,14.4,2.35,3.8);
  prism(batch,landing,floor-.31,floor,ivory,'#ccbda5');
  for(const sign of [-1,1]){
    const top=xy(36.65,14.4+sign*1.05), foot=xy(40.9,14.4+sign*5.25);
    stairFlight(batch,top,floor,foot,yardY(...foot),1.85,.39,ivory,true,yardY,obstacles);
  }
  for(let i=1;i<lawn.length-1;i++){
    const a=lawn[i],b=lawn[i+1],frame=segmentFrame(a,b),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const wall=rect(frame,len*.5,0,len,.38);
    for(let j=0;j<4;j++){
      const p=wall[j],q=wall[(j+1)%4],y=yardY(...p),top=yardY(...q);
      batch.face([up(p,y-.34),up(p,y+.19),up(q,top+.19),up(q,top-.34)],granite,13);
    }
    batch.top(wall.map(p=>up(p,yardY(...p)+.22)),trim);
    for(let u=.25;u<len;u+=.65){
      const p=frame(u,0), y=yardY(...p);
      prism(batch,rect(frame,u,0,.15,.25),y+.18,y+.8,ivory,ivory);
    }
    const cap=rect(frame,len*.5,0,len,.31);
    batch.top(cap.map(p=>up(p,yardY(...p)+.84)),trim);
  }
  obstacles.add(footprint,ceiling+3.04);
}
