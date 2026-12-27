import { Group, LOD } from 'three';
import { MeshBatch, litSurface, prism, randomSource } from './scenery-mesh.js';
import { rect, up } from './landmark-forms.js';
import { pathTube } from './landmark-haicang.js';
import { buildHaitian } from './coast/haitian.js';
import { portSections } from './dongdu-port-layout.js';

const boxColors=['#935d4e','#526f80','#a95b46','#758581','#426a74','#b1a083','#8d5548'];
const steel='#bd634b', pale='#d0beb0', boom='#ac5544';

function apron(batch,section,geo) {
  const {length,depth,point} = section;
  const count = Math.ceil(length/23);
  const spans=[-2,14,36,depth*.56,depth];
  const heights=Array.from({length:count+1},(_,i)=>spans.map(r=>{
    const pos=point(length*i/count,r);
    return Math.max(3.6,geo.roadTerrainAt(...pos)+.58,geo.heightAt(...pos)+.58);
  }));
  const vertex=(i,j)=>up(point(length*i/count,spans[j]),heights[i][j]);
  for(let i=0;i<count;i++){
    const a=vertex(i,0),b=vertex(i+1,0);
    batch.face([a,[a[0],-1.2,a[2]],[b[0],-1.2,b[2]],b],'#646d6a');
    for(let j=0;j<spans.length-1;j++){
      const c=vertex(i,j),d=vertex(i+1,j),e=vertex(i+1,j+1),f=vertex(i,j+1);
      const tint=j===0?'#aba89b':j===1?'#a09b8f':'#99968b';
      batch.top([c,d,e],tint); batch.top([c,e,f],tint);
    }
  }
  return (s,r)=>{
    const u=Math.min(count-.00001,Math.max(0,s*count/length)),i=Math.floor(u),t=u-i;
    let j=0;
    while(j<spans.length-2 && r>spans[j+1]) j++;
    const v=Math.max(0,Math.min(1,(r-spans[j])/(spans[j+1]-spans[j])));
    const a=heights[i][j],b=heights[i+1][j],c=heights[i+1][j+1],d=heights[i][j+1];
    return t>=v ? a+(b-a)*t+(c-b)*v : a+(d-a)*v+(c-d)*t;
  };
}

function quayCrane(batch,section,s,y,raised,modern,obstacles){
  const {point}=section;
  const elevation=h=>y+h*(modern?75/62:1);
  const p=(u,r,h)=>up(point(s+u,r),elevation(h));
  const tube=(a,b,radius,tint)=>pathTube(batch,[p(...a),p(...b)],radius,tint,4);
  const block=(r,h,w,d,height,tint)=>prism(batch,rect(point,s,r,w,d),elevation(h),elevation(h+height),tint,tint);
  const tipR=raised?-18:-48,tipH=raised?79:39;
  for(const u of [-8.6,8.6]){
    for(const r of [4,28]) tube([u,r,-.8],[u*.74,r,36],1.45,steel);
    tube([u,4,15],[u,28,15],1.25,steel);
    tube([u*.74,4,36],[u*.45,8,62],1.3,steel);
    tube([u*.45,8,62],[u*.74,29,37],1.1,steel);
    tube([u*.39,8,62],[u*.39,tipR,tipH],.49,pale);
    tube([u*.39,8,62],[u*.39,43,37],.54,pale);
    tube([u*.39,4,36],[u*.39,tipR,tipH],1.12,boom);
    tube([u*.39,4,39.2],[u*.39,tipR,tipH+2.2],.67,steel);
    for(let truss=0;truss<6;truss++){
      const a=truss/6,b=(truss+1)/6;
      tube([u*.39,4+(tipR-4)*a,36+(tipH-36)*a],[u*.39,4+(tipR-4)*b,39.2+(tipH-37)*b],.36,pale);
    }
  }
  for(const r of [4,28]) tube([-8,r,16],[8,r,16],1.4,steel);
  tube([-4,8,62],[4,8,62],1.2,steel);
  block(23,35,7.8,42,2.8,steel);
  block(31,37.8,10,12,4.7,'#d6c8b5');
  if(!raised){
    tube([0,-21,36],[0,-21,23],.4,'#515654');
    block(-21,22,9.8,2.7,1.1,'#ad834f');
  }
  obstacles.add(rect(point,s,16,17,25),y+38);
}

