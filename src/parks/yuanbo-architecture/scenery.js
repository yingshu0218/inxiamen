import { foundation, localFrame, paveFootprint, rect, sweptRoof, up } from '../../landmark-forms.js';
import { drawLandmarkPart, landmarkTier } from '../../landmark-detail.js';
import { cylinder, groundY, litSurface, mix, prism, TAU } from '../../scenery-mesh.js';
import { expoGround } from '../yuanbo-ground/layout.js';
import { buildExpoExhibitions } from './exhibitions.js';
import { expoArchitectureSites, hallShells, hallSkylight, moonPlatform } from './layout.js';

export { expoArchitecturePlantingGap, expoArchitectureSites, expoArchitectureViews } from './layout.js';

const plaster = '#c9bdab', stone = '#a8a194', roofGrey = '#565b56';
const hallCaps = ['#d2c7ac','#ccc1a7','#c8bea5'];
const moonGlass = ['#729889','#7b9f90','#628777','#82a395','#6e9081'];

function grade(geo, ring) {
  const centre = ring.reduce(([x,z],p)=>[x+p[0]/ring.length,z+p[1]/ring.length],[0,0]);
  const middle = ring.map((a,i)=>a.map((p,j)=>(p+ring[(i+1)%ring.length][j])*.5));
  return Math.max(...[...ring,...middle,centre].map(p=>groundY(geo,...p)));
}

function loftShell(batch, frame, rows, base, tier, glass = false) {
  const across = tier === 0 ? 1 : tier === 1 ? 2 : 4;
  const point = (i,t) => {
    const [a,b]=rows[i];
    const shoulder = Math.sin(Math.PI*t) * (glass ? .9 : 1.65);
    return up(frame(mix(a[0],b[0],t),mix(a[1],b[1],t)),base+mix(a[2],b[2],t)+shoulder);
  };
  const wall = (p,q,skin) => {
    const low=(v,y)=>[v[0],y,v[2]];
    const bottom=base+.25;
    batch.face([low(p,base-.38),low(q,base-.38),low(q,bottom),low(p,bottom)],stone);
    batch.face([low(p,bottom),low(q,bottom),low(q,q[1]-.32),low(p,p[1]-.32)],skin,
      tier===0 ? 0 : glass ? litSurface.ferryGlass : litSurface.studioRibbon, .35);
    batch.face([p,q,low(q,q[1]-.32),low(p,p[1]-.32)],glass?'#6a8781':'#d7cdb5',litSurface.crownMetal);
  };
  for(let i=0;i<rows.length-1;i++) {
    for(let n=0;n<across;n++) {
      const a=n/across,b=(n+1)/across;
      batch.top([point(i,a),point(i+1,a),point(i+1,b),point(i,b)],
        glass ? (i%2?'#627d78':'#708b84') : hallCaps[Math.floor(i/3)],
        glass?litSurface.ferryGlass:litSurface.studioRoof);
    }
    wall(point(i,0),point(i+1,0),glass?'#657d77':'#a0afab');
    wall(point(i,1),point(i+1,1),glass?'#59736b':'#9ba7a0');
  }
  for(const i of [0,rows.length-1])wall(point(i,0),point(i,1),glass?'#526e66':'#819393');
}

function mainHall(batch, geo, site, obstacles, register) {
  const tier=landmarkTier(batch), {frame,footprints}=site;
  const base=grade(geo,footprints.flat())+.19;
  for(const [i,shell] of hallShells.entries()) {
    foundation(batch,geo,footprints[i],base,'#aea794','#c4bcaa');
    loftShell(batch,frame,shell,base,tier);
    if(register)obstacles.add(footprints[i],base+Math.max(...shell.flat().map(p=>p[2]))+1.65);
  }
  // The lower glazing joins the shells in plan. The south entry remains below
  // both outer roof edges, and reads as a recess from the square.
  loftShell(batch,frame,hallSkylight,base,tier,true);
  if(register)obstacles.add(footprints[2],base+16.3);
  if(tier===2) {
    for(const [u,v] of [[-36,-22],[-32,-24],[-28,-25]]) {
      const p=frame(u,v), y=base+mix(8.7,10.3,(u+38)/18)+.6;
      cylinder(batch,...p,y,y+.55,1.15,1.04,'#b2b1a1',9,0,'#7f8e87',litSurface.studioRoof);
    }
  }
}

