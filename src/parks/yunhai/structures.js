import {drawLandmarkPart,landmarkTier} from '../../landmark-detail.js';
import {pathTube} from '../../landmark-haicang.js';
import {box,cylinder} from '../../scenery-mesh.js';
import {yunhaiBridges} from './bridges.js';

const mix=(a,b,t)=>a+(b-a)*t;
const paint='#c6c8bc',steel='#dddccd',concrete='#aeb0a2';
const location=(p,side=0,rise=0)=>[p.x+p.rx*side,p.y+rise,p.z+p.rz*side];
export function trailStation(rows,s){
  let lo=0,hi=rows.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(rows[mid].s<=s)lo=mid;else hi=mid;}
  const a=rows[lo],b=rows[hi],t=Math.min(1,Math.max(0,(s-a.s)/(b.s-a.s)));
  return {s,x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),y:mix(a.y,b.y,t),rx:mix(a.rx,b.rx,t),rz:mix(a.rz,b.rz,t)};
}
const curve=(n,point)=>Array.from({length:n+1},(_,i)=>point(i/n));

function bearing(batch,geo,p,depth,{radius=.48,side=0}={}){
  const [x,y,z]=location(p,side,-depth),floor=geo.roadTerrainAt(x,z);
  if(y-floor<.55)return;
  cylinder(batch,x,z,floor-.2,y,.94*radius,1.18*radius,concrete,8);
  box(batch,x,z,radius*2.7,radius*2.7,y-.37,y+.026,concrete,steel);
}

function buyun(batch,geo,bridge,row,tier){
  const [start,end]=bridge.main;
  const n=tier===2?15:tier===1?10:6;
  const depth=t=>.62+5.7*4*t*(1-t);
  for(const side of [-1,1]){
    const edge=t=>row(mix(start,end,t));
    const top=t=>location(edge(t),side*1.52,-.53);
    const bottom=t=>location(edge(t),side*1.10,-depth(t));
    pathTube(batch,curve(n,bottom),.16,'#7f8e78',5);
    for(let i=0;i<n;i++){
      const a=i/n,b=(i+1)/n;
      pathTube(batch,[top(a),bottom(b)],tier?.095:.15,'#99a28b',4);
      if(tier===2)pathTube(batch,[bottom(a),top(b)],.064,'#9b9f88',4);
    }
  }
  for(const s of [start,end])bearing(batch,geo,row(s),.60,{radius:.71});
}

function yuanshan(batch,geo,bridge,row,tier){
  const [start,end]=bridge.main,a=row(start),b=row(end),middle=row((start+end)/2);
  const dx=b.x-a.x,dz=b.z-a.z,scale=Math.hypot(dx,dz);
  const nx=-dz/scale,nz=dx/scale;
  const towardsDeck=Math.sign(nx*(middle.x-(a.x+b.x)/2)+nz*(middle.z-(a.z+b.z)/2))||1;
  const arch=t=>{
    const peak=29*4*t*(1-t),lean=towardsDeck*(-3.9-peak*.43);
    return [mix(a.x,b.x,t)+nx*lean,mix(a.y,b.y,t)+peak-.1,mix(a.z,b.z,t)+nz*lean];
  };
  pathTube(batch,curve(tier===2?42:tier===1?24:15,arch),t=>.75+.27*Math.abs(2*t-1),steel,4);
  const cables=tier===0?5:13;
  for(let i=1;i<=cables;i++){
    const t=i/(cables+1),p=row(mix(start,end,t));
    const side=Math.sign((arch(t)[0]-p.x)*p.rx+(arch(t)[2]-p.z)*p.rz)||1;
    pathTube(batch,[location(p,2.1*side,.11),arch(t)],tier?.031:.06,'#d9dbcc',4);
  }
  for(const t of [0,1]){
    const a=arch(t),p=row(mix(start,end,t)),floor=geo.roadTerrainAt(a[0],a[2]);
    pathTube(batch,[[a[0]-nx,floor-.2,a[2]-nz],a,location(p,0,-.8)],.79,paint,5);
  }
}

function wuling(batch,geo,bridge,row,tier){
  const [start,end]=bridge.main,center=(bridge.rail[0]+bridge.rail[1])/2;
  const post=row(center);
  bearing(batch,geo,post,1.04,{radius:.51});
  for(const s of [start,end])bearing(batch,geo,row(s),1.04,{radius:.68});
  const profile=curve(tier===0?5:14,t=>{
    const p=row(mix(start,end,t)),taper=.34+1.23*(1-Math.abs(2*t-1))**1.5;
    return {p,taper};
  });
  for(let i=1;i<profile.length;i++){
    const a=profile[i-1],b=profile[i];
    for(const side of [-1,1]){
      batch.face([location(a.p,.84*side,-.81),location(b.p,.84*side,-.81),
        location(b.p,.72*side,-b.taper),location(a.p,.72*side,-a.taper)],concrete);
    }
    batch.face([location(a.p,-.72,-a.taper),location(b.p,-.72,-b.taper),
      location(b.p,.72,-b.taper),location(a.p,.72,-a.taper)],concrete);
  }
  if(tier)for(const side of [-1,1]){
    const panels=curve(tier===2?18:9,t=>row(mix(center-19,center+19,t)));
    for(let i=1;i<panels.length;i++){
      const a=panels[i-1],b=panels[i],w=side*1.98;
      pathTube(batch,[location(a,w,.96),location(a,w,2.18),location(b,w,2.18)],.047,'#a4aaa0',4);
      if(tier===2)for(const t of [.22,.44,.66,.88]){
        const post=row(mix(a.s,b.s,t));
        pathTube(batch,[location(post,w,1.03),location(post,w,2.15)],.019,'#aeb4ac',4);
      }
    }
  }
}

