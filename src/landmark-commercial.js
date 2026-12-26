// Coordinates and roof heights are in metres in the city frame. See
// docs/acceptance/district-02.md for the outline and height evidence.
import sites from './island-commercial-sites.json' with {type:'json'};
import {cylinder, litSurface as finish, prism} from './scenery-mesh.js';
import {drawLandmarkPart, landmarkTier} from './landmark-detail.js';
import {ellipse, localFrame, paveFootprint, rect, up} from './landmark-forms.js';

const ivory='#eee9db', trim='#c5c8bd', silver='#c8d4d6', graphite='#52636a';
const block=(b,r,y,t,c,roof=c)=>prism(b,r,y,t,c,roof,0,0,0,finish.railRoof);
const centre=r=>[0,1].map(k=>r.reduce((s,p)=>s+p[k],0)/r.length);
const scaled=(r,k,c=centre(r))=>r.map(p=>p.map((n,i)=>c[i]+(n-c[i])*k));


// Façade intervals are measured along each wall, including the returns.
function fins(b,r,low,high,step,w,d,color) {
  for(let i=0;i<r.length;i++){
    const [x,z]=r[i], [u,v]=r[(i+1)%r.length];
    const length=Math.hypot(u-x,v-z), n=Math.round(length/step);
    const axis=localFrame([x,z],Math.atan2(v-z,u-x));
    for(let j=1;j<n;j++)block(b,rect(axis,j*length/n,0,w,d),low,high,color);
  }
}

function fascia(b,signs,label,p,q,y,size,color=graphite){
  const [x,z]=p,dx=q[0]-x,dz=q[1]-z;
  const axis=localFrame([x+dx/2,z+dz/2],Math.atan2(dz,dx));
  const width=Math.min(.94*Math.hypot(dx,dz),size*(label.length+.8));
  block(b,rect(axis,0,.34,width,.98),y,y+size*1.32,color);
  signs?.push({label,a:axis(-width*.47,.89),b:axis(width*.47,.89),ink:'#fffbe6',y:y+.06*size,height:size*1.2});
}

function plant(b,axis,u,v,w,d,y,h,tier){
  const top=y+h;
  prism(b,rect(axis,u,v,w,d),y,top,trim,graphite,finish.crownMetal,.54);
  if(!tier)return;
  const n=Math.max(1,Math.round(w/4));
  for(let i=0;i<n;i++){
    const cx=u+w*((i+.5)/n-.5);
    block(b,rect(axis,cx,v,w/n-.38,d-.64),top,top+.26,'#99a5a4');
    if(tier===2)cylinder(b,...axis(cx,v),top+.26,top+.35,1.06,1.06,trim,12,0,graphite);
  }
}

// Connect the surveyed eaves to a raised ring. Reuse the correspondences
// for metal ribs so they meet the sloping glass rather than floating above it.
function slope(b,lower,upper,y,t,shade,style,ribs=0) {
  for(let i=0;i<lower.length;i++){
    const j=(i+1)%lower.length;
    const p=lower[i],q=lower[j],u=upper[i],v=upper[j];
    const length=Math.hypot(q[0]-p[0],q[1]-p[1]);
    const depth=Math.hypot(u[0]-p[0],u[1]-p[1],t-y);
    b.face([up(p,y),up(u,t),up(v,t),up(q,y)],shade,style,.32,[[0,0],[0,depth],[length,depth],[length,0]]);
    if(ribs && i%ribs===0){
      const edge=(p,q,h)=>up(p.map((a,k)=>a+(q[k]-a)*Math.min(.24,.26/length)),h+.06);
      b.face([up(p,y+.06),up(u,t+.06),edge(u,v,t),edge(p,q,y)],ivory);
    }
  }
}

function lightwell(b,r,y,t,tier){
  const rim=scaled(r,.92), upper=scaled(r,.68);
  block(b,r,y,y+.24,trim,ivory);
  slope(b,rim,upper,y+.24,t,'#88a8af',finish.railGlass,tier===2?1:2);
  b.top(upper.map(p=>up(p,t)),'#afc8ce',finish.railGlass);
}

function podium(b,r,y,t,tier,color=ivory){
  prism(b,r,y,t-1.35,'#778990',null,finish.shopfront,.39);
  block(b,r,t-1.35,t,color,'#b6b5aa');
  if(tier)fins(b,r,y,t-1.35,tier===2?7:14,.62,.8,color);
}

