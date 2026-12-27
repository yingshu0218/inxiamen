import {Group,LOD} from 'three';
import {MeshBatch,prism} from './scenery-mesh.js';
import {localFrame,rect,up} from './landmark-forms.js';
import {pathTube} from './landmark-haicang.js';
import {buildHaitian} from './coast/haitian.js';
import {portSections,bayQuays} from './dongdu-port-layout.js';
import {shipCrane,grabCrane} from './coast/port-cranes.js';
import {paint,terminalYard} from './coast/port-yard.js';
import {quaySlab} from './coast/terminal-surfaces.js';
import {freight} from './coast/cargo.js';

function apron(batch,section,geo,axis) {
  const {length,depth,point} = section;
  const count = Math.ceil(length/(depth<40?5:10));
  const spans=[-2,4,10,18,28,35];
  for(let r=47;r<depth-3;r+=12)spans.push(r);
  spans.push(depth);
  const heights=Array.from({length:count+1},(_,i)=>spans.map(r=>{
    const pos=point(length*i/count,r);
    return Math.max(3.72,geo.roadTerrainAt(...pos)+.8,geo.heightAt(...pos)+.8);
  }));
  const vertex=(i,j)=>up(point(length*i/count,spans[j]),heights[i][j]);
  for(let i=0;i<count;i++){
    const a=vertex(i,0),b=vertex(i+1,0);
    batch.face([a,[a[0],-1.2,a[2]],[b[0],-1.2,b[2]],b],'#646d6a');
    for(let j=0;j<spans.length-1;j++){
      const c=vertex(i,j),d=vertex(i+1,j),e=vertex(i+1,j+1),f=vertex(i,j+1);
      const tint=spans[j]<4?'#b4ad9d':spans[j]<35?'#99978e':'#9f9d91';
      const uv=(m,n)=>[length*m/count,spans[n]];
      const u=uv(i,j),v=uv(i+1,j),w=uv(i+1,j+1),x=uv(i,j+1);
      batch.top([c,d,e],tint,quaySlab,0,[u,v,w]);
      batch.top([c,e,f],tint,quaySlab,0,[u,w,x]);
    }
    for(const k of [0,count])if(i===(k?count-1:0)){
      for(let j=0;j<spans.length-1;j++){
        const p=vertex(k,j),q=vertex(k,j+1);
        const side=[p,[p[0],-1.2,p[2]],[q[0],-1.2,q[2]],q];
        batch.face(k?side:side.reverse(),'#74776e');
      }
    }
  }
  // Buildings and cranes follow the true straight rail axis. Convert their
  // station to the mitred surface before looking up the exact triangle.
  const skew=s=>{
    const [x,z]=point(s,1);
    return (x-section.start[0])*section.dx+(z-section.start[1])*section.dz-s;
  };
  const left=skew(0),right=skew(length);
  return (along,r)=>{
    if(r>depth)return geo.roadTerrainAt(...axis(along,r))+.15;
    const s=(along-left*r)*length/(length+(right-left)*r);
    const u=Math.min(count-.00001,Math.max(0,s*count/length)),i=Math.floor(u),t=u-i;
    let j=0;
    while(j<spans.length-2 && r>spans[j+1]) j++;
    const v=Math.max(0,Math.min(1,(r-spans[j])/(spans[j+1]-spans[j])));
    const a=heights[i][j],b=heights[i+1][j],c=heights[i+1][j+1],d=heights[i][j+1];
    return t>=v ? a+(b-a)*t+(c-b)*v : a+(d-a)*v+(c-d)*t;
  };
}

function ship({batch,detail,point},s,length,width,bulk=false){
  const p=(u,v)=>point(s+u,-width*.5-4.2+v);
  const hull=[[-.49,-.35],[-.42,-.5],[.34,-.5],[.45,-.32],[.5,0],[.44,.34],[.34,.5],[-.42,.5],[-.49,.32]];
  const ring=hull.map(([u,v])=>p(u*length,v*width));
  prism(batch,ring,-1.4,2.1,'#854c3d',null);
  prism(batch,ring,2.1,9.2,'#3f5056','#87877c');
  prism(batch,rect(p,-length*.34,0,15,width*.82),9.2,20,'#c7c4ad','#a9b0a5');
  prism(batch,rect(p,-length*.34,0,18,width*.86),20,22.3,'#65838b','#dfd6bf');
  prism(batch,rect(p,-length*.435,0,6,6.7),9.2,22.8,'#965d50','#4a5350');
  for(const side of [-1,1]){
    const stripe=rect(p,-length*.34,side*width*.414,14,.2);
    for(let n=0;n<3;n++){
      prism(detail,stripe,12+n*2.8,12.9+n*2.8,'#556c70','#91a2a5');
    }
    prism(detail,rect(p,-length*.426,side*width*.32,Math.min(5.6,length*.17-16),1.8),10,12,'#bf603c','#e5964f');
  }
  const mast=(u,h,y)=>{
    pathTube(detail,[up(p(u,0),y),up(p(u,0),y+h)],.29,'#d4d4c8',5);
    pathTube(detail,[up(p(u,-3.3),y+h-2),up(p(u,3.3),y+h-2)],.27,'#dbdacf',4);
  };
  mast(-length*.34,8,22.3);
  mast(length*.43,6,9.2);
  const rows=Math.floor((width-4)/2.45), lanes=3*Math.floor(rows/3);
  for(let u=-length*.26+6.5,k=0;u<length*.34-5;u+=13.12,k++){
    if(bulk){
      prism(batch,rect(p,u,0,12,width*.75),9.2,10.4,'#565a55','#998e7d');
      prism(detail,rect(p,u,0,11.1,width*.72),10.4,10.65,'#776f5f',k%3?'#5a5750':'#918774');
    }else for(let j=0;j<lanes;j+=3){
      const v=(j+1.5-lanes/2)*2.45;
      freight(batch,rect(p,u,v,12.2,7.35),9.2,3,2+(k+j*3)%3,paint[(k*4+j)%paint.length]);
    }
  }
}