function courtBuilding(batch,geo,frame,piece,foundationRing,palette,obstacles,register) {
  const {at:[u,v],size:[w,d],eave,rise,kind}=piece;
  const tier=landmarkTier(batch), covered=kind==='gate'||kind==='gallery';
  const y=grade(geo,foundationRing)+.17;
  const [trim,columns,roof,walls]=palette;
  const pad=rect(frame,u,v,w+.32,d+.34);
  foundation(batch,geo,pad,y,walls,plaster);
  if(!covered) {
    const body=rect(frame,u,v,w-.95,d-.90);
    prism(batch,body,y,y+eave-.33,walls,null);
    if(register)obstacles.add(body,y+eave+rise+.45);
  }

  const longAlongX=w>=d, long=longAlongX?w:d, short=longAlongX?d:w;
  const axis=(s,t)=>longAlongX?frame(u+s,v+t):frame(u-t,v+s);
  if(tier!==0 || covered) {
    const rows=Math.max(2,Math.round(long/(tier===2?3.5:5.7)));
    const t=short*.5-(covered?.45:.23);
    for(const side of [-1,1])for(let n=0;n<=rows;n++) {
      const s=(n/rows-.5)*(long-1.3),p=axis(s,side*t),r=kind==='hall'?.22:.15;
      if(tier===2) {
        prism(batch,rect(axis,s,side*t,r*2.7,r*2.7),y,y+.25,stone,plaster);
        cylinder(batch,...p,y+.25,y+eave-.3,r,r*.86,columns,6);
      }
      else prism(batch,rect(axis,s,side*t,r*1.6,r*1.6),y,y+eave-.3,columns);
      if(register&&covered)obstacles.add(rect(axis,s,side*t,r*1.8,r*1.8),y+eave-.32);
    }
    for (const side of [-1,1]) {
      prism(batch,rect(axis,0,side*t,long-.75,.29),y+eave-.79,y+eave-.33,columns);
      if(tier!==2 || covered)continue;
      const step=(long-1.3)/rows;
      for (let i=0;i<rows;i++) {
        const s=(i+.5-rows*.5)*step;
        prism(batch,rect(axis,s,side*(short*.5-.435),step*.55,.08),y+1.18,y+eave-.96,
          '#65594b','#736456',kind==='hall'?litSurface.islandHouse:litSurface.mediaStone,.31);
      }
    }
  }
  const eaves=y+eave;
  prism(batch,rect(axis,0,0,long+.04,short+.05),eaves-.39,eaves,trim);
  if(tier===2&&(kind==='hall'||kind==='gate')) {
    sweptRoof(batch,axis,0,0,long+.4,short+.35,eaves,rise,roof,trim,kind==='hall'?.37:.25);
  } else {
    prism(batch,rect(axis,0,0,long+.4,short+.35),eaves-.09,eaves,trim,roof,0,.4,rise,litSurface.glazedTile,[],0);
  }
}

function court(batch,geo,site,obstacles,register) {
  const academy=site.island==='education';
  const palette=academy ? ['#6b5445','#814a36',roofGrey,'#b0a794'] : ['#6e5948','#8e5541','#666056','#b2a28b'];
  for(const [i,piece] of site.buildings.entries()) {
    courtBuilding(batch,geo,site.frame,piece,site.footprints[i],palette,obstacles,register);
  }
  if(academy) {
    // The survey shows four planted panels and the clear central link between
    // the library and middle gate. Keep the two entrance yards open.
    for(const u of [-8.7,8.7])for(const v of [3.8,11.8]) {
      const edge=rect(site.frame,u,v,10.6,6), top=grade(geo,edge)+.24;
      foundation(batch,geo,edge,top,'#a5a08c','#7d865b');
    }
    const walk=rect(site.frame,0,6.1,5,21);
    paveFootprint(batch,walk,(x,z)=>groundY(geo,x,z)+.11,'#aba28b',1);
  } else {
    const cross=rect(site.frame,0,4.7,25,3.8);
    paveFootprint(batch,cross,(x,z)=>groundY(geo,x,z)+.1,'#a59b85',1);
  }
}

