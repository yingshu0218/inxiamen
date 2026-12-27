import { inRing, litSurface, prism, randomSource } from '../scenery-mesh.js';
import { localFrame, rect, up } from '../landmark-forms.js';
import { pathTube } from '../landmark-haicang.js';
import survey from './haitian.json' with { type: 'json' };

const { bank, floats, innerYard } = survey;
const length = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
const heading = (a,b) => Math.atan2(b[1]-a[1],b[0]-a[0]);
const deck = '#b4aa94', edge = '#6a746f', trim = '#dbd0b5';

export function portTreeGap(geo,x,z,pad) {
  if (x < -5500 || x > -4140 || z < -3190 || z > -1880) return false;
  return inRing(x,z,innerYard) || geo.coastDistance(x,z) < Math.max(6,pad);
}

// The ring runs clockwise around the water. Adjacent wall panels share a
// mitred coping and an apron that falls back to the sampled land height.
function seawall(batch,detail,geo) {
  const normals=bank.slice(1).map((b,i)=>{
    const a=bank[i], d=length(a,b);
    return [(b[1]-a[1])/d,(a[0]-b[0])/d];
  });
  const joints=bank.map((p,i)=>{
    const a=normals[i-1]??normals[i], b=normals[i]??a;
    const k=Math.max(.62,1+a[0]*b[0]+a[1]*b[1]);
    return [(a[0]+b[0])/k,(a[1]+b[1])/k];
  });
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  let last;
  for(let i=0;i<bank.length-1;i++){
    const a=bank[i], b=bank[i+1], d=length(a,b), n=Math.ceil(d/8);
    const point=localFrame(a,heading(a,b));
    for(let j=0;j<=n;j++){
      const p=mix(a,b,j/n), normal=mix(joints[i],joints[i+1],j/n);
      const inside=w=>[p[0]+normal[0]*w,p[1]+normal[1]*w];
      const height=Math.max(3.15,geo.roadTerrainAt(...p)+.26);
      const back=inside(8);
      const row=[up(p,-2),up(p,height),up(inside(1.1),height),
        up(back,Math.max(1,geo.roadTerrainAt(...back)+.12)),up(back,-1)];
      if(j){
        batch.face([last[0],last[1],row[1],row[0]],edge,litSurface.seaWall);
        batch.top([last[1],last[2],row[2],row[1]],trim);
        batch.top([last[2],last[3],row[3]],'#a19a88');
        batch.top([last[2],row[3],row[2]],'#a19a88');
        batch.face([last[4],row[4],row[3],last[3]],edge);
      }
      if(j>0 && j<n && j%3===1 && d>30) {
        const s=d*j/n;
        prism(detail,rect(point,s,.4,1.85,1.2),.28,height-.24,'#323e3d','#45534e');
        prism(detail,rect(point,s,-.58,.68,.61),height-.1,height+.53,'#665c48','#d3a353');
      }
      last=row;
    }
  }
}

// Floating decks are independent of the dry shoreline. The open strips of
// water under the gangways remain visible when looking along the basin.
function gangway(batch,detail,a,b,ya,yb,width) {
  const xy=localFrame(a,heading(a,b)), d=length(a,b);
  const p=(u,v,h)=>up(xy(u,v),ya+(yb-ya)*u/d+h);
  const w=width/2;
  batch.top([p(0,-w,0),p(0,w,0),p(d,w,0),p(d,-w,0)],trim);
  for(const v of [-w,w]){
    batch.face([p(0,v,-.54),p(d,v,-.54),p(d,v,0),p(0,v,0)],edge);
    pathTube(detail,[p(0,v,.92),p(d,v,.92)],.087,'#d5d4c4',4);
    const n=Math.ceil(d/6);
    for(let i=0;i<=n;i++){
      const u=d*i/n;
      pathTube(detail,[p(u,v,0),p(u,v,.92)],.085,'#8b968b',4);
    }
  }
}

function workboat(batch,detail,anchor,angle,tint) {
  const point=localFrame(anchor,angle);
  const ring=[[-15,-3.4],[7,-3.4],[12,-2.1],[15,0],[12,2.1],[7,3.4],[-15,3.4]]
    .map(p=>point(...p));
  prism(batch,ring,-.86,1.52,tint,'#738076');
  prism(batch,rect(point,4,0,6.8,5.3),1.5,3.3,'#cfcdc0','#cfcdb8');
  prism(batch,rect(point,4.7,0,4.4,4.8),3.3,4.8,'#354e54','#d1ccba');
  prism(detail,rect(point,-7.6,0,10.7,4.4),1.48,1.8,'#525e55','#405557');
  prism(detail,rect(point,4.9,0,.34,.31),4.8,8.1,'#d8d7c2',trim);
}