function vehicleCarrier({batch,point,height},s){
  const p=(u,v)=>point(s+u,v-20.5);
  const ring=[[-89,-9],[-83,-15],[56,-15],[77,-12],[92,-2],[91,3],[72,13],[55,15],[-83,15],[-89,10]]
    .map(([u,v])=>p(u,v));
  prism(batch,ring,-1,4,'#89594b',null);
  prism(batch,ring,4,13,'#546e80','#7b7c73');
  const deck=[[-82,-14],[51,-14],[70,-10],[78,-5],[78,6],[65,12],[53,14],[-82,14]].map(([u,v])=>p(u,v));
  prism(batch,deck,12.9,30.4,'#d1d1c6','#a6aca1');
  prism(batch,rect(p,61,0,13,26),30.4,33.8,'#b9c5c0','#c5c5b9');
  prism(batch,rect(p,62,0,10,28.4),33.8,35.5,'#658188','#d6d7c8');
  prism(batch,rect(p,-59,-6,11,6),30.3,37.3,'#8b6552','#5d6260');
  for(const side of [-1,1]){
    for(const u of [-64,-52,-40,-28,25,37]){
      const panel=rect(p,u,side*14.08,7.1,.28);
      prism(batch,panel,25.5,27.4,'#94a2a1','#a7adaa');
    }
    const rail=rect(p,-9,side*14.12,138,.26);
    prism(batch,rail,16.1,16.7,'#b0bbb9',null);
  }
  // A representative stern-quarter ramp lands on the apron rather than the water.
  batch.top([up(p(-86,11),8.1),up(p(-76,14),8.1),up(p(-86,30),height(s-86,9.5)+.13),
    up(p(-96,29),height(s-96,8.5)+.13)],'#867c60');
}

// Representative berthing states. The last part of the Xiangyu quay is
// exclusively reserved for the animated arrival/departure at berth 16.
const vessels=[
  [[735,198,28]],
  [[193,252,32],[620,182,29]],
  [[195,191,30,true],[428,211,31,true]],
  [[67,108,20,true]],
  [],
  [[208,287,40],[1206,228,33]],
  [[1107,232,35]],
];

export function buildDongduPort(parent,geo,material,lamps,obstacles){
  for(const [index,section] of [...portSections,...bayQuays].entries()){
    const {length,cranes,type,start,dx,dz}=section;
    const batch=new MeshBatch(),detail=new MeshBatch();
    const point=localFrame(start,Math.atan2(dz,dx));
    const height=apron(batch,section,geo,point);
    const site={batch,detail,point,height,index,cranes,bay:index>=portSections.length,lamps,obstacles};
    if(index===0)buildHaitian(batch,detail,geo,obstacles);
    terminalYard(site);
    for(const vessel of vessels[index])ship(site,...vessel);
    if(type==='roro')vehicleCarrier(site,203);
    for(const [i,s] of cranes.entries()){
      const working=vessels[index].some(([u,l])=>s>u-l*.27 && s<u+l*.35);
      if(type==='container')shipCrane(site,s,!working,site.bay || index===1 && i>4,index===1 && s===1095);
      else grabCrane(site,s,!working);
    }
    for(let s=15;s<length-10;s+=23){
      const y=height(s,0);
      prism(detail,rect(point,s,-2.55,2.8,1.37),.52,y-.33,'#394545','#535953');
      const x=s+3;
      prism(detail,rect(point,x,-.4,1.24,.9),height(x,-.4)-.18,height(x,-.4)+.86,'#393d3d','#d7a544');
    }
    const body=batch.finish(parent,material,section.name);
    body.receiveShadow=true;
    const lod=new LOD(),center=point(length/2,section.depth/2);
    lod.position.set(center[0],0,center[1]);
    const fittings=detail.finish(lod,material,section.name+' · 近景');
    fittings.position.set(-center[0],0,-center[1]);
    lod.addLevel(fittings,0); lod.addLevel(new Group(),3000,.12); parent.add(lod);
  }
}