function greenTower(b,ring,base,t,tier,signs){
  const r=ring.toReversed(), mid=centre(r);
  const frame=localFrame([-5512.5,1383.8],-.818);
  const crown=t-18.8, first=base+28;
  // The landward corners taper more gently than the two seaward ones.
  const levels=[first,base+97,base+174,base+254,crown];
  const shape=[r,...[.991,.974,.953,.932].map(k=>scaled(r,k))];
  for(let i=0;i<4;i++){
    const lo=levels[i],hi=levels[i+1];
    slope(b,shape[i],shape[i+1],lo,hi,'#527584',finish.office,1);
    if(tier){
      for(let j=0;j<r.length;j++){
        const a=shape[i][j],c=shape[i+1][j];
        const next=(j+1)%r.length;
        const intervals=Math.round(Math.hypot(a[0]-r[next][0],a[1]-r[next][1])/(tier===2?2.35:5));
        for(let k=0;k<intervals;k++){
          const offset=(p,q,delta,h)=>up(p.map((x,m)=>x+(q[m]-x)*(k+delta)/intervals+(x-mid[m])*.005),h);
          const width=k===0?.32:.073;
          b.face([offset(a,shape[i][next],0,lo),offset(c,shape[i+1][next],0,hi),
            offset(c,shape[i+1][next],width,hi),offset(a,shape[i][next],width,lo)],k===0?silver:'#97afb4');
        }
      }
      if(i)block(b,scaled(shape[i],1.01),lo,lo+2.1,graphite,silver);
    }
  }
  const cap=shape.at(-1);
  prism(b,cap,crown,t-3,'#a6bbbc','#829199',finish.crownMetal,.43);
  block(b,scaled(cap,1.015),t-3,t-2,ivory);
  block(b,scaled(cap,.89),t-2,t-1.85,silver,'#78898d');
  cylinder(b,...frame(7,0),t-1.85,t-.24,10.35,10.35,'#9aaba8',32,0,ivory);
  cylinder(b,...frame(7,0),t-.24,t-.18,9.63,9.63,'#779c96',32);
  if(tier){
    plant(b,frame,-11,-4,12,6,t-1.85,1.19,tier);
    plant(b,frame,-11,4,12,6,t-1.85,1.19,tier);
    for(const u of [4.9,9.1])block(b,rect(frame,u,0,.72,6.2),t-.18,t,ivory);
    block(b,rect(frame,7,0,3.6,.72),t-.18,t,ivory);
  }
  fascia(b,signs,'绿发',cap[4],cap[3],crown+3.3,5.6,'#426978');
}

function westTower(b,r,base,t,tier,signs,pacific){
  const axis=pacific ? localFrame([-4834,-141],-.083) : localFrame([-4622.8,1872],-.203);
  const y=base+(pacific?12:16), high=t-(pacific?8.2:10);
  podium(b,r,base,y,tier,pacific?'#d5c29e':trim);
  const shaft=pacific ? rect(axis,0,0,33,71) : scaled(r,.955);
  prism(b,shaft,y,high,pacific?'#bba689':'#80949a','#9e9d8e',finish.office,.64);
  if(tier){
    fins(b,shaft,y,high,pacific?7.7:5,.68,1.1,pacific?'#f0dec3':silver);
    for(let h=y+4;h<high-1;h+=pacific?3.6:13.5)
      block(b,scaled(shaft,1.015),h,h+.55,pacific?'#e7d8bf':ivory,null);
  }
  if(pacific){
    // Paired service cores and two independent roof plant galleries.
    for(const side of [-1,1]){
      block(b,rect(axis,-16,side*19,7,23),y,high+3.7,'#d4c19f',ivory);
      block(b,rect(axis,0,side*15,30,21),high,high+3.9,ivory);
      plant(b,axis,0,side*15,26,16,high+3.9,3.9,tier);
    }
    fascia(b,signs,'泛太平洋',shaft[3],shaft[2],high-5.4,3.25,'#846341');
  }else{
    block(b,scaled(r,.969),high,high+1.4,ivory);
    block(b,rect(axis,-6,0,13,56),high+1.4,t,'#b5b0a0','#e7dfcb');
    for(let i=-1;i<=1;i++)plant(b,axis,6,i*19,10,17,high+1.4,6.1,tier);
    fascia(b,signs,'建设大厦',shaft[0],shaft[1],high-6,3.9);
  }
}