function ship(batch,section,s,length,width,bulk=false){
  const p=(u,v)=>section.point(s+u,-width*.5-4.2+v);
  const hull=[[-.49,-.35],[-.42,-.5],[.34,-.5],[.45,-.32],[.5,0],[.44,.34],[.34,.5],[-.42,.5],[-.49,.32]];
  const ring=hull.map(([u,v])=>p(u*length,v*width));
  prism(batch,ring,-1.4,2.1,'#854c3d',null);
  prism(batch,ring,2.1,9.2,'#3f5056','#87877c');
  prism(batch,rect(p,-length*.34,0,15,width*.82),9.2,20,'#c7c4ad','#a9b0a5');
  prism(batch,rect(p,-length*.34,0,18,width*.86),20,22.3,'#65838b','#dfd6bf');
  prism(batch,rect(p,-length*.435,0,6,6.7),9.2,22.8,'#965d50','#4a5350');
  for(let u=-length*.21,k=0;u<length*.35;u+=15,k++){
    if(bulk)prism(batch,rect(p,u,0,12,width*.75),9.3,10.3,'#666860','#7a7970');
    else for(const [i,v] of [-.28,0,.28].entries()){
      const c=boxColors[(k*3+i)%boxColors.length];
      prism(batch,rect(p,u,v*width,13,width*.25),9.2,15+((i+k)%3)*2.6,c,c);
    }
  }
}

function containerYard(batch,section,height,random){
  const {length,depth,point}=section;
  for(let bank=20;bank<length-35;bank+=108){
    const last=Math.min(bank+88,length-10);
    for(let r=48;r<depth-6;r+=14.2){
      for(let s=bank+10;s<last-9;s+=21.5){
        if(random()<.21)continue;
        const tint=boxColors[Math.floor(random()*boxColors.length)],base=height(s,r);
        // Contiguous stacks share their outer shell; cross aisles remain open.
        prism(batch,rect(point,s,r,19.9,9.5),base-1,base+2.58*(1+Math.floor(random()*4)),tint,tint,litSurface.railRoof,0,0,litSurface.railRoof);
      }
    }
  }
}

function yardGantry(batch,section,s,r,y){
  const {point}=section;
  const p=(u,v,h)=>up(point(s+u,r+v),y+h);
  const girder=(a,b,radius)=>pathTube(batch,[p(...a),p(...b)],radius,'#bd795d',4);
  for(const v of [-10.8,10.8]){
    for(const u of [-4.7,4.7])girder([u,v,.3],[u*.79,v,18.3],.82);
    girder([-4.7,v,3.4],[4.7,v,3.4],.82);
  }
  for(const u of [-3.8,3.8])girder([u,-12.8,18.3],[u,12.8,18.3],1.25);
  prism(batch,rect(point,s,r+8.8,8.4,3.7),y+18,y+20.7,'#cbc6aa','#b8b4a2');
}

function vehicleCarrier(batch,section,s){
  const p=(u,v)=>section.point(s+u,v-20.5);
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
  batch.top([up(p(-86,11),8.1),up(p(-76,14),8.1),up(p(-86,30),4.2),
    up(p(-96,29),4.2)],'#867c60');
}

function bulkHandler(batch,point,s,y){
  const p=(r,h)=>up(point(s,r),y+h);
  prism(batch,rect(point,s,13,10,10),y-.7,y+11,'#646964','#73756b');
  prism(batch,rect(point,s,13,13,8),y+11,y+17,'#ad9278','#aba494');
  pathTube(batch,[p(19,19),p(10,35),p(-17,26)],1.05,'#8e7462',5);
  pathTube(batch,[p(10,16),p(-17,26)],1.8,'#91816e',4);
  pathTube(batch,[p(-17,26),p(-17,13)],.43,'#575d58',4);
}

