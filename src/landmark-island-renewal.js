// OSM way numbers and imagery dates are listed in district-03 and district-04.
// Park tree positions, roof plant and façade rhythms are illustrative.
import { ShapeUtils, Vector2 } from 'three';
import { cylinder, inRing, litSurface as mat, prism, randomSource } from './scenery-mesh.js';
import { drawLandmarkPart, landmarkTier } from './landmark-detail.js';
import { localFrame, rect, up, paveFootprint, ellipse } from './landmark-forms.js';
import survey from './island-renewal.json' with {type:'json'};

const stone='#d8cdb6', ivory='#f3eddc', green='#759355';
const mean=r=>[0,1].map(i=>r.reduce((s,p)=>s+p[i],0)/r.length);
function scale(r,k){
  const c=mean(r);
  return r.map(p=>p.map((v,i)=>c[i]+(v-c[i])*k));
}
function band(b,r,lo,hi,col,finish=0){
  prism(b,r,lo,hi,col,col,finish,.63);
}
function segment(p,q,w){
  const dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz);
  return rect(localFrame(p,Math.atan2(dz,dx)),l/2,0,l,w);
}

// Three separate roof plates face the lake. A setback, screened mechanical
// floors and a pair of rooftop cores interrupt the 62-storey window grid.
function residence(b,r,y,t,lamps){
  const tier=landmarkTier(b),frame=localFrame(mean(r),-.289);
  const narrow=r.length===4,offset=narrow?11:21;
  prism(b,r,y,y+9.6,stone,ivory,mat.shopfront,.23);
  const wall=scale(r,.948);
  prism(b,wall,y+9.6,t-9.5,'#cec5b5','#7c8385',mat.islandHouse,.416);
  for(const h of [71,146,217])band(b,scale(r,.958),y+h,y+h+1.45,'#938a7b',mat.crownMetal);
  if(tier){
    for(let i=0;i<wall.length;i++){
      const [x,z]=wall[i], [u,v]=wall[(i+1)%wall.length];
      const n=Math.max(1,Math.round(Math.hypot(x-u,z-v)/8));
      for(let j=0;j<n;j++){
        const a=localFrame([x+(u-x)*j/n,z+(v-z)*j/n],-.289);
        band(b,rect(a,0,0,.95,1.07),y+9.65,t-9.45,ivory);
      }
    }
  }
  band(b,scale(r,.967),t-9.5,t-8.3,ivory);
  prism(b,scale(r,.88),t-8.3,t-5,'#818784','#8c8982',mat.recessGlass,.27);
  band(b,scale(r,.94),t-5,t-4.55,stone);
  for(const side of [-1,1]){
    const u=offset*side;
    band(b,rect(frame,u,-1,13.5,14),t-4.55,t-.35,stone,mat.crownMetal);
    band(b,rect(frame,u,-1,14,14.6),t-.35,t,ivory);
    lamps?.add(...up(frame(u,-1),t+.3),'#ff5244',1.13);
    if(tier===2)for(const v of [-4,2])
      cylinder(b,...frame(u,v),t,t+.074,2.28,2.28,'#9d9e96',14,0,'#666868');
  }
}

// Haiyun campus. The pitched northern wing is taller than the wide hall
// behind it. Only roof outlines are surveyed, the eaves are estimates.
function lab(b,r,y,t){
  const frame=localFrame([-1681.55,5160.9],.128);
  prism(b,r,y,t-5.5,'#ead6b7','#bdb39f',mat.hallWindow,.47);
  const north=rect(frame,-.4,0,53.5,12.05);
  prism(b,north,t-5.51,t-2.14,'#ded2ba','#ad6347',mat.hallWindow,.67,2.14,mat.pantile);
  band(b,rect(frame,-.4,0,54.1,12.55),t-2.5,t-2.13,ivory);
  const wing=rect(frame,-20.7,17.1,7.4,21.6);
  prism(b,wing,t-5.51,t-3.85,ivory,'#ae674a',mat.paleStone,.3,1.27,mat.pantile);
  band(b,rect(frame,1.3,16.9,32.7,15.7),t-5.52,t-5.26,'#b2a586',mat.railRoof);
  if (landmarkTier(b)===0)return;
  for(let k=0;k<4;k++)
    band(b,rect(frame,.7,8.1+k*.98,37.7,.16),t-5.52,t-5.06,'#939691');
  for(let k=-5;k<=5;k++)
    band(b,rect(frame,k*4.7,-6.22,.29,.46),t-5.54,t-2.26,ivory);
  for(let h=y+3.4;h<t-5.6;h+=3.35)band(b,scale(r,1.005),h,h+.2,ivory);
}