function jinshang(batch,geo,bridge,row,tier){
  const [start,end]=bridge.main,foot=row(start),tip=row(start+8);
  const height=20,head=location(tip,-.15,height);
  for(const side of [-1,1]){
    const base=location(foot,side*3.1,-.72);
    base[1]=geo.roadTerrainAt(base[0],base[2])-.12;
    pathTube(batch,[base,location(foot,side*2.6,.24),head],t=>1.15-.78*t,steel,4);
  }
  const mainEnd=location(row(end),0,.23);
  const cable=t=>head.map((v,k)=>mix(v,mainEnd[k],t)-(k===1?10.3*t*(1-t):0));
  pathTube(batch,curve(tier===2?22:12,cable),.118,'#e5e3d5',5);
  const count=tier===0?4:tier===1?7:13;
  for(let i=1;i<=count;i++){
    const t=i/(count+1);
    const p=row(mix(start+12,end,t));
    pathTube(batch,[cable(t),location(p,0,.25)],tier?.041:.076,'#d6d7cd',4);
  }
  const rear=row(Math.max(0,start-16));
  for(const side of [-1,1])pathTube(batch,[head,location(rear,side*1.6,.14)],.095,paint,4);
  bearing(batch,geo,row(end),bridge.depth);
}

function guanhu(batch,geo,bridge,row,tier){
  const [start,end]=bridge.main,base=row(bridge.towerStation??start);
  const [x,level,z]=location(base,1.16);
  const ground=geo.roadTerrainAt(x,z),roof=ground+bridge.towerHeight,panes=tier===2?6:tier===1?3:1;
  const ring=(y,t)=>[[-3.4,-3.15],[3.25+t*2.7,-3.4-t*.8],[3.2+t*3.1,3.8+t*1.1],[-3.6,3.05]]
    .map(([along,side])=>[x+base.rz*along+base.rx*side,y,z-base.rx*along+base.rz*side]);
  const floors=[ground,level-.12,level+3.1,...curve(panes,t=>mix(level+3.1,roof,t)).slice(1)];
  let low=ring(ground-.12,0);
  for(let i=1;i<floors.length;i++){
    const y=floors[i],high=ring(y,(y-ground)/(roof-ground));
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      if(i===2 && j%2===1)continue; // Two openings on the approach and bridge axes.
      const paint=['#a8b7b1','#799292','#8ba5a0','#bcc5b8'][j];
      if(i===1 && j===3){
        const face=(u,v)=>low[j].map((p,m)=>mix(mix(p,low[k][m],u),mix(high[j][m],high[k][m],u),v));
        const lintel=Math.min(.76,2.4/(y-ground+.12));
        for(const [a,b,c,d] of [[0,.32,0,1],[.68,1,0,1],[.32,.68,lintel,1]])
          batch.face([face(b,c),face(a,c),face(a,d),face(b,d)],paint);
      }else batch.face([low[k],low[j],high[j],high[k]],paint);
      if(tier){
        pathTube(batch,[high[j],high[k]],.073,'#d4d7c6',4);
        pathTube(batch,[low[j],high[j]],.10,'#c7ccc0',5);
        if(tier===2 && !(i===1 && j===3))for(const u of [.25,.5,.75])pathTube(batch,[low[j].map((v,m)=>mix(v,low[k][m],u)),high[j].map((v,m)=>mix(v,high[k][m],u))],
          .038,'#a5b2a7',4);
      }
    }
    low=high;
  }
  batch.top(low,'#b5c3b4');
  const towerCable=[x,roof-4.3,z],endPoint=location(row(end),-.15,.42);
  const line=t=>towerCable.map((v,k)=>mix(v,endPoint[k],t)-(k===1?17*t*(1-t):0));
  pathTube(batch,curve(tier?19:10,line),.115,'#d7d9d4',5);
  const n=tier===0?5:11;
  for(let i=1;i<=n;i++){
    const t=i/(n+1),p=row(mix(start,end,t));
    pathTube(batch,[line(t),location(p,-1.7,.3)],tier?.037:.065,'#d7d9cd',4);
  }
  if(tier)for(const side of [-1,1]){
    const a=location(row(start),side*1.35,-.67),b=location(row((start+end)/2),side*.67,-2.5),c=location(row(end),side*1.35,-.67);
    pathTube(batch,[a,b,c],.081,'#a6ab9e',5);
  }
}

const detail={buyun,yuanshan,wuling,jinshang,guanhu};
export function drawYunhaiBridges(batch,geo,tracks,shared){
  for(const [key,bridge] of Object.entries(yunhaiBridges)){
    const track=bridge.shared?shared.find(w=>w.source===bridge.way):tracks.find(w=>w.id===bridge.way);
    const row=s=>trailStation(track.rows,s);
    drawLandmarkPart(batch,bridge.name,part=>detail[key](part,geo,bridge,row,landmarkTier(part)),4);
  }
}
