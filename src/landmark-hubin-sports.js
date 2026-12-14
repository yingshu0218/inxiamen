import { cylinder, groundY, litSurface, prism, TAU } from './scenery-mesh.js';
import { localFrame, rect, up } from './landmark-forms.js';
import { pathTube } from './landmark-haicang.js';
import { drawLandmarkPart, landmarkTier } from './landmark-detail.js';
import { plan } from './hubin-layout.js';
import { outdoorFootball, southCourts } from './sports/city-center-layout.js';
import { buildCitySportsTennis, stadiumEntryPaths, stadiumScoreboard, stadiumSteps } from './sports/city-center-geometry.js';

const chalk='#e1e2cf';
function fieldFrame(ring){
  const center=ring.reduce(([x,z],p)=>[x+p[0]/ring.length,z+p[1]/ring.length],[0,0]);
  const edges=ring.map((p,i)=>{const q=ring[(i+1)%ring.length];return [q[0]-p[0],q[1]-p[1]];});
  const across=edges.reduce((a,b)=>Math.hypot(...a)<Math.hypot(...b)?a:b);
  const angle=Math.atan2(across[1],across[0])+(across[0]<0?Math.PI:0);
  return {xy:localFrame(center,angle),width:Math.hypot(...across),length:Math.max(...edges.map(e=>Math.hypot(...e)))};
}
function stripe(batch,xy,u,v,w,d,y,color=chalk){
  batch.top(rect(xy,u,v,w,d).map(pt=>up(pt,y)),color);
}
function paintedArc(batch,xy,u,v,r,thickness,y,start=0,end=TAU){
  const steps=Math.ceil(36*(end-start)/TAU);
  const p=(a,d)=>up(xy(u+d*Math.cos(a),v+d*Math.sin(a)),y);
  for(let i=0;i<steps;i++){
    const a=start+(end-start)*i/steps,b=start+(end-start)*(i+1)/steps;
    batch.top([p(a,r),p(b,r),p(b,r+thickness),p(a,r+thickness)],chalk);
  }
}
function football(batch,ring,y,stadiumField=false){
  const {xy,width,length}=fieldFrame(ring), w=Math.min(68,width-2), d=Math.min(105,length-2.5);
  const grassWidth=stadiumField?w+.35:width, grassLength=stadiumField?d+.35:length;
  for(let i=0;i<12;i++)stripe(batch,xy,0,-grassLength/2+grassLength*(i+.5)/12,grassWidth,grassLength/12+.015,y,
    i%2?'#71905e':'#7c9765');
  const ink=y+.039;
  for(const side of [-1,1]){
    stripe(batch,xy,w*side/2,0,.19,d,ink);
    stripe(batch,xy,0,side*d/2,w,.19,ink);
    for(const [boxWidth,depth] of [[40.3,16.5],[18.32,5.5]]){
      for(const end of [-1,1])stripe(batch,xy,end*boxWidth/2,side*(d/2-depth/2),.18,depth,ink);
      stripe(batch,xy,0,side*(d/2-depth),boxWidth,.18,ink);
    }
    const goal=(u,v,h)=>up(xy(u,side*(d/2+v)),y+h);
    pathTube(batch,[goal(-3.66,0,.06),goal(-3.66,0,2.44),goal(3.66,0,2.44),goal(3.66,0,.06)],.091,chalk,5);
    for(const u of [-3.66,3.66]) pathTube(batch,[goal(u,0,2.44),goal(u,1.6,2.24),goal(u,2.2,.04)],.065,chalk,4);
    pathTube(batch,[goal(-3.66,1.6,2.24),goal(3.66,1.6,2.24)],.065,chalk,4);
  }
  stripe(batch,xy,0,0,w,.19,ink);
  paintedArc(batch,xy,0,0,9.15,.19,ink);
}

function basketball(batch,ring,y,blue){
  const {xy,width,length}=fieldFrame(ring), w=Math.min(15,width-1.8), d=Math.min(28,length-2.8);
  stripe(batch,xy,0,0,width,length,y,blue?'#627886':'#a36d5f');
  stripe(batch,xy,0,0,w,d,y+.025,blue?'#536f81':'#6d8974');
  const ink=y+.067;
  for(const sign of [-1,1]){
    stripe(batch,xy,sign*w*.5,0,.13,d,ink);
    stripe(batch,xy,0,sign*d*.5,w,.13,ink);
    stripe(batch,xy,0,sign*(d*.5-2.87),4.84,5.72,y+.046,'#8b9d85');
    paintedArc(batch,xy,0,sign*(d*.5-1.58),6.55,.14,ink,sign>0?Math.PI:0,sign>0?TAU:Math.PI);
    const [x,z]=xy(0,sign*(d/2+.8));
    cylinder(batch,x,z,y,y+3.25,.11,.1,'#77958b',6);
    prism(batch,rect(xy,0,sign*(d/2-.60),1.7,.11),y+2.76,y+3.75,'#d2d7cb','#c0c5bb');
  }
  stripe(batch,xy,0,0,w,.14,ink);
  paintedArc(batch,xy,0,0,1.74,.14,ink);
}