function guomao(b,r,y,t,tier,signs){
  const axis=localFrame([5077,-3256],-.59);
  podium(b,r,y,t,tier);
  lightwell(b,ellipse(axis,2,0,26,12,32),t,t+3.5,tier);
  lightwell(b,ellipse(axis,-45,-3,15,6.7),t,t+2.2,tier);
  if(tier){
    block(b,rect(axis,12,25,104,5),y+5,y+5.65,ivory);
    for(let i=-33;i<58;i+=10)cylinder(b,...axis(i,26),y,y+5,.26,.26,trim,6);
  }
  fascia(b,signs,'厦门国贸中心',r[6],r[5],t-5.4,3.5);
}

function foldedTower(b,r,y,t,tier){
  prism(b,r,y,t-5.2,'#637980',trim,finish.office,.76);
  prism(b,r,t-5.2,t-.85,silver,'#b5b7b4',finish.crownMetal);
  block(b,r,t-.85,t-.57,ivory);
  for(const p of r)block(b,rect(localFrame(p,.6),0,0,.94,1.2),y,t,ivory);
  if(tier){
    fins(b,r,y,t-1,tier===2?2.15:4.4,.42,.88,'#c9cfcb');
    for(const h of [y+31,y+66])block(b,scaled(r,1.004),h,h+1.22,graphite,null);
    for(let i=0;i<3;i++){
      const [x,z]=r[i], [u,v]=r[i+1];
      const axis=localFrame([(x+u)/2,(z+v)/2],Math.atan2(v-z,u-x));
      block(b,rect(axis,0,10,48,16),t-.56,t-.46,'#929891');
      plant(b,axis,-8,10,22,10,t-.46,.32,tier);
      block(b,rect(axis,14,10,15,10),t-.45,t,'#80978a');
    }
  }
}

function langham(b,r,y,t,tier,signs){
  const frame=localFrame([4891,-3141],-.379);
  const shaft=rect(frame,-1,-1,41,30);
  prism(b,r,y,y+5,trim,ivory,finish.hallWindow);
  prism(b,shaft,y+5,t-6,'#ac987f',graphite,finish.office,.41);
  if(tier){
    fins(b,shaft,y+5,t-5,3.74,.7,1.42,'#dccab2');
    for(let i=0;i<8;i++)block(b,scaled(shaft,1.021),y+6+i*8,y+6.5+i*8,'#f5e8d2',null);
  }
  block(b,scaled(shaft,1.03),t-6,t-5,'#e6d5bc');
  plant(b,frame,-7,-2,19,19,t-5,4.5,tier);
  block(b,rect(frame,12,-2,11,24),t-5,t,'#cdb897','#e4d5c2');
  fascia(b,signs,'朗豪酒店',shaft[3],shaft[2],t-11,3.4,'#7e6452');
}

function glassCap(b,part,y,t,tier){
  const r=[part.ring[0],...part.ring.slice(1).reverse()];
  if(part.kind!=='capGallery'){
    lightwell(b,r,y,t,tier);
    return;
  }
  // The gallery changes width between the two oval entrance halls.
  const crown=centre([r[0],r[1]]);
  const end=centre([r[2],r[3]]);
  for(const i of [0,1]){
    const side=r[i],far=r[3-i];
    const face=[up(side,y),up(crown,t),up(end,t),up(far,y)];
    b.face(i?face:face.toReversed(),'#96b4bf',finish.railGlass);
  }
  if(tier)for(let j=1;j<27;j++){
    const p=(a,d,k)=>a.map((x,i)=>x+(d[i]-x)*k/27);
    const axis=localFrame(p(crown,end,j),-.308);
    const w=5.7+j*.041;
    for(const side of [-1,1]){
      const q=[up(axis(side*w,-.15),y+.08),up(axis(0,-.15),t+.08),
        up(axis(0,.15),t+.08),up(axis(side*w,.15),y+.08)];
      b.face(side>0?q:q.toReversed(),ivory);
    }
  }
}