function pontoons(batch,detail,geo,obstacles) {
  const angle=heading(floats[0],floats.at(-1));
  let end;
  for(const [i,[x,z,d]] of floats.entries()){
    const point=localFrame([x,z],angle), ring=rect(point,0,0,d,11);
    prism(batch,ring,-.63,1.58,edge,deck,litSurface.seaWall,0,0,22);
    obstacles.add(ring,1.58);
    if(end)gangway(batch,detail,end,point(-d/2+.15,0),1.61,1.61,3.1);
    end=point(d/2-.15,0);
    for(const u of [-d*.34,d*.34]){
      for(const v of [-5.2,5.2]){
        prism(detail,rect(point,u,v,1.25,1.12),.4,2.03,'#394744','#879287');
      }
    }
    // Three shore landings. The other piles stop short of the quay.
    const landing=i%3===0;
    const span=[36,34,35,43,38,38,46][i];
    if(landing){
      const pad=rect(point,0,span,37,7.4);
      const top=Math.max(3.3,geo.roadTerrainAt(...point(0,span))+.4);
      prism(batch,pad,-.65,top,edge,'#c1baa7',litSurface.seaWall);
      obstacles.add(pad,top);
      for(const u of [-11.7,11.7]){
        gangway(batch,detail,point(u,5),point(u,span-3.2),1.6,top+.06,2.5);
      }
    }else{
      for(const u of [-10,10]){
        prism(batch,rect(point,u,span,3,3.4),-.6,2.12,edge,deck);
        gangway(batch,detail,point(u,5),point(u,span),1.59,2.13,1.32);
      }
    }
    const count=[2,2,4,2,0,0,1][i];
    for(let j=0;j<count;j++){
      workboat(batch,detail,point(-1,-10-j*8.1),angle,'#3b5657');
    }
  }
  for(const [a,b,width,y] of [
    [[-5248,-2069],[-5190,-2095],8,1.66],
    [[-5206,-2126],[-5086,-2181],5.5,2.36],
    [[-5050,-2196],[-5028,-2206],8.6,2.42],
    [[-5015,-2216],[-4979,-2233],9.8,1.6],
  ]){
    const p=localFrame(a,heading(a,b)), d=length(a,b), ring=rect(p,d/2,0,d,width);
    prism(batch,ring,-.54,y,edge,deck);
    obstacles.add(ring,y);
    for(let k=3;k<d;k+=10)prism(detail,rect(p,k,width*.4,1.23,1.5),-.4,y+.41,'#56655f',edge);
  }
  for(const [a,b,ya,yb,w] of [
    [[-5159,-2072],[-5186,-2135],3.18,2.36,6],
    [[-5068,-2124],[-5092,-2178],3.18,2.36,6],
    [[-5024.2,-2166.7],[-5040,-2200],3.18,2.42,5.4],
    [[-5030,-2204],[-5013,-2216],2.41,1.61,2.6],
    [[-5190,-2095],[-5180,-2074],1.66,2.36,2.5],
  ])gangway(batch,detail,a,b,ya,yb,w);
  workboat(batch,detail,[-5116,-2178],-.43,'#e0dccb');
  workboat(batch,detail,[-4997,-2236],-.43,'#405459');
}

function stacks(batch,geo,obstacles,section,colors) {
  const random=randomSource(2387);
  const box=(point,u,v,d,w)=>{
    const ring=rect(point,u,v,d,w);
    const base=Math.max(2.2,geo.roadTerrainAt(...point(u,v)));
    const top=base+2.59*(1+Math.floor(4*random()));
    const tint=colors[Math.floor(colors.length*random())];
    prism(batch,ring,base-2.6,top,tint,tint,litSurface.railRoof,0,0,litSurface.railRoof);
    obstacles.add(ring,top);
  };
  // Local axes follow the container rails. Keep all mapped tractor aisles
  // free, including the diagonal at the narrow end of the terminal.
  const point=localFrame(section.start,heading(section.start,section.end));
  for(const [lo,hi] of [[32,151],[167,260],[276,429],[447,610],[627,760],[780,906]]){
    for(let u=lo+8;u<hi-7;u+=14){
      for(const v of [175,185,196,224,234,244,267]){
        if(v>119+u*.57 || random()<.26)continue;
        box(point,u,v,12.2,7.7);
      }
    }
  }
  const rear=localFrame(bank[1],heading(bank[1],bank[2]));
  for(let u=62;u<252;u+=13.4)box(rear,u,-6.9,12.15,6.9);
}

export function buildHaitian(batch,detail,geo,obstacles,section,colors) {
  seawall(batch,detail,geo);
  pontoons(batch,detail,geo,obstacles);
  stacks(batch,geo,obstacles,section,colors);
}