function backland(batch,detail,section,height,random,obstacles) {
  const {point,length,depth,type}=section;
  if(type==='container'){containerYard(batch,section,height,random);return;}
  if(type==='bulk'){
    for(let s=52;s<length-40;s+=92){
      for(const r of [51,96]){
        const y=height(s,r),tint=random()>.48?'#686862':'#777364';
        prism(batch,rect(point,s,r,65+random()*14,31),y-1.2,y+.4,tint,tint,0,0,6+random()*4);
      }
    }
  }else{
    const sheds=type==='roro' ? [length*.62,length*.83] : [length*.28,length*.65];
    for(const s of sheds){
      const r=depth-25,y=height(s,r),ring=rect(point,s,r,type==='roro'?104:78,35);
      prism(batch,ring,y-2,y+10.8,'#a8ada3',type==='roro'?'#96a9b0':'#889697',0,0,2.8,litSurface.railRoof);
      obstacles.add(ring,y+13.6);
    }
    if(type==='roro')for(let bank=25;bank<length-52;bank+=85){
      for(let r=39;r<100;r+=10){
        for(let n=0;n<9;n++){
          if(random()<.2)continue;
          const s=bank+n*7.3,base=height(s,r);
          const color=random()>.18?'#d1d3c8':'#747f83';
          prism(detail,rect(point,s,r,2.1,4.6),base-.3,base+1.4,color,color);
        }
      }
    }
  }
}

export function buildDongduPort(parent,geo,material,lamps,obstacles){
  for(const [index,section] of portSections.entries()){
    const batch=new MeshBatch(),detail=new MeshBatch(),{length,point,cranes,type}=section;
    const height=apron(batch,section,geo),random=randomSource(7961+index);
    backland(batch,detail,section,height,random,obstacles);
    for(const [i,s] of cranes.entries()){
      if(type==='container')quayCrane(batch,section,s,height(s,14),i%4===0,index===1 && (i===3 || i===4),obstacles);
      else bulkHandler(batch,point,s,height(s,13));
    }
    if(type==='container')for(let i=0;i<6+2*index;i++){
      const s=length*(i+.55)/(6+2*index),r=53+28*(i%3);
      yardGantry(batch,section,s,r,height(s,r));
    }
    if(type==='roro')vehicleCarrier(batch,section,length*.48);
    if(index===0){
      buildHaitian(batch,detail,geo,obstacles,section,boxColors);
      ship(batch,section,550,158,24);
    }
    if(index===1)ship(batch,section,550,209,31);
    if(type==='bulk')ship(batch,section,230,176,28,true);
    // Broken traffic strips on the tractor lane stop at the transverse aisles.
    for(let s=18;s<length-22;s+=24){
      const a=point(s,35),b=point(s+9,35),c=point(s+9,35.36),d=point(s,35.36);
      detail.top([up(a,height(s,35)+.10),up(b,height(s+9,35)+.10),
        up(c,height(s+9,35.36)+.10),up(d,height(s,35.36)+.10)],'#d2cab3');
    }
    for(let s=23;s<length-10;s+=27){
      const y=height(s,0);
      prism(detail,rect(point,s,-2.7,2.8,1.65),.6,y-.25,'#414b48','#515852');
    }
    for(let s=55;s<length-15;s+=160){
      const r=section.depth-5,y=height(s,r),p=point(s,r);
      pathTube(detail,[up(p,y),up(p,y+20)],.44,'#848782',5);
      prism(detail,rect(point,s,r,3.8,2.6),y+19.8,y+20.7,'#a4a698','#abab9d');
      lamps.add(p[0],y+19.6,p[1],'#f4d8ae',2.1);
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