function campus(b,r,y,t,tier,offices){
  prism(b,r,y,t-3.3,offices?'#667f86':'#8c9194','#8c9796',finish.office,.6);
  if(tier){
    fins(b,r,y,t-3.3,tier===2?4:8,offices?.45:.71,.84,offices?silver:ivory);
    for(let h=y+3;h<t-5;h+=offices?8:4.4)
      block(b,scaled(r,1.01),h,h+.52,offices?trim:'#eadcc6',null);
  }
  block(b,r,t-3.3,t-1.4,offices?silver:'#e3d8c0');
  const axis=localFrame(centre(r));
  if(offices){
    for(const u of [-20.5,20.5])plant(b,axis,u,-12,14,11,t-1.4,.92,tier);
    plant(b,axis,0,13,26,8,t-1.4,.92,tier);
  }else{
    plant(b,axis,-19,0,22,11,t-1.4,.92,tier);
    block(b,rect(axis,11,0,24,11),t-1.4,t,'#e1d8c6');
  }
}

function storefront(b,r,y,t,tier,signs,office){
  podium(b,r,y,t,tier,office?trim:'#d8b890');
  const x=office?23:127,z=office?-3136:-3135;
  const axis=office ? localFrame([58.5,-3179],-Math.PI/2) : localFrame([x,z]);
  if(!office){
    block(b,rect(axis,0,-50,64,17),t,t+.65,'#ad9077',ivory);
    lightwell(b,rect(axis,0,-50,51,11),t+.65,t+2.2,tier);
  }
  fascia(b,signs,office?'湖里国投商务中心':'联发·欣悦里',axis(-25,0),axis(25,0),t-6.1,4,office?graphite:'#a85c40');
  block(b,rect(axis,0,.8,35,5.4),y+4.5,y+4.99,ivory);
}

function oldTown(b,r,y,t,tier,signs,market){
  if(market){
    prism(b,r,y,t-2,'#b79579','#b54938',finish.shopfront,.45,2,finish.pantile);
    return;
  }
  t-=2.06; // Allow for the raised central lantern and its ribs.
  podium(b,r,y,t,tier,'#d2b48b');
  const axis=localFrame([-4972,2699],-.451);
  block(b,rect(axis,0,0,21,56),t,t+.3,ivory);
  lightwell(b,rect(axis,0,0,18,54),t+.3,t+2,tier);
  if(tier)for(const side of [-1,1])for(let i=-1;i<=1;i++)
    plant(b,axis,14*side,i*18,5,10,t,1.1,tier);
  fascia(b,signs,'老虎城',r[4],r[3],t-4.6,3.1,'#a04839');
}

function arcStreet(b,r,y,t,tier,kind){
  const n=r.length/2, open=kind==='arcade';
  const eave=t-(open?.88:3.6);
  if(!open){
    prism(b,r,y,y+5.1,'#705c52',null,finish.shopfront,.54);
    prism(b,r,y+5.1,eave,'#d4b79b',null,finish.office,.23);
  }
  // The southern arcade stays open below the parapet.
  if(open || tier){
    for(let i=0;i<r.length;i++)cylinder(b,...r[i],y,eave,.47,.51,ivory,7);
  }
  block(b,r,eave,eave+.68,ivory,open?'#ede4d3':null);
  if(open)return;
  for(let i=1;i<n;i++){
    const a=r[i-1], c=r[i], d=r[r.length-1-i], f=r[r.length-i];
    const l=up(centre([a,f]),t), m=up(centre([c,d]),t);
    b.face([up(a,eave+.68),l,m,up(c,eave+.68)],'#ac644a',finish.pantile);
    b.face([up(d,eave+.68),m,l,up(f,eave+.68)],'#c88060',finish.pantile);
    if(i===1)b.face([up(f,eave+.68),l,up(a,eave+.68)],ivory);
    if(i===n-1)b.face([up(c,eave+.68),m,up(d,eave+.68)],ivory);
    if(tier && i%3===0){
      const p=centre([a,f]), axis=localFrame(p,Math.atan2(a[1]-f[1],a[0]-f[0]));
      block(b,rect(axis,0,0,10,1.6),t-.65,t+.22,ivory);
    }
  }
}
function ridge(b,axis,x,z,w,d,y,rise,color){
  const [a,c,e,f]=rect(axis,x,z,w,d).map(p=>up(p,y));
  const u=up(axis(x-w/2+rise,z),y+rise),v=up(axis(x+w/2-rise,z),y+rise);
  b.face([a,u,v,c],color,finish.pantile);
  b.face([f,e,v,u],color,finish.pantile);
  b.face([a,f,u],color,finish.pantile);
  b.face([c,v,e],color,finish.pantile);
}