function halls(b,{kind,id,ring:r},y,t){
  const shed=kind==='shed',tier=landmarkTier(b);
  if(kind==='clinic'||kind==='school'){
    const clinic=kind==='clinic',walls=clinic?'#e7dac2':'#d1ccbc';
    const roof=clinic?'#a96147':'#839db4',ridge=r.length===4 ? 1.76 : 0;
    prism(b,r,y,t-ridge,walls,roof,mat.hallWindow,.34,ridge,clinic?mat.pantile:mat.railRoof,[],.008);
    if(tier){
      band(b,scale(r,1.008),t-ridge-.61,t-ridge-.25,ivory);
      for(let h=y+3.3;h<t-ridge-1;h+=3.6)band(b,scale(r,1.009),h,h+.25,ivory);
    }
    return;
  }
  const top=t-(shed?.48:1.1);
  prism(b,r,y,top,shed?'#c4c1b8':'#8da4ac',stone,shed?3:mat.office,.48);
  const color=shed?(id==='west'?'#987065':'#a1bccc'):'#e1d8c5';
  band(b,r,top,t,color,mat.railRoof);
  if(!tier)return;
  if(shed){
    const east=id==='east';
    const frame=east?localFrame([-3301,-7009],-.859):localFrame([-3934,-5853],-1.273);
    for(let i=-2;i<=2;i++){
      band(b,rect(frame,0,i*11,147,1.45),t,t+.12,'#d3e0e2',mat.crownMetal);
      if(tier===2)for(let j=-6;j<=6;j++)
        band(b,rect(frame,j*11.4,i*11,.29,1.62),t+.12,t+.21,'#adb4b7');
    }
  }else if(kind==='office'){
    const a=localFrame([1529,-5344],-.482);
    for(let j=-1;j<=1;j++)band(b,rect(a,0,j*16,7,9),t,t+.46,'#a4a499',mat.crownMetal);
  }else if(kind==='poolWing'){
    const a=localFrame([-5280.5,588.5],-.86);
    for(const j of [-1,0,1])band(b,rect(a,0,j*3,20,1.78),t,t+.16,'#7a9397',mat.railGlass);
  }else{
    const a=localFrame([-5268,642],-.036);
    band(b,rect(a,0,0,7.7,28),t,t+.28,'#ac7858',mat.pantile);
  }
}

function ballCourt(b,x,z,y){
  const a=localFrame([x,z],-.66),white='#e0e6e4';
  const stripe=(u,v,w,d)=>b.top(rect(a,u,v,w,d).map(p=>up(p,y+.047)),white);
  const blue=(r,h,c)=>b.top(r.map(p=>up(p,y+h)),c);
  blue(rect(a,0,0,18.3,31),.01,'#4364a8');
  for(const side of [-1,1]){
    blue(rect(a,0,side*11.1,4.9,5.8),.032,'#6d9dc2');
    stripe(0,side*14,15,.09);
    stripe(side*7.5,0,.09,28);
    stripe(0,side*8.2,4.9,.09);
    if(landmarkTier(b)) {
      cylinder(b,...a(0,15*side),y+.02,y+3.76,.092,.092,'#757875',8);
      band(b,rect(a,0,14.11*side,.14,1.94),y+3.38,y+3.5,white);
      band(b,rect(a,0,13.12*side,1.84,.09),y+2.92,y+4.01,white);
      cylinder(b,...a(0,12.8*side),y+3.04,y+3.09,.25,.25,'#d36532',12);
    }
  }
  stripe(0,0,15,.1);
  const c=ellipse(a,0,0,1.8,1.8,20);
  for(let i=0;i<c.length;i++)blue(segment(c[i],c[(i+1)%c.length],.095),.05,white);
}

