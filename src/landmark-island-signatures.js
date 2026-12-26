// Ground outlines come from the mapped bodies retired by city-layout.
// The two financial towers sit to the west of the IFC, not in Wutong.
import sites from './island-signature-sites.json' with {type:'json'};
import {cylinder, litSurface as finish, prism} from './scenery-mesh.js';
import {drawLandmarkPart,landmarkTier} from './landmark-detail.js';
import {ellipse,localFrame,rect} from './landmark-forms.js';
import {surveyedFootprintFilter} from './survey-footprints.js';

export const replacesSignature = surveyedFootprintFilter({
  bounds:[-3030,-5010,6250,610],retire:sites.map(s=>({rings:s.source ?? s.rings})),
});

const ivory = '#dbd6c8', silver = '#bdc9c9', slate = '#566971';
const middle = ring => [0,1].map(k=>ring.reduce((s,p)=>s+p[k],0)/ring.length);
const inset = (ring,s,centre=middle(ring)) => ring.map(p=>p.map((v,k)=>centre[k]+s*(v-centre[k])));
const block = (b,r,lo,hi,c,roof=c) => prism(b,r,lo,hi,c,roof,0,0,0,finish.railRoof);

function ribs(batch,ring,bottom,top,interval,color,depth=.6) {
  for(let i=0;i<ring.length;i++) {
    const [x,z]=ring[i], [a,b]=ring[(i+1)%ring.length];
    const length=Math.hypot(a-x,b-z), n=Math.round(length/interval);
    const frame=localFrame([x,z],Math.atan2(b-z,a-x));
    for(let j=1;j<n;j++) block(batch,rect(frame,length*j/n,0,.49,depth),bottom,top,color);
  }
}

function commercial(batch,ring,base,h,tier) {
  prism(batch,ring,base,base+h-.86,'#809197','#a8a59b',finish.shopfront,.53);
  block(batch,ring,base+h-.86,base+h,ivory);
  if(tier>0) for(let d=5;d<h-2;d+=5) block(batch,inset(ring,1.003),base+d,base+d+.35,ivory,null);
}

function finance(batch,site,base,h,tier) {
  const ring=site.rings[0], ifc=site.kind==='ifc';
  const [x,z]=middle(ring), frame=localFrame([x,z],ifc?.49:.434);
  const crown=base+h-(ifc?14:9);
  // Recessed entries, stone reveals and a glazed shaft with mechanical levels.
  prism(batch,ring,base,base+10,'#597381',silver,finish.shopfront,.64);
  const glass=ifc?'#507783':site.id==='portman-a'?'#647f8e':'#6b8494';
  prism(batch,ring,base+10,crown,glass,silver,finish.office,.73);
  for(const point of ring) {
    const post=localFrame(point,ifc?.49:.434);
    block(batch,rect(post,0,0,1.3,1.3),base,base+h-2.1,silver);
  }
  if(tier>0) {
    ribs(batch,ring,base+10,crown,tier===1?10:5,ifc?'#9db8bb':'#b3bdc2');
    for(const d of [10,67,133]) {
      const r=inset(ring,1.012);
      block(batch,r,base+d,base+d+2.3,slate,null);
      block(batch,r,base+d+2.3,base+d+2.7,silver,null);
    }
  }
  prism(batch,ring,crown,base+h-2.05,ifc?'#acbdc6':'#dde2df','#9fa9a6',finish.crownMetal,.3);
  if(ifc) {
    const disc=[x+3,z-2];
    cylinder(batch,...disc,base+h-2.05,base+h-.26,19.2,19.2,'#adb6b7',32,0,ivory);
    cylinder(batch,...disc,base+h-.26,base+h,17.2,17.2,'#d3d5d4',32,0,'#e7e4dc');
    if(tier>0) for(const side of [-1,1]) {
      block(batch,rect(frame,side*26.5,0,6,32),base+h-2.05,base+h-.57,slate,silver);
      for(let i=-3;i<=3;i++) block(batch,rect(frame,side*26.5,i*4,4.8,2.5),base+h-.57,base+h-.26,slate);
    }
  } else {
    block(batch,inset(ring,.96),base+h-2.05,base+h-1.35,ivory,slate);
    block(batch,inset(ring,.78),base+h-1.35,base+h,silver,'#e0e1db');
    if(tier===2) for(let k=-2;k<=2;k++)
      block(batch,rect(frame,k*5.4,0,.09,29),base+h-.04,base+h,'#adb6b5');
  }
}