function depot(b,r,y,t,tier,parking){
  const axis=localFrame(centre(r),-.384);
  prism(b,r,y,t-.8,parking?'#888f8c':'#aaafa8',null,parking?finish.hallWindow:finish.office,.5);
  block(b,r,t-.8,t,trim,parking?'#c4bca9':'#6c7d7d');
  if(!parking)return;
  for(const d of [4,8,12])block(b,scaled(r,1.007),y+d,y+d+.52,ivory,null);
  for(const i of [-1,0,1])for(const j of [-1,1]){
    const z=i*71,x=j*20;
    block(b,rect(axis,x,z,5,32),t,t+.6,graphite,'#789299');
    if(tier)for(let k=-2;k<=2;k++)block(b,rect(axis,x,z+6*k,5.2,.24),t+.59,t+.72,trim);
  }
  if(tier){
    fins(b,r,y,t,8,.58,.77,ivory);
    for(let k=-9;k<=9;k++)block(b,rect(axis,0,k*12,12,.26),t,t+.09,ivory);
  }
}

function retailHall(b,part,y,t,tier,signs){
  const {ring:r,kind}=part;
  const top=t-2.8;
  podium(b,r,y,top,tier,kind==='home'?'#4f7b9a':'#d7d1bd');
  if(kind==='shed'){
    const axis=localFrame([890,-3562]);
    // The two halls have different spans on either side of the seam.
    for(const [cz,d,n] of [[-27,66,13],[34,45,10]]){
      const bay=162/n;
      for(let i=0;i<n;i++){
        const x=(i+.5-n/2)*bay;
        const p=rect(axis,x,cz,bay-.5,d),q=rect(axis,x,cz,bay-3.7,d-3.6);
        slope(b,p,q,top,t-.4,'#a2a499',finish.railRoof);
        block(b,q,t-.4,t-.2,trim,i%2?'#999e96':'#a6a89e');
        if(tier)block(b,rect(axis,x,cz,1.9,d-9),t-.2,t,'#819497');
      }
    }
    lightwell(b,rect(axis,0,8,153,5),top,t,tier);
    fascia(b,signs,'枋湖文旅中心',r[7],r[8],top-5.8,3.75,'#586d62');
  }else if(kind==='home'){
    const axis=localFrame([2401,-3466],-.071);
    for(const [x,z,w,d] of [[5,-4,100,274],[-101,85,93,102]]){
      block(b,rect(axis,x,z,w,d),top,t-1.6,'#baac8f','#e8dfc9');
      for(let i=-1;i<=1;i++){
        const cy=z+i*d/3;
        block(b,rect(axis,x,cy,w-6,d/3-3),t-1.6,t-.96,'#aca99a',i?'#d0c9b8':'#efebdf');
        if(tier)for(const side of [-1,1])
          block(b,rect(axis,x+side*.26*w,cy,1.2,d/3-6),t-.96,t-.82,'#8a9597');
      }
    }
    lightwell(b,rect(axis,-52,85,9,103),top,t,tier);
    for(const z of [-112,-55,2,62,115])block(b,rect(axis,5,z,99,2.2),t-1.6,t,'#cbb581');
    fascia(b,signs,'吉家·家',r[2],r[3],top-7.5,5.4,'#1f6491');
  }else{
    const axis=localFrame([3595,-6130],.532);
    for(const [x,z,w,d] of [[-53,-4,21,21],[0,-17,23,27],[0,11,22,20],[47,0,32,29]]){
      lightwell(b,rect(axis,x,z,w,d),top,t,tier);
      if(tier)for(let u=-1;u<=1;u++)block(b,rect(axis,x+u*w/5,z,.31,d*.69),t,t+.07,ivory);
    }
    for(let i=-1;i<=2;i++)plant(b,axis,-42+i*14,33,11,12,top,2.1,tier);
    fascia(b,signs,'红星美凯龙',r[4],r[5],top-7,4.2,'#aa4434');
    block(b,rect(axis,0,59,34,3.6),y+6,y+6.56,ivory);
  }
}

