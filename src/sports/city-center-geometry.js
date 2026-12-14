import { cylinder, groundY, litSurface, mix, prism } from '../scenery-mesh.js';
import { localFrame, paveFootprint, rect, up } from '../landmark-forms.js';
import { pathTube } from '../landmark-haicang.js';
import { indoorTennis, stadiumEntrances, tennisCourts, tennisFrame } from './city-center-layout.js';

const concrete='#c7c6bb', tread='#8b504c';

export function stadiumSteps(batch, geo, s, h, near) {
  const [x,,z]=s.pt(s.outer,0);
  const xy=localFrame([x,z],Math.atan2(s.dz,s.dx));
  const landing=h+4.8, ground=groundY(geo,...xy(11,0))+.18;
  const runs=near?12:5;
  const branch=side=>{
    for(let i=0;i<runs;i++){
      const t=(i+.5)/runs;
      const top=mix(landing,ground,t);
      prism(batch,rect(xy,2+9*t,side*(1.15+2.6*t),9/runs+.06,2.4),
        top-.54,top,concrete,tread,litSurface.paleStone);
    }
    if(near)for(const rail of [-1,1]){
      pathTube(batch,[up(xy(2,side*1.15+rail*1.28),landing+.83),
        up(xy(11,side*3.75+rail*1.28),ground+.83)],.13,concrete,5);
    }
  };
  prism(batch,rect(xy,1,0,2.3,4.7),landing-.56,landing,concrete,tread);
  for(const side of [-1,1])branch(side);
  const pier=rect(xy,2,0,.8,1.05);
  prism(batch,pier,Math.min(...pier.map(p=>groundY(geo,...p)))-.3,landing-.16,concrete);
}

export function stadiumScoreboard(batch, xy, h, obstacles, register) {
  const v=97.6, outer=rect(xy,0,v,22.4,1.8);
  for(const u of [-9.9,-3.3,3.3,9.9]){
    prism(batch,rect(xy,u,v,1.1,1.45),h+5.1,h+14.2,concrete,null,litSurface.paleStone);
  }
  prism(batch,outer,h+12.65,h+21.4,'#c7c9bd','#d1d1c5',litSurface.paleStone);
  const face=(width,offset,bottom,top,color)=>batch.face([
    up(xy(-width/2,v-offset),h+bottom),up(xy(-width/2,v-offset),h+top),
    up(xy(width/2,v-offset),h+top),up(xy(width/2,v-offset),h+bottom),
  ],color);
  face(20.3,.926,13.16,20.78,'#596970');
  face(15.36,.969,13.49,20.21,'#456571');
  if(register)obstacles.add(outer,h+21.4);
}

export function stadiumEntryPaths(batch, geo, signs, register) {
  for(const {name,ring,ends:[a,b]} of stadiumEntrances){
    paveFootprint(batch,ring,(x,z)=>groundY(geo,x,z)+.13,'#b7b2a1',2);
    const h=Math.max(groundY(geo,...a),groundY(geo,...b));
    const xy=localFrame(a,Math.atan2(b[1]-a[1],b[0]-a[0])), span=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(const u of [0,span]){
      prism(batch,rect(xy,u,0,.53,.63),h-.65,h+2.49,'#b3b0a3',null,litSurface.paleStone);
    }
    prism(batch,rect(xy,span/2,0,span+.56,.61),h+2.12,h+3.1,'#737c75','#9da39a');
    if(register){
      signs.push({label:name,a:xy(1,.32),b:xy(span-1,.32),y:h+2.24,height:.64,ink:'#f3ebd8'});
    }
  }
}

function tennisCourt(batch, geo, ring, tier) {
  const [a,b,c]=ring, h=Math.max(...ring.map(p=>groundY(geo,...p)))+.20;
  const [x,z]=a.map((p,i)=>(p+c[i])/2);
  const xy=localFrame([x,z],Math.atan2(b[1]-a[1],b[0]-a[0]));
  prism(batch,ring,h-1.6,h,'#7c8585','#426688');
  for(const [w,d,y,color] of [[11,23.77,h+.015,'#d7d9ca'],[10.74,23.51,h+.022,'#3f567b']])
    batch.top(rect(xy,0,0,w,d).map(p=>up(p,y)),color);
  const paint=(u,v,w,d)=>batch.top(rect(xy,u,v,w,d).map(p=>up(p,h+.035)),'#d7d9ca');
  for(const sign of [-1,1]){
    paint(sign*4.12,0,.1,23.77);
    paint(0,sign*6.40,8.23,.1);
  }
  paint(0,0,.1,12.8);
  if(!tier)return;
  const net=[up(xy(-6.3,0),h+.12),up(xy(6.3,0),h+.12),
    up(xy(6.3,0),h+1.01),up(xy(-6.3,0),h+1.01)];
  batch.face(net,'#4e5862');
  batch.face(net.toReversed(),'#4e5862');
  pathTube(batch,[net[2],net[3]],.026,'#d9ddd6',5);
}

export function buildCitySportsTennis(batch,geo,obstacles,signs,tier,register) {
  const base=Math.max(...indoorTennis.map(p=>groundY(geo,...p)))+.16;
  const [a,b,c]=indoorTennis;
  const dx=b[0]-a[0], dz=b[1]-a[1], width=Math.hypot(dx,dz);
  const xy=localFrame(a,Math.atan2(dz,dx));
  const depth=Math.hypot(c[0]-b[0],c[1]-b[1]);
  prism(batch,indoorTennis,base-1.0,base+8.45,'#a5a491',null,litSurface.shopfront);
  for(const start of [0,depth/2]){
    const tip=start+depth/2, mid=(start+tip)/2;
    const p=(u,v,height)=>up(xy(u,v),base+height);
    batch.top([p(0,start,8.45),p(width,start,8.45),p(width,mid,10.8),p(0,mid,10.8)],
      '#c1c0ab',litSurface.railRoof);
    batch.top([p(0,mid,10.8),p(width,mid,10.8),p(width,tip,8.45),p(0,tip,8.45)],
      '#b6b8a4',litSurface.railRoof);
    for (const [u,reverse] of [[0,true],[width,false]]){
      const end=[p(u,start,8.45),p(u,tip,8.45),p(u,mid,10.8)];
      batch.face(reverse?end.toReversed():end,'#aaad9f');
    }
  }
  const canopy=rect(xy,width*.67,depth+.72,10,2.6);
  prism(batch,canopy,base+3.45,base+3.9,'#999a8d','#cbcabb',litSurface.railEave);
  if(register){
    obstacles.add(indoorTennis,base+10.8);
    obstacles.add(canopy,base+3.9);
    signs.push({label:'网球馆',a:xy(width*.53,depth+2.07),b:xy(width*.81,depth+2.07),y:base+3.48,height:.37,ink:'#f3ebd8'});
  }
  for(const ring of tennisCourts)tennisCourt(batch,geo,ring,tier);
  if(tier){
    const fence=[[-27,-19.7],[41,-19.7],[41,19.7]].map(p=>tennisFrame(...p));
    for(const [x,z] of fence)cylinder(batch,x,z,groundY(geo,x,z),groundY(geo,x,z)+3.3,.11,.08,'#596a67',6);
    pathTube(batch,fence.map(p=>up(p,groundY(geo,...p)+3.25)),.045,'#667873',5);
  }
}