// Use the mapped stadium rim and the pitch's own bearing. A radial section
// meets both the oval building and the straight sides of a 400 m running track.
function stadium(batch,geo,lights,obstacles,register){
  const {xy}=fieldFrame(plan.pitch), [cx,cz]=xy(0,0), h=groundY(geo,cx,cz)+.27;
  const tier=landmarkTier(batch), sectors=96, straight=42.195, rows=tier===2?18:tier===1?10:4;
  const green=['#477e76','#3d736e','#4b857c'];
  const sections=[];
  for(let i=0;i<=sectors;i++){
    const theta=i*TAU/sectors, co=Math.cos(theta), si=Math.sin(theta);
    const p=xy(co,si), dx=p[0]-cx, dz=p[1]-cz;
    let outer=Infinity;
    for(let j=0;j<plan.stadium.length;j++){
      const a=plan.stadium[j], b=plan.stadium[(j+1)%plan.stadium.length];
      const ux=b[0]-a[0], uz=b[1]-a[1], det=dx*uz-dz*ux;
      if(Math.abs(det)<1e-6)continue;
      const s=((a[0]-cx)*uz-(a[1]-cz)*ux)/det, t=((a[0]-cx)*dz-(a[1]-cz)*dx)/det;
      if(s>0 && t>=0 && t<=1)outer=Math.min(outer,s);
    }
    const track=r=>{
      const wall=r/Math.max(.00001,Math.abs(co));
      return Math.abs(wall*si)<=straight?wall:straight*Math.abs(si)+Math.sqrt(Math.max(0,r*r-straight*straight*co*co));
    };
    sections.push({outer,track,dx,dz,pt:(r,y)=>[cx+dx*r,h+y,cz+dz*r]});
  }
  prism(batch,plan.stadium,h-1.15,h,'#aaa798','#b9b29f');
  for(let i=0;i<sectors;i++){
    const l=sections[i], r=sections[i+1];
    const panel=(ra,rb,ya,yb,color,style=0)=>{
      batch.top([l.pt(ra(l),ya),r.pt(ra(r),ya),r.pt(rb(r),yb),l.pt(rb(l),yb)],color,style);
    };
    const turf=k=>k.track(36.5), trackEnd=k=>k.track(46.43);
    batch.top([[cx,h+.08,cz],l.pt(turf(l),.08),r.pt(turf(r),.08)],'#7c975e');
    panel(turf,trackEnd,.13,.13,'#ac6154');
    panel(trackEnd,k=>k.track(48.7),.125,.125,'#628473');
    for(let lane=0;lane<=8;lane+=tier?1:4){
      const radius=36.50+1.22*lane;
      panel(k=>k.track(radius),k=>k.track(radius+.105),.153,.153,'#e4c8a9');
    }
    const seat=(k,f)=>k.track(48.7)+(k.outer-7.3-k.track(48.7))*f;
    const aisle=i%6===0, tunnel=i%12===3;
    const theta=(i+.5)*TAU/sectors, c=Math.cos(theta);
    const westSeats=c<-.78;
    const orange=Math.abs(Math.sin(theta))>.135?'#b47f45':'#914e47';
    for(let j=0;j<rows;j++){
      const a=j/rows,b=(j+1)/rows, y=.94+9.5*a, tread=y+.18, next=.94+9.5*b;
      const color=aisle?'#b4b1a0':tunnel&&a<.32?'#62695f':westSeats?orange:green[(j>>1)%3];
      panel(k=>seat(k,a),k=>seat(k,b),y,tread,color);
      const q=[l.pt(seat(l,b),tread),r.pt(seat(r,b),tread),r.pt(seat(r,b),next),l.pt(seat(l,b),next)];
      batch.face(q,aisle?'#ada99a':color);
    }
    panel(k=>seat(k,1),k=>k.outer-3.4,10.44,10.5,'#c5c3b3');
    panel(k=>k.outer-3.4,k=>k.outer+.8,4.7,4.8,'#c7c1af',litSurface.paleStone);
    for(const [offset,bottom,top,color,style] of [
      [5,.09,4.74,'#b6b7a9',litSurface.shopfront],
      [-.8,4.42,5.08,'#d0cec0',litSurface.paleStone],
      [2.4,5.08,10.5,'#bdc0b3',litSurface.studioRibbon],
    ]){
      batch.face([l.pt(l.outer-offset,bottom),l.pt(l.outer-offset,top),
        r.pt(r.outer-offset,top),r.pt(r.outer-offset,bottom)],color,style,.48);
    }
    const atGrade=(k,pad)=>{
      const p=k.pt(k.outer+pad,0);
      return [p[0],groundY(geo,p[0],p[2])+.055,p[2]];
    };
    batch.top([atGrade(l,-.5),atGrade(r,-.5),atGrade(r,11.3),atGrade(l,11.3)],'#b7af9e');
    batch.top([atGrade(l,11.3),atGrade(r,11.3),atGrade(r,13.7),atGrade(l,13.7)],'#965e58');
    if(i%4===0){
      const [x,,z]=l.pt(l.outer-.15,0), support=localFrame([x,z],Math.atan2(l.dz,l.dx));
      prism(batch,rect(support,0,0,1.08,1.67),groundY(geo,x,z)-.35,h+4.71,'#bfbfb0');
    }
    if(i%8===4)stadiumSteps(batch,geo,l,h,tier>0);
    // Two scalloped banks of white tensile roofs, with the goal ends open to the sky.
    if(Math.abs(c)<.54)continue;
    const peak=s=>Math.abs((s%4)-2)/2;
    const inner=(k,j)=>k.pt(seat(k,.38)+.7*peak(j),14.35+1.10*peak(j));
    const outer=(k,j)=>k.pt(k.outer-1.15,14.95+.83*peak(j));
    const ridge=(k,j)=>k.pt(seat(k,.77),16.45+4.33*(1-peak(j)));
    const li=inner(l,i), ri=inner(r,i+1), lo=outer(l,i), ro=outer(r,i+1);
    const a=ridge(l,i),b=ridge(r,i+1);
    batch.top([li,ri,b],'#e8e5d4',litSurface.paleStone); batch.top([li,b,a],'#dcdccc',litSurface.paleStone);
    batch.top([a,b,ro],'#e8e5d5',litSurface.paleStone); batch.top([a,ro,lo],'#d5d7c9',litSurface.paleStone);
    batch.face([li,ri,[ri[0],ri[1]-.44,ri[2]],[li[0],li[1]-.44,li[2]]],'#a8b8b1');
    if(i%4===2){
      const toe=l.pt(l.outer-4.2,9.5);
      pathTube(batch,[toe,a],.24,'#b7bcb4',6);
      pathTube(batch,[toe,li],.18,'#b7bcb4',5);
      if(register)lights.add(li[0],li[1]-.46,li[2],'#f1e5c4',1.05);
    }
    if(register)obstacles.add([li,ri,ro,lo].map(v=>[v[0],v[2]]),h+21);
  }
  const inside=sections.slice(0,-1).map(k=>{const p=k.pt(k.track(48.7),0);return [p[0],p[2]];});
  if(register)obstacles.add(plan.stadium,h+10.5,[inside]);
  football(batch,plan.pitch,h+.21,true);
  stadiumScoreboard(batch,xy,h,obstacles,register);
}

export function buildHubinSports(batch,geo,lights,obstacles,signs=[]){
  drawLandmarkPart(batch,'体育场', (part,register)=>stadium(part,geo,lights,obstacles,register),2.1);
  drawLandmarkPart(batch,'网球馆与室外网球场',(part,register)=>
    buildCitySportsTennis(part,geo,obstacles,signs,landmarkTier(part),register),1.75);
  drawLandmarkPart(batch,'户外足球场与南侧球场',(part,register)=>{
    const turf=Math.max(...outdoorFootball.map(p=>groundY(geo,...p)))+.16;
    prism(part,outdoorFootball,turf-1.6,turf,'#8e9984','#748a65');
    football(part,outdoorFootball,turf+.04);
    const openGrass=Math.max(...plan.training.map(p=>groundY(geo,...p)))+.11;
    prism(part,plan.training,openGrass-.6,openGrass,'#8e9984','#77865f');
    for(const ring of southCourts){
      const h=Math.max(...ring.map(p=>groundY(geo,...p)))+.17;
      const x=ring.reduce((sum,p)=>sum+p[0],0)/ring.length;
      basketball(part,ring,h,x> -2150);
    }
    stadiumEntryPaths(part,geo,signs,register);
  },1.6);
}