function expo(b,r,y,t,tier,signs){
  prism(b,scaled(r,.97),y,t-6,'#548393',null,finish.hallWindow,.42);
  block(b,r,t-6,t-4.6,trim);
  block(b,r,t-4.6,t-2,'#d7d6c9','#f0ecdd');
  const roof=t-2;
  const wells=[
    [[6235,-5492],[6256,-5498],[6319,-5486],[6326,-5476],[6322,-5467],[6256,-5404],[6245,-5405],[6230,-5483]],
    [[6332,-5488],[6366,-5519],[6374,-5519],[6395,-5480],[6391,-5471],[6343,-5473]],
  ];
  for(const glass of wells){
    block(b,scaled(glass,1.09),roof,roof+.53,trim,ivory);
    block(b,glass,roof+.53,roof+1,graphite,'#799698');
    if(tier){
      // Span the two triangular lanterns with clipped parallel ribs.
      for(let x=6180;x<6450;x+=(tier===2?5.7:9)){
        const cuts=[];
        for(let i=0;i<glass.length;i++){
          const [a,z]=glass[i], [c,w]=glass[(i+1)%glass.length];
          const u=a-.54*(z+5474),v=c-.54*(w+5474);
          if((u>x)===(v>x))continue;
          cuts.push(z+(w-z)*(x-u)/(v-u));
        }
        if(cuts.length!==2)continue;
        const z=(cuts[0]+cuts[1])/2, axis=localFrame([x+.54*(z+5474),z],-.495);
        block(b,rect(axis,0,0,1.08,Math.abs(cuts[1]-cuts[0])*1.136),roof+1,t,ivory);
      }
    }
  }
  if(tier)fins(b,scaled(r,.97),y,t-6,7.5,.88,1.5,ivory);
  fascia(b,signs,'厦门佰翔会展中心',r[3],r[4],t-6,3.76,'#768887');
}

function waterside(b,r,y,t,tier,tower){
  if(!tower){
    podium(b,r,y,t,tier);
    const axis=localFrame([6470,-5577]);
    lightwell(b,ellipse(axis,0,0,10,14,24),t,t+3,tier);
    lightwell(b,ellipse(axis,0,23,7,9,24),t,t+2.35,tier);
    return;
  }
  prism(b,r,y,t-3.4,'#79949c',trim,finish.office,.23);
  block(b,r,t-3.4,t-2.1,ivory);
  if(tier){
    for(let d=y+3.6;d<t-4;d+=3.6)
      block(b,scaled(r,1.014),d,d+.44,ivory,null);
    fins(b,r,y,t-2.1,tier===2?4.2:8,.5,1.14,ivory);
  }
  for(const [x,z,a] of [[6472,-5711,-.38],[6486,-5673,-.34],[6497,-5633,-.17],[6496,-5606,.24]])
    plant(b,localFrame([x,z],a),0,0,11,16,t-2.1,1.72,tier);
}

function resort(b,r,y,t,tier,signs){
  const eave=t-4.5;
  prism(b,r,y,eave-.73,'#d8bc99',null,finish.office,.49);
  block(b,r,eave-.73,eave,'#eddfc6','#b7745d');
  for(const [x,z,l,d,a] of [
    [3779,2996,104,18,-1.337],[3754,3059,70,19,-1.087],[3715,3106,65,17,-.708],
    [3848,3044,77,17,-.457],[3790,3144,82,18,1.498],[3788,3073,54,22,.467],
  ]){
    const axis=localFrame([x,z],a);
    ridge(b,axis,0,0,l,d,eave,4.3,'#b75f4a');
    block(b,rect(axis,0,0,l-7,.68),t-.46,t,'#834638');
    if(tier)for(const side of [-1,1]){
      const u=side*(l/2-6);
      block(b,rect(axis,u,0,3,4),t-2.4,t-.8,'#dcb38c');
      ridge(b,axis,u,0,3.4,4.4,t-.8,.78,'#a95237');
    }
  }
  if(tier)fins(b,r,y,eave,6,.55,.79,'#eed5af');
  fascia(b,signs,'帝元维多利亚',r[1],r[2],eave-5.6,2.8,'#946948');
}

