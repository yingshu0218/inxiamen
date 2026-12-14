import {cylinder,groundY,litSurface,prism} from './scenery-mesh.js';
import {ellipse,localFrame,rect,up} from './landmark-forms.js';
import {mallA,mallNorth,headquarters,hotel,meetingHall,musicFrame,musicRing,hallD,dFrame,mallFrame,northCourt} from './jfc-layout.js';

const glass='#718c95', stone='#d9d3c3', silver='#c5caca';
const level=(geo,ring)=>ring.map(p=>groundY(geo,...p)).sort((a,b)=>a-b)[ring.length>>1];
function inset(ring,x,z,s) {return ring.map(([px,pz])=>[x+(px-x)*s,z+(pz-z)*s]);}

function glassGallery(batch,index,geo,a,b,width,above) {
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const xy=localFrame([(a[0]+b[0])/2,(a[1]+b[1])/2],Math.atan2(b[1]-a[1],b[0]-a[0]));
  const ring=rect(xy,0,0,length,width), y=Math.max(groundY(geo,...a),groundY(geo,...b))+above;
  prism(batch,ring,y,y+.55,silver,null);
  prism(batch,ring,y+.55,y+3.65,glass,null,litSurface.railGlass);
  prism(batch,ring,y+3.65,y+4.05,stone,stone);
  index.add(ring,y+4.05);
}

export function buildJfc(batch,geo,lamps,index) {
  for(const [i,ring] of [mallA,...mallNorth].entries()) {
    const base=level(geo,ring),top=base+[20,23,27][i];
    prism(batch,ring,Math.min(...ring.map(p=>groundY(geo,...p)))-.5,top-1.4,'#968576',null,litSurface.shopfront);
    prism(batch,ring,top-1.4,top,stone,'#9d9d96',0,0,0,litSurface.railRoof);
    const x=ring.reduce((s,p)=>s+p[0],0)/4,z=ring.reduce((s,p)=>s+p[1],0)/4;
    const frame=localFrame([x,z],i===0?.496:.402);
    for(const side of [-1,1]) {
      const roof=rect(frame,side*(i===0?18:6),0,i===0?28:8,i===0?78:43);
      prism(batch,roof,top,top+1.3,silver,side>0?'#e9e4da':'#a3b6b8',0,0,0,litSurface.railRoof);
    }
    index.add(ring,top+1.3);
  }
  const court=level(geo,northCourt);
  prism(batch,northCourt,court-.6,court+.24,'#ac9e8d','#bba995',0,0,0,17);
  // The commercial court stays open. The projecting glass gallery hugs the C-side facade.
  glassGallery(batch,index,geo,[6287.2,294],[6274.4,326.5],3.1,8.5);
  const courtFrame=localFrame([6272,305],.399);
  for (const side of [-1,1]) {
    for(let i=0;i<4;i++) {
      const step=rect(courtFrame,side*(6.2+i*.72),0,.74,34);
      prism(batch,step,court+.22,court+.43+i*.24,'#af9c86','#d6c2a7');
    }
  }
  const base=level(geo,headquarters),height=219.4;
  const crown=inset(headquarters,6235,370,.86);
  prism(batch,headquarters,base-.6,base+height-10,glass,null,litSurface.office,.24);
  for(const i of [0,2,4,6,8]) {
    const a=headquarters[i],b=headquarters[(i+1)%headquarters.length];
    const tip=[a[0]+(b[0]-a[0])*.075,a[1]+(b[1]-a[1])*.075];
    const facet=[a,tip,...inset([tip,a],6235,370,1.028)];
    prism(batch,facet,base+7,base+height-10,'#c6d0ce',silver);
  }
  prism(batch,headquarters,base+height-10,base+height-6,'#aababc',silver,litSurface.railGlass);
  prism(batch,crown,base+height-6,base+height,'#97a7a9','#c8c9ba',litSurface.crownMetal);
  cylinder(batch,6234,372,base+height,base+height+.16,16.7,16.7,'#a4aba1',32,0,'#e4ddc3');
  cylinder(batch,6234,372,base+height+.16,base+height+.19,15.7,15.7,'#a4aba1',32,0,'#9ba9a1');
  for(const [u,v,w,d] of [[0,0,5,1],[-2.5,0,1,8],[2.5,0,1,8]])
    prism(batch,rect(localFrame([6234,372],.48),u,v,w,d),base+height+.19,base+height+.26,stone,stone);
  index.add(headquarters,base+height+.26);
  for(const u of [-22,0,22]) {const [x,z]=mallFrame(u,43);lamps.add(x,base+4,z,'#ffdfb8',1.5);}
}

