import { pathTube } from '../../landmark-haicang.js';
import { prism } from '../../scenery-mesh.js';

const stone='#c6bda8';
const water=.12;
const point=(p,side,y)=>[p.x+p.rx*side,y,p.z+p.rz*side];
const lerp=(a,b,t)=>a+(b-a)*t;

function rowAt(rows,s) {
  const b=rows.find(p=>p.s>=s)??rows.at(-1),i=rows.indexOf(b);
  if(!i)return b;
  const a=rows[i-1],t=Math.min(1,(s-a.s)/(b.s-a.s));
  return Object.fromEntries(['x','z','y','rx','rz'].map(k=>[k,lerp(a[k],b[k],t)]));
}

function upright(rows,s,across,along,y) {
  const p=rowAt(rows,s);
  return [p.x+p.rx*across+p.rz*along,y,p.z+p.rz*across-p.rx*along];
}

export function expoArchSpans(bridge) {
  if(bridge.form!=='round-arches'&&bridge.form!=='clear-arch')return [];
  const count=bridge.archCount??1;
  const axis=bridge.archVertices?.map(i=>bridge.line.nearest(...bridge.points[i]).s);
  const length=axis?axis[1]-axis[0]:bridge.structureLength??bridge.line.length*(count===1?.60:.89);
  const start=axis?.[0]??(bridge.structureLength?bridge.line.length-length-7:(bridge.line.length-length)/2);
  const weights=Array.from({length:count},(_,i)=>1+.48*(1-Math.abs(i-(count-1)/2)/Math.max(1,(count-1)/2)));
  const total=weights.reduce((n,w)=>n+w,0);
  let s=start;
  return weights.map(w=>{
    const a=s,b=s+length*w/total;
    s=b;
    return [a,b];
  });
}

function arch(batch,bridge,rows,groundYAt){
  const half=bridge.width*.44;
  const fill=bridge.form==='clear-arch'?'#d3c8b3':stone;
  for(const [a,b] of expoArchSpans(bridge)){
    const steps=(batch.landmarkTier??2)===0?10:17;
    const inset=Math.min(.57,(b-a)*.10);
    const openings=Array.from({length:steps+1},(_,i)=>{
      const s=lerp(a+inset,b-inset,i/steps),p=rowAt(rows,s);
      const top=p.y-bridge.depth+.045;
      const shape=Math.sqrt(Math.max(0,1-(2*i/steps-1)**2));
      const spring=Math.min(water-.015,top-.10);
      return {p,top,bottom:lerp(spring,top-.10,shape*.94)};
    });
    for(let i=1;i<openings.length;i++){
      const p=openings[i-1],q=openings[i];
      for(const side of [-half,half]){
        const face=[point(p.p,side,p.bottom),point(q.p,side,q.bottom),point(q.p,side,q.top),point(p.p,side,p.top)];
        batch.face(side<0?face:face.toReversed(),fill);
      }
      batch.face([point(p.p,-half,p.bottom),point(q.p,-half,q.bottom),
        point(q.p,half,q.bottom),point(p.p,half,p.bottom)],'#ad9d85');
    }
    const p=rowAt(rows,a),inside=rowAt(rows,a+inset),end=rowAt(rows,Math.max(0,a-inset));
    const ring=[point(end,-half,0),point(inside,-half,0),point(inside,half,0),point(end,half,0)].map(([x,,z])=>[x,z]);
    prism(batch,ring,Math.min(water-.4,groundYAt(p.x,p.z)-.25),p.y-bridge.depth+.06,fill,fill);
  }
  const last=expoArchSpans(bridge).at(-1)?.[1];
  if(last===undefined)return;
  const p=rowAt(rows,last),a=rowAt(rows,last-.55),b=rowAt(rows,Math.min(bridge.line.length,last+.55));
  const ring=[point(a,-half,0),point(b,-half,0),point(b,half,0),point(a,half,0)].map(([x,,z])=>[x,z]);
  prism(batch,ring,Math.min(water-.4,groundYAt(p.x,p.z)-.25),p.y-bridge.depth+.06,fill,fill);
}

function harp(batch,bridge,rows,groundYAt){
  const s=bridge.line.length*.62,p=rowAt(rows,s);
  const at=(along,y,side=0)=>upright(rows,s,side,along,y);
  const base=Math.min(-.4,groundYAt(p.x,p.z)-.4);
  const heel=at(0,base),head=at(0,23.5),high=at(-13.0,47.12),tip=at(10.3,36.4);
  pathTube(batch,[heel,head],t=>1.90-.41*t,'#c7c5b7',10);
  pathTube(batch,[head,high],t=>1.38-.90*t,'#c6c6bd',8);
  pathTube(batch,[head,tip],t=>.94-.48*t,'#d7d5c9',8);
  pathTube(batch,[high,at(-10.9,45.4),at(-7.3,45.0),at(-3.9,40.5),at(.3,37.4),at(4.4,36.2),at(8.5,37.3),tip],
    t=>.91-.33*t,'#d7d6ca',8);
  pathTube(batch,[high,at(-13.5,48.05)],.46,'#dedccf',7);
  for(let i=1;i<=9;i++){
    const t=i/10,along=lerp(-11.6,8.5,t);
    pathTube(batch,[at(along,lerp(46.1,36.8,t)),at(along,23.5+Math.abs(along)*(along<0?1.69:1.26))],.045,'#b7b7ab',4);
  }
  for(const direction of [-1,1]) for(let i=0;i<8;i++){
    const row=rowAt(rows,s+direction*(13+i*11));
    const tipPoint=at(direction===-1?-12.8:9.6,direction===-1?46.3:35.8);
    pathTube(batch,[point(row,direction*bridge.width*.43,row.y+.33),tipPoint],.059,'#bfbdb1',4);
  }
}