// The mapped waterfront lot includes the forecourt and a line of trees.
// Keep the guest wing on the inner outline, with a lower hall at its NW end.
function harborHotel(b,r,y,t,tier,signs,hall){
  const limestone='#dfcfb6',bronze='#91785b',glass='#69848a';
  const plinth=hall ? y+5.4 : y+13;
  prism(b,r,y,plinth,limestone,bronze,finish.shopfront,.29);
  block(b,scaled(r,1.012),plinth-.48,plinth+.12,ivory);
  const facade=scaled(r,hall?.95:.972);
  prism(b,facade,plinth+.12,t-2.2,glass,trim,finish.office,.41);
  if(tier)fins(b,facade,plinth+.12,t-2.2,hall?4.8:5.9,.61,.78,limestone);
  if(!hall){
    for(const p of facade)cylinder(b,...p,plinth,t-2.2,.77,.77,ivory,8);
    for(const h of [24,48,72])block(b,scaled(facade,1.013),y+h,y+h+.66,limestone);
    if(tier===2)for(let j=1;j<21;j++){
      const h=plinth+3.95*j;
      block(b,scaled(facade,1.006),h,h+.16,bronze);
    }
    fascia(b,signs,'瑞颐大酒店',r[0],r[1],t-5.35,2.4,bronze);
  }
  prism(b,scaled(facade,1.014),t-2.2,t-.63,limestone,ivory,finish.paleStone,.31);
  block(b,scaled(facade,.952),t-.63,t-.5,trim);
  const a=localFrame(hall?[-5180,3015]:[-5149,3041],.745);
  if(hall)plant(b,a,0,0,12,8,t-.5,.5,tier);
  else for(const u of [-14,12,37])plant(b,a,u,0,12,6,t-.5,.5,tier);
}

function drawVolume(b,part,base,tier,signs){
  const {kind,ring:r,h}=part, t=base+h;
  switch(kind){
    case 'harborHotel': case 'harborHall': return harborHotel(b,r,base,t,tier,signs,kind==='harborHall');
    case 'podium': return podium(b,r,base,t,tier);
    case 'spire': return greenTower(b,r,base,t,tier,signs);
    case 'office': case 'pacific': return westTower(b,r,base,t,tier,signs,kind==='pacific');
    case 'court': return guomao(b,r,base,t,tier,signs);
    case 'fold': return foldedTower(b,r,base+17,t,tier);
    case 'hotelMall': return podium(b,r,base,t,tier,'#eccba5');
    case 'langham': return langham(b,r,base+16,t,tier,signs);
    case 'capNorth': case 'capSouth': case 'capGallery':
      return glassCap(b,part,base+({capNorth:24.2,capSouth:23.7,capGallery:22.75})[kind],t,tier);
    case 'lianfa': case 'guotou': return storefront(b,r,base,t,tier,signs,kind==='guotou');
    case 'eastWing': case 'uOffice': return campus(b,r,base+(kind==='eastWing'?17.8:14.8),t,tier,kind==='uOffice');
    case 'tiger': case 'market': return oldTown(b,r,base,t,tier,signs,kind==='market');
    case 'innerArc': case 'outerArc': case 'arcade': return arcStreet(b,r,base,t,tier,kind);
    case 'depot': case 'parking': return depot(b,r,base,t,tier,kind==='parking');
    case 'shed': case 'redstar': case 'home': return retailHall(b,part,base,t,tier,signs);
    case 'expo': return expo(b,r,base,t,tier,signs);
    case 'bay': case 'seaview': return waterside(b,r,base+(kind==='bay'?0:15.6),t,tier,kind==='seaview');
    case 'resort': return resort(b,r,base,t,tier,signs);
  }
}

// At Qianpu the paved court is broken up by mature planting. Keep the
// central walk and the radial entrances at terrain level for street views.
function qianpuGarden(b,geo,plantings,tier){
  const axis=localFrame([4238,1086]);
  const height=(x,z)=>geo.heightAt(x,z)+.22;
  const point=(a,r)=>axis(Math.cos(a)*r,Math.sin(a)*r);
  const band=(lo,hi,start,end,color,lift=0)=>{
    const n=Math.ceil((end-start)*hi/(tier?6:12));
    for(let i=0;i<n;i++){
      const a=start+(end-start)*i/n,c=start+(end-start)*(i+1)/n;
      const tile=[point(a,lo),point(a,hi),point(c,hi),point(c,lo)];
      b.top(tile.map(p=>up(p,height(...p)+lift)),color);
    }
  };
  const circle=2*Math.PI;
  band(31,40,0,circle,'#c6bcac');
  band(48,57,0,Math.PI,'#b9ac99');
  band(57,68,Math.PI,circle,'#b9ac99');
  paveFootprint(b,ellipse(axis,0,0,31,31,28),height,'#b4a793',2,0);
  for(let i=0;i<6;i++){
    const a=i*circle/6+.12,end=a+.8, radius=i===3?23:29;
    band(9.5,radius,a,end,i%2?'#819462':'#728b5c',.18);
    band(radius,radius+.6,a,end,'#d9cdb0',.21);
    for(let j=0;j<4;j++){
      const [x,z]=point(a+.14+.16*j,j%2?radius-4:15);
      plantings?.push([x,height(x,z),z,5.7+1.4*Math.sin(2*i+j),4+(i+j)%3,.57]);
    }
  }
  for(let i=0;i<19;i++){
    const [x,z]=point(.18+i*.145,62+i%3*2);
    plantings?.push([x,height(x,z),z,7+i%4,4+i%3,.6]);
  }
  if(tier)for(let i=0;i<22;i++)band(31.6,32.4,circle*i/22,circle*(i+.94)/22,'#8f826f',.11);
}