export function buildConferenceHotel(batch,geo,lamps,index) {
  const base=level(geo,hotel);
  prism(batch,hotel,base-2,base+8.8,glass,stone,litSurface.railGlass);
  // Match the narrowing, curved guest wing. Each transverse pair runs from the arrival to the sea side.
  const sections=[[0,13],[1,12],[2,11],[3,10],[4,9],[5,8],[6,7]];
  const wing=(width,trim)=> {
    const rows=sections.map(([l,r],i)=>{
      const a=hotel[l],b=hotel[r];
      const t=trim && (i===0 || i===sections.length-1) ? .34 : 0;
      const [al,ar]=sections[i===0?1:sections.length-2];
      return [-1,1].map(side=>a.map((v,k)=>{
        const q=(v+b[k])/2+side*width*(b[k]-v)/2;
        return q*(1-t)+t*(hotel[al][k]+hotel[ar][k])/2;
      }));
    });
    return rows.map(r=>r[0]).concat(rows.toReversed().map(r=>r[1]));
  };
  const body=wing(.69,false),balconies=wing(.83,false);
  prism(batch,body,base+8.8,base+43.6,'#819799',null,litSurface.hallWindow);
  for(let i=0;i<9;i++) {
    const floor=base+10.7+i*4;
    prism(batch,balconies,floor,floor+.66,stone,'#bfbcae');
  }
  prism(batch,body,base+43.6,base+44.6,stone,'#96a27c');
  prism(batch,wing(.43,true),base+44.6,base+46.1,silver,'#e0e1d5');
  index.add(hotel,base+8.8);index.add(balconies,base+46.1);
  const mb=level(geo,meetingHall);
  prism(batch,meetingHall,mb-2,mb+19.5,'#9bafa9','#9b9e81',litSurface.railGlass);
  const frame=localFrame([5923,751],.429);
  const roof=rect(frame,-9,0,48,172);
  prism(batch,roof,mb+19.5,mb+25.8,stone,'#deded0',0,0,0,litSurface.railRoof);
  for(let i=-3;i<=3;i++)prism(batch,rect(frame,-9,i*3.6,43,1.3),mb+25.8,mb+26.6,stone,'#a5b5b3');
  index.add(meetingHall,mb+19.5);index.add(roof,mb+26.6);
  const floor=level(geo,musicRing);
  prism(batch,musicRing,floor-1,floor+7.8,glass,null,litSurface.railGlass);
  let prev=musicRing.map(p=>up(p,floor+7.8));
  for(let j=1;j<=9;j++) {
    const t=j*Math.PI/19,r=Math.cos(t);
    const ring=ellipse(musicFrame,0,0,21.5*r,31*r,32).map(p=>up(p,floor+7.8+18*Math.sin(t)));
    for(let i=0;i<32;i++)batch.top([prev[i],prev[(i+1)%32],ring[(i+1)%32],ring[i]],'#cbd0c7',litSurface.railRoof);
    prev=ring;
  }
  batch.top(prev,silver);index.add(musicRing,floor+25.8);
}

export function buildWestHall(batch,geo,index,tier=2) {
  const base=level(geo,hallD);
  const panel=(u,v,w,d,lo,hi,wall,roof,style=0,roofStyle=0)=>
    prism(batch,rect(dFrame,u,v,w,d),base+lo,base+hi,wall,roof,style,.42,0,roofStyle);
  prism(batch,hallD,Math.min(...hallD.map(p=>groundY(geo,...p)))-.75,base+23.4,
    '#708894','#c1c6c2',litSurface.railGlass,.42,0,litSurface.railRoof);
  // West elevation: groups of pale vertical blades with exposed glazing between them.
  for(const [from,to] of [[-105,-77],[-59,31],[56,102]]) {
    const n=Math.ceil((to-from)/(tier===0?8:4.7));
    for(let i=0;i<n;i++) panel(-43.38,from+(i+.5)*(to-from)/n,1.05,2.4,2.5,23.5,
      '#d5c9b8',stone,litSurface.paleStone);
  }
  for(const side of [-1,1]) {
    panel(side*20,0,38.5,215,23.4,24.05,silver,'#d7dcdb',0,litSurface.railRoof);
    if(tier>0) for(const [i,v] of [-88,-58,-19,18,53,86].entries()) {
      const w=i%3===0?22:14;
      panel(side*(37-w/2),v,w,1.35,24.05,24.7,'#a2b0af','#d1d7d4');
      panel(side*(37-w),v+1.5,1.6,4.35,24.05,24.8,'#a2b0af','#d1d7d4');
    }
  }
  index.add(hallD,base+24.8);
}