function inclinedY(batch,bridge,rows,groundYAt){
  const s=bridge.line.length*.60,p=rowAt(rows,s);
  const base=Math.min(-.4,groundYAt(p.x,p.z)-.55);
  const at=(side,along,y)=>upright(rows,s,side,along,y);
  const merge=at(0,4.2,28),top=at(0,15.2,68.12);
  const shoulder=bridge.width/2;
  for(const side of [-1,1]){
    pathTube(batch,[at(side*(shoulder+1.4),-5.7,base),at(side*(shoulder+.25),-4.5,p.y-1),
      at(side*(shoulder-.45),-2.8,p.y+.7),merge],
      t=>1.95-.64*t,'#d7d2c1',10);
    for(const dir of [-1,1])for(let i=0;i<(dir<0?9:5);i++){
      const j=dir<0?i*8.15:i*7;
      const p=rowAt(rows,s+dir*(10+j));
      const upper=at(side*.27,lerp(7,14.7,i/8),lerp(37,66,i/8));
      pathTube(batch,[point(p,side*bridge.width*.43,p.y+.24),upper],.066,'#c1c1b6',4);
    }
  }
  pathTube(batch,[merge,at(0,8.9,44),top],t=>1.60-.71*t,'#d8d5c7',10);
}

function steelArch(batch,bridge,rows) {
  const centre=bridge.line.length*.52, span=bridge.steelSpan, rise=bridge.steelRise;
  const frame=t=>{
    const row=rowAt(rows,centre+(t-.5)*span);
    const side=bridge.width*.48;
    return {row,side,top:row.y-.42+rise*Math.sqrt(Math.max(0,1-(2*t-1)**2))};
  };
  const tier=batch.landmarkTier??2,count=tier?48:32;
  const ribs=Array.from({length:count+1},(_,i)=>(1-Math.cos(Math.PI*i/count))/2)
    .map(t=>{const {row,side,top}=frame(t);return point(row,side,top);});
  pathTube(batch,ribs,.59,'#e3e3da',tier===2?10:7);
  for(const t of [0,1]){
    const {row,side,top}=frame(t);
    pathTube(batch,[point(row,side,top-1.08),point(row,side,top+.34)],.83,'#d6d1bf',8);
  }
  for(let i=1;i<=17;i++){
    const {row,side,top}=frame(i/18);
    pathTube(batch,[point(row,side,row.y+.09),point(row,side,top-.36)],.044,'#c7c7ba',4);
  }
}

function covered(batch,rows,width) {
  const total=rows.at(-1).s, a=total*.30,b=total*.70;
  const bays=Math.ceil((b-a)/4.2);
  const strips=Array.from({length:bays+1},(_,i)=>rowAt(rows,lerp(a,b,i/bays)));
  const half=width*.66;
  for(const [i,p] of strips.entries()){
    if(i>0){
      const q=strips[i-1];
      for(const side of [-1,1]){
        const face=[point(q,side*half,q.y+2.35),point(p,side*half,p.y+2.35),point(p,0,p.y+4.3),point(q,0,q.y+4.3)];
        batch.top(face,'#875748');
      }
    }
    if(i%2!==0)continue;
    for(const side of [-1,1]){
      const xz=side*width*.42;
      pathTube(batch,[point(p,xz,p.y),point(p,xz,p.y+2.9)],.18,'#82604d',5);
    }
    pathTube(batch,[point(p,-half,p.y+2.35),point(p,half,p.y+2.35)],.12,'#b19b7a',5);
  }
}

function haunched(batch,bridge,rows) {
  const half=bridge.width*.33,spans=7,total=rows.at(-1).s;
  for(let i=0;i<spans;i++){
    const start=total*i/spans,end=total*(i+1)/spans;
    for(let j=0;j<12;j++){
      const strip=[j/12,(j+1)/12].map(t=>{
        const p=rowAt(rows,lerp(start,end,t));
        return {p,lo:p.y-bridge.depth-.10-.74*(1-4*t*(1-t))};
      });
      const [a,b]=strip;
      for(const side of [-half,half]){
        const face=[point(a.p,side,a.p.y-bridge.depth),point(b.p,side,b.p.y-bridge.depth),point(b.p,side,b.lo),point(a.p,side,a.lo)];
        batch.face(side<0?face:face.toReversed(),'#b6ad98');
      }
      batch.face([point(a.p,-half,a.lo),point(b.p,-half,b.lo),point(b.p,half,b.lo),point(a.p,half,a.lo)],'#b6ad98');
    }
  }
}

export function drawExpoBridgeForm(batch,bridge,rows,groundYAt){
  switch(bridge.form){
    case 'harp': return harp(batch,bridge,rows,groundYAt);
    case 'inclined-y': return inclinedY(batch,bridge,rows,groundYAt);
    case 'steel-arch': return steelArch(batch,bridge,rows);
    case 'round-arches':
    case 'clear-arch': return arch(batch,bridge,rows,groundYAt);
    case 'covered': return covered(batch,rows,bridge.width);
    case 'haunched': return haunched(batch,bridge,rows);
  }
}