// Over the treatment works east of Gaoqi. The green roofs have one common
// grade, independent of the elevation samples under each half of the site.
function roofGarden(b,id,y,plantings){
  const walk=(p,q,w)=>b.top(segment(p,q,w).map(c=>up(c,y+.022)),stone);
  if(id==='courts'){
    ballCourt(b,2165.7,-7835.1,y);ballCourt(b,2197,-7786.4,y);
    return;
  }
  const path=id==='north'
    ?[[2056,-8070],[2078,-8093],[2111,-8089],[2131,-8069],[2092,-8034],[2066,-8054],[2056,-8070]]
    :[[2096,-8007],[2137,-8041],[2198,-8008],[2224,-7959],[2278,-7912],[2309,-7869],[2263,-7858],[2228,-7837],[2180,-7865],[2147,-7938],[2096,-8007]];
  for(let i=1;i<path.length;i++)walk(path[i-1],path[i],3.7);
  const c=id==='north'?[2090,-8068]:[2191,-7946];
  for(let i=1;i<path.length;i+=2)walk(path[i],c,2.25);
  b.top(ellipse(localFrame(c),0,0,12,10,24).map(p=>up(p,y+.044)),ivory);
  if(id==='deck'){
    for(const [x,z]of [[2145,-7991],[2230,-7908]]){
      const frame=localFrame([x,z],-.66);
      band(b,rect(frame,0,0,8,32),y,y+.28,'#718d8b',mat.railGlass);
      if(landmarkTier(b))for(let j=-14;j<=14;j+=2)
        band(b,rect(frame,0,j,8.1,.12),y+.28,y+.37,ivory);
    }
  }
  if(plantings)for(const [x,z]of path.slice(1)){
    const p=[x+3.1,z-2.25];
    if(!alongWalk(p,path,2.25)&&!path.some((q,i)=>i%2&&alongWalk(p,[q,c],1.55)))
      plantings.push([p[0],y,p[1],5.9,3,.55]);
  }
}


const walks={
  community:[[-5420,1430],[-5402,1424],[-5374,1420],[-5342,1425],[-5301,1412],[-5266,1396]],
  sculpt:[[5811,308],[5823,277],[5845,258],[5849,220],[5888,159],[5894,118]],
  oldstage:[[-5422,2298],[-5396,2297],[-5373,2290]],
};
function alongWalk([a,c],path,halfWidth){
  return path.slice(1).some(([x,z],i)=>{
    const dx=x-path[i][0],dz=z-path[i][1];
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-a-t*dx,z-c-t*dz)<halfWidth;
  });
}

function park(b,site,geo,plantings,lamps){
  const {id,plots,osm}=site;
  const floor=(x,z)=>Math.max(geo.roadTerrainAt(x,z),geo.heightAt(x,z))+.16;
  const path=walks[id],rng=randomSource(osm),paved=id==='oldstage';
  for(const [outline,...holes] of plots){
    const v=[outline,...holes].map(r=>r.map(p=>new Vector2(...p)));
    const tri=ShapeUtils.triangulateShape(v[0],v.slice(1)),points=[outline,...holes].flat();
    for(const face of tri)paveFootprint(b,face.map(i=>points[i]),floor,paved?'#a59e8c':'#758e56',2,0);
    if(!plantings)continue;
    const x=outline.map(p=>p[0]),z=outline.map(p=>p[1]);
    for(let u=Math.min(...x)+3;u<Math.max(...x);u+=paved?10:8)
      for(let v=Math.min(...z)+3;v<Math.max(...z);v+=8){
        const a=u+rng()*4,c=v+rng()*4;
        if(!inRing(a,c,outline)||holes.some(h=>inRing(a,c,h))||rng()<.29)continue;
        if(!alongWalk([a,c],path,4))plantings.push([a,floor(a,c),c,(paved?3:5)+rng()*4,3+rng(),rng()]);
      }
  }
  for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i];
    paveFootprint(b,segment(p,q,paved?3.7:2.25),(...pt)=>floor(...pt)+.12,stone,3,mat.stone);
    const [x,z]=p,y=floor(x,z);
    if(paved)continue;
    cylinder(b,x+2,z+2,y-.7,y+2.87,.076,.063,'#4e5e57',6);
    cylinder(b,x+2,z+2,y+2.87,y+3.13,.29,.32,ivory,8,mat.canopyLight);
    lamps?.add(x+2,y+2.96,z+2,'#ffe0a4',.75);
  }
}

export function buildIslandRenewal(batch,geo,lamps,index,signs,plantings){
  for(const site of survey){
    const {id,ring:r,kind,h}=site;
    const center=mean(r);
    const y=kind==='ground'?5.96:geo.heightAt(...center);
    const low=Math.min(y,...r.map(p=>geo.heightAt(...p)))-.65;
    const t=y+h;
    drawLandmarkPart(batch,id,(b,first)=>{
      if(kind==='park')return park(b,site,geo,first?plantings:null,first?lamps:null);
      if(first)index.add(r,t);
      if(kind==='ground'){
        prism(b,r,low,t,'#95978b',green,mat.paleStone);
        roofGarden(b,id,t,first?plantings:null);
      }else if(kind==='lab'){
        lab(b,r,low,t);
      }else if(kind==='dijing'){
        residence(b,r,low,t,first?lamps:null);
      }else halls(b,site,low,t);
    },kind==='dijing'?1.55:1.08);
  }
}