function atrium(batch,ring,base,h,tier) {
  const frame=localFrame([-2248,-4907],-.185), top=base+h;
  prism(batch,ring,base,top-2.8,'#c6ae99','#989994',finish.office,.18);
  const rim=rect(frame,0,0,75,143), roof=rect(frame,0,0,46,112);
  block(batch,rim,top-2.8,top-2.52,slate);
  prism(batch,roof,top-2.52,top-1.4,ivory,'#78a0a4',0,0,0,finish.railGlass);
  block(batch,rect(frame,0,-81,56,14),top-2.8,top,ivory);
  if(!tier)return;
  ribs(batch,ring,base+3,top-2.8,9,ivory,1.05);
  for(let y=6;y<36;y+=7.35) block(batch,inset(ring,1.006),base+y,base+y+.44,ivory,null);
  for(const side of [-1,1]) for(let i=-6;i<=6;i++) {
    block(batch,rect(frame,side*30,i*9.7,8,7),top-2.5,top-.65,'#849599','#b5bfbd');
    if(tier===2) cylinder(batch,...frame(side*30,i*9.7),top-.65,top-.45,2.36,2.36,slate,10);
  }
  for(let i=-6;i<=6;i++) block(batch,rect(frame,0,i*8.4,46.4,.2),top-1.4,top-1.16,silver);
  for(let i=-2;i<=2;i++) block(batch,rect(frame,8*i,0,.23,112),top-1.4,top-1.12,silver);
}

function panji(batch,ring,base,h,tier,parapet) {
  prism(batch,ring,base,base+6,'#777970',ivory,finish.shopfront,.4);
  prism(batch,ring,base+6,base+h-2,'#ac9e93','#8a9290',finish.office,.3);
  prism(batch,ring,base+h-2,base+h,ivory,'#898984',0,0,0,finish.railRoof,
    [parapet]);
  if(tier) {
    ribs(batch,ring,base+5.8,base+h,tier===2?3.9:8,'#e5d9c5',.88);
    for(const [x,z,a,len] of [[-951,-506,1.04,36],[-913,-480,.32,45],[-874,-477,-1.26,26]]) {
      const frame=localFrame([x,z],a);
      for(let i=-.36*len;i<.45*len;i+=6)
        block(batch,rect(frame,i,0,4.6,7.4),base+h-2,base+h-.34,'#747977','#b9b9ac');
    }
  }
}

function lakeHotel(batch,ring,base,h,tier) {
  // The mapped height describes the podium. Approximate the upper floors
  // separately and preserve the swept three-part roof visible from the lake.
  commercial(batch,ring,base,20.5,tier);
  const frame=localFrame([-2975,521],-.36);
  const tower=ellipse(frame,0,0,31,38,48);
  prism(batch,tower,base+20.5,base+h-9,'#8c9088','#798989',finish.office,.32);
  if(tier) {
    for(let i=0;i<48;i+=(tier===2?1:3)) {
      const a=i*Math.PI/24;
      const p=frame(31*Math.cos(a),38*Math.sin(a));
      cylinder(batch,...p,base+20.5,base+h-8,.32,.32,ivory,6);
    }
    for(let i=0;i<4;i++)block(batch,inset(tower,1.01),base+23+i*18,base+23.42+i*18,ivory,null);
  }
  for(let k=0;k<3;k++){
    const fan=[frame(0,0)];
    for(let i=0;i<=16;i++) {
      const a=(k*16+i)*Math.PI/24;
      fan.push(frame(31*Math.cos(a),38*Math.sin(a)));
    }
    const top=base+h-k*2.1;
    prism(batch,fan,base+h-9,top-.7,'#7a9ca0','#738688',finish.railGlass);
    block(batch,fan,top-.7,top,ivory,'#84a5a9');
    if(tier) {
      const p=fan[1],q=fan[0],a=Math.atan2(p[1]-q[1],p[0]-q[0]),d=Math.hypot(p[1]-q[1],p[0]-q[0]);
      block(batch,rect(localFrame(q,a),d/2,0,d,.88),top-.03,top+.01,ivory);
    }
  }
}

export function buildIslandSignatures(batch,geo,lamps,index) {
  for(const site of sites) drawLandmarkPart(batch,site.name,(part,initial)=>{
    const ring=site.rings[0], h=site.height, tier=landmarkTier(part);
    const elevations=ring.map(p=>geo.heightAt(...p)).sort((a,b)=>a-b);
    const base=elevations[elevations.length>>1];
    block(part,ring,elevations[0]-.5,base,'#8c8e86',null);
    switch(site.kind) {
      case 'atrium': atrium(part,ring,base,h,tier); break;
      case 'panji': panji(part,ring,base,h,tier,site.parapet); break;
      case 'lake': lakeHotel(part,ring,base,h,tier); break;
      case 'court': commercial(part,ring,base,h,tier); break;
      default: finance(part,site,base,h,tier);
    }
    if(initial) {
      index.add(ring,base+h);
      if(h>80) for(const p of (site.kind==='lake'?[[-2975,521]]:[ring[0],ring[2]]))
        lamps.add(p[0],base+h+.25,p[1],'#ff4538',1.25);
    }
  },1.45);
}