function buildMoon(batch, geo, site, obstacles, register) {
  const tier=landmarkTier(batch), {frame,point}=site;
  const base=geo.waterAt?.(...point)?.h ?? expoGround.datum;
  const y=base+14, n=tier===0?32:tier===1?48:64;
  const rim=(angle,r,side)=>{
    const depth=1.1+2.35*Math.pow((1-Math.sin(angle))*.5,1.65);
    return up(frame(r*Math.cos(angle),side*depth*(r===18?.96:1)),y+r*Math.sin(angle));
  };
  const glass=litSurface.greenGlass;
  for(let i=0;i<n;i++) {
    const a=TAU*i/n,b=TAU*(i+1)/n;
    for(const side of [-1,1]) {
      const oa=rim(a,18,side), ob=rim(b,18,side), ia=rim(a,11,side), ib=rim(b,11,side);
      if(tier===0)batch.face([oa,ob,ib,ia],moonGlass[i%moonGlass.length],glass);
      else {
        const mid=rim((a+b)*.5,14.55,side);
        for(const [j,p,q] of [[0,oa,ob],[1,ob,ib],[2,ib,ia],[3,ia,oa]]) {
          batch.face([p,q,mid],moonGlass[(i+j*2)%moonGlass.length],glass,.22);
        }
        const join=(p,q,t)=>p.map((v,k)=>mix(v,q[k],t));
        batch.face([join(oa,ia,.012),join(ob,ib,.012),join(ob,ib,.032),join(oa,ia,.032)],'#496f66',0);
        if(tier===2)batch.face([oa,join(oa,ob,.09),join(ia,ib,.09),ia],'#416960',0);
      }
    }
    for(const r of [11,18])batch.face([rim(a,r,-1),rim(b,r,-1),rim(b,r,1),rim(a,r,1)],'#628477',glass);
  }
  for(const u of [-10.2,10.2]) {
    const support=rect(frame,u,.05,1.35,2.6);
    prism(batch,support,base-2,base+1.5,'#505956','#67716a');
    if(register)obstacles.add(support,base+1.5);
  }
  const platformTop=Math.max(2.65,grade(geo,moonPlatform)+.18);
  foundation(batch,geo,moonPlatform,platformTop,'#a8a08d','#c5b99c');
  const [a,b]=moonPlatform;
  const rail=localFrame([(a[0]+b[0])*.5,(a[1]+b[1])*.5],Math.atan2(b[1]-a[1],b[0]-a[0]));
  const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
  prism(batch,rect(rail,0,.55,length-1,.17),platformTop+.92,platformTop+1.13,'#c6c1ae','#d6d1bc');
  for(let s=-length*.5+1;s<length*.5-1;s+=tier===2?2.7:5.4) {
    prism(batch,rect(rail,s,.55,.18,.21),platformTop,platformTop+1.13,'#b6b28f','#d6d1bc');
  }
}

export function buildExpoArchitecture(batch,geo,_lamps,obstacles,signs,_plantings,selected) {
  const [hall,jiayin,academy,moon]=expoArchitectureSites;
  for(const [site,draw,scale] of [[hall,mainHall,1.45],[jiayin,court,1],[academy,court,1.3],[moon,buildMoon,1.1]]) {
    if (selected && !selected.has(site.id)) continue;
    drawLandmarkPart(batch,site.name,(part,register)=>draw(part,geo,site,obstacles,register),scale);
  }
  buildExpoExhibitions(batch,geo,obstacles,signs,selected);
}