// Parking bays on the forecourts follow the two halls' own axes.
function forecourt(b,geo,tier,redstar){
  const axis=redstar?localFrame([3562.34,-6045.91],.532):localFrame([858,-3471.69],-.012);
  const w=redstar?92:110, d=redstar?36:27;
  const level=(x,z)=>geo.heightAt(x,z)+.23;
  paveFootprint(b,rect(axis,0,0,w,d),level,'#9c9d92',3,0);
  if(!tier)return;
  function stripe(x,z,width,length){
    const corners=rect(axis,x,z,width,length);
    b.top(corners.map(p=>up(p,level(...p)+.15)),'#e8e1c4');
  }
  for(const side of [-1,1]){
    const z=side*(d*.5-5.6);
    for(let j=-2;j<=2;j++){
      const x=j*w/5, n=Math.floor((w/5-1.5)/2.45);
      stripe(x,z+side*2.4,n*2.45,.13);
      for(let k=0;k<=n;k++)stripe(x+(k-n/2)*2.45,z,.115,4.8);
    }
  }
}

function wandaPlant(b,tier){
  const axis=localFrame([4810,-3035],-.345);
  for(const [u,v,w,d] of [[-26,-1,31,14],[-29,22,24,12],[4,26,18,22],[-7,61,29,21],[17,-27,9,38]]){
    block(b,rect(axis,u,v,w+1.6,d+1.6),45,45.34,'#999989');
    plant(b,axis,u,v,w,d,45.34,1.67,tier);
  }
}

// Keep aviation lights on the actual setback roofs at all three LODs.
const beacons={
  harborHotel:[[-5165,3026],[-5115,3070]],
  spire:[[-5501,1379],[-5515,1379]],
  office:[[-4624,1896],[-4633,1851]],
  pacific:[[-4845,-160],[-4823,-122]],
  langham:[[4876,-3144],[4908,-3139]],
};

export function buildCommercialSites(batch,geo,lamps,index,signs,plantings) {
  for(const site of sites) drawLandmarkPart(batch,site.name,(b,initial)=>{
    const tier=landmarkTier(b);
    // The three glass caps sit on the surveyed mall's absolute datum.
    const mall=site.id==='eastmall';
    const samples=site.parts[0].ring.map(p=>geo.heightAt(...p)).sort((a,b)=>a-b);
    const base=mall ? 24.5 : samples[samples.length>>1];
    if(site.id==='qianpu')qianpuGarden(b,geo,initial ? plantings : null,tier);
    if(site.id==='red' || site.id==='fanghu')forecourt(b,geo,tier,site.id==='red');
    if(mall)wandaPlant(b,tier);
    for(const part of site.parts) {
      const {ring,h}=part;
      const upper=['spire','fold','langham','eastWing','uOffice','seaview'].includes(part.kind);
      if(!mall && !upper) {
        const low=Math.min(base,...ring.map(p=>geo.heightAt(...p)))-.65;
        block(b,ring,low,base,'#888981',null);
      }
      drawVolume(b,part,base,tier,initial ? signs : null);
      if(initial){
        index.add(ring,base+h,[],mall);
        if(h>80)for(const point of beacons[part.kind] ?? [ring[0],ring[ring.length>>1]])
          lamps.add(point[0],base+h+.24,point[1],'#ff5140',1.1);
      }
    }
  },1.45);
}
