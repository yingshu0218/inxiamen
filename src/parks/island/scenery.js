import { ShapeUtils, Vector2 } from 'three';
import { ribbon } from '../../measured-path.js';
import { cylinder, litSurface, prism } from '../../scenery-mesh.js';
import { localFrame, rect, up } from '../../landmark-forms.js';
import { islandParks } from './layout.js';

const ground=(geo,x,z)=>Math.max(geo.roadTerrainAt(x,z),geo.heightAt(x,z));
const pavement='#c3b49e', stone='#a9a396';

function patch(batch,geo,ring,color,style,lift) {
  const at=p=>up(p,ground(geo,...p)+lift);
  const midpoint=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const size=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function triangle(a,b,c) {
    if (Math.max(size(a,b),size(b,c),size(c,a))<8) {
      batch.top([at(a),at(b),at(c)],color,style);
      return;
    }
    const d=midpoint(a,b),e=midpoint(b,c),f=midpoint(c,a);
    triangle(a,d,f); triangle(d,b,e); triangle(e,c,f); triangle(d,e,f);
  }
  for(const [a,b,c] of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[])) triangle(ring[a],ring[b],ring[c]);
}

function pathSections(geo,path) {
  const rows=path.line.sections(path.kind==='stairs'?.32:2);
  const center=row=>ground(geo,row.x,row.z);
  for(const row of rows){
    const d=path.width/2,{x,z,rx,rz}=row;
    const wet=geo.waterAt(x,z);
    const deck=Math.max(center(row),ground(geo,x+rx*d,z+rz*d),ground(geo,x-rx*d,z-rz*d));
    row.y=deck+.36;
    if(path.kind==='bridge')row.y=Math.max(row.y,wet?wet.h+1.45:deck+.42);
  }
  if(path.kind==='bridge'){
    const dy=rows.at(-1).y-rows[0].y;
    for(const row of rows)row.y=Math.max(row.y,rows[0].y+dy*row.s/path.line.length);
    for(let i=rows.length-2;i>=0;i--)rows[i].y=Math.max(rows[i].y,rows[i+1].y-.18*(rows[i+1].s-rows[i].s));
    for(let i=1;i<rows.length;i++)rows[i].y=Math.max(rows[i].y,rows[i-1].y-.18*(rows[i].s-rows[i-1].s));
  }
  return rows;
}

export function islandParkPaths(geo,park) {
  const paths=park.paths.map(path=>({...path,rows:pathSections(geo,path)}));
  const connections=new Map();
  for(const {rows} of paths)for(const row of rows){
    const key=row.x.toFixed(1)+','+row.z.toFixed(1);
    if(!connections.has(key))connections.set(key,[]);
    connections.get(key).push(row);
  }
  for(const rows of connections.values()){
    if(rows.length<2)continue;
    const common=Math.max(...rows.map(row=>row.y));
    for(const row of rows)row.y=common;
  }
  for(const {kind,rows} of paths){
    if(kind==='stairs'||park.id==='hongshan')continue;
    for(let i=1;i<rows.length;i++)rows[i].y=Math.max(rows[i].y,rows[i-1].y-.26*(rows[i].s-rows[i-1].s));
    for(let i=rows.length-1;i>0;i--)rows[i-1].y=Math.max(rows[i-1].y,rows[i].y-.26*(rows[i].s-rows[i-1].s));
  }
  // A taller approach may raise a branch. Match the shared tread at the join.
  for(const rows of connections.values()){
    if(rows.length<2)continue;
    const common=Math.max(...rows.map(row=>row.y));
    for(const row of rows)row.y=common;
  }
  return paths;
}

function buildPaths(batch,geo,park) {
  for(const {kind,width,rows} of islandParkPaths(geo,park)){
    const half=width/2;
    const at=(p,d,y=p.y)=>[p.x+p.rx*d,y,p.z+p.rz*d];
    const rowsByStation=new Map(rows.map(row=>[row.s,row]));
    if(kind!=='stairs')ribbon(batch,rows,-half,half,(_x,_z,s)=>rowsByStation.get(s).y,pavement,litSurface.stone);
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      if(kind==='stairs'){
        const tread=Math.max(a.y,b.y);
        batch.top([at(a,-half,tread),at(a,half,tread),at(b,half,tread),at(b,-half,tread)],pavement,litSurface.stone);
        const edge=a.y<b.y?a:b, lo=Math.min(a.y,b.y);
        batch.face([at(edge,-half,lo),at(edge,half,lo),at(edge,half,tread),at(edge,-half,tread)],stone);
      }
      if(kind==='walk'||kind==='stairs'){
        for(const side of [-half,half]){
          const p=at(a,side),q=at(b,side);
          const foot=point=>[point[0],ground(geo,point[0],point[2])-.06,point[2]];
          batch.face([p,q,foot(q),foot(p)],stone);
        }
      }
      if(kind==='bridge'){
        for(const side of [-half,half]){
          batch.face([at(a,side),at(b,side),at(b,side,b.y-.4),at(a,side,a.y-.4)],stone);
          batch.face([at(a,side,a.y+.86),at(b,side,b.y+.86),at(b,side,b.y+1),at(a,side,a.y+1)],'#b4ad9c');
          if(i%2===0)cylinder(batch,b.x+b.rx*side,b.z+b.rz*side,b.y,b.y+1,.069,.069,stone,4);
        }
        if (i%6===0) cylinder(batch,b.x,b.z,geo.roadTerrainAt(b.x,b.z)-.6,b.y-.35,.24,.24,stone,6);
      }
    }
  }
}

function pavilion(batch,x,z,y,r,angle,round) {
  const n=round?6:4;
  const at=(i,s,h)=>[x+Math.cos(angle+i*Math.PI*2/n)*r*s,h,z+Math.sin(angle+i*Math.PI*2/n)*r*s];
  const slab=Array.from({length:n},(_,i)=>at(i,1.06,y+.22));
  prism(batch,slab.map(p=>[p[0],p[2]]),y-.3,y+.22,'#b8a98e','#c5b8a2');
  for(let i=0;i<n;i++){
    const a=at(i,.78,y+.22);
    cylinder(batch,a[0],a[2],a[1],y+3,.17,.17,'#8f654c',7);
    const roof=(t,s,h)=>at(t,s,y+h);
    batch.top([roof(i,1.08,3.05),roof(i+1,1.08,3.05),roof(i+1,.38,3.9),roof(i,.38,3.9)],'#a07863',litSurface.graniteFacing);
    batch.top([roof(i,.38,3.9),roof(i+1,.38,3.9),roof(i,.05,4.65)],'#8e6959');
  }
}

function tower(batch,geo,x,z,y,plantings){
  const course=[
    [.05,.75,10.5,10.5,'#ada49c'],[.75,13,10.2,8.6,'#958d81'],[13,14,8.7,8.7,'#e6d9c3'],
    [14,57,6.6,5.6,'#ded8c6'],[57,58.3,7.45,7.55,'#c48374'],[58.3,63,6.85,6.85,'#ad675d'],
    [63,64.5,7.4,6.25,'#b27768'],[64.5,65.45,6.8,6.8,'#d9d4c5'],
    [65.45,70.1,4.98,4.98,'#d9d2c3'],[70.1,70.68,5.24,5.24,'#a4aa9d'],
    [70.68,73,4.75,4.7,'#c1beb0'],[73,75.6,4.7,1.07,'#b96f61'],
  ];
  for(const [a,b,ra,rb,c] of course)cylinder(batch,x,z,y+a,y+b,ra,rb,c,32);
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6,dx=Math.cos(angle),dz=Math.sin(angle);
    const pair=(d,h)=>[x+dx*6.9-dz*d,y+h,z+dz*6.9+dx*d];
    batch.face([pair(-.85,59),pair(.85,59),pair(.85,62.45),pair(-.85,62.45)],'#69726b');
  }
  // The rest of the grove stays on the shared canopy imagery.
  const axis=[-262,99],scale=Math.hypot(...axis);
  for(let s=28;s<229;s+=10)for(const side of [-7.1,7.1]){
    const tx=x+axis[0]*s/scale+axis[1]*side/scale,tz=z+axis[1]*s/scale-axis[0]*side/scale;
    plantings.push([tx,ground(geo,tx,tz),tz,13,4,.52]);
  }
}

function medallion(batch,x,z,y,r) {
  const count=r>10?17:12;
  const at=(a,h,t)=>[x+t*Math.cos(a),y+h,z+t*Math.sin(a)];
  const disc=Array.from({length:42},(_,i)=>at(i*Math.PI/21,.22,r));
  prism(batch,disc.map(p=>[p[0],p[2]]),y-.25,y+.22,'#b1a290','#c7b69f');
  for(let i=0;i<count;i++){
    const a=i*Math.PI*2/count;
    batch.top([at(a,.23,r*.13),at(a+.025,.23,r*.13),at(a+.017,.23,r*.96),at(a,.23,r*.96)],'#928576');
  }
  for(let ring=1;ring<=6;ring++){
    const rr=r*ring/6;
    for(let i=0;i<42;i++){
      const a=i*Math.PI/21,b=(i+1)*Math.PI/21;
      batch.top([at(a,.241,rr-.09),at(b,.241,rr-.09),at(b,.241,rr),at(a,.241,rr)],'#a39683');
    }
  }
}

function crescent(batch,x,z,y,r,angle) {
  const arc=(t,rad,h)=>[x+rad*Math.cos(angle+t),y+h,z+rad*Math.sin(angle+t)];
  for(let i=0;i<22;i++){
    const a=-1.08+2.16*i/22,b=-1.08+2.16*(i+1)/22;
    const edge=rad=>[arc(a,rad,3.9),arc(b,rad,3.9)];
    batch.top([...edge(r),...edge(r-7).reverse()],'#e0dfd2');
    batch.face([arc(a,r,3.35),arc(b,r,3.35),arc(b,r,3.9),arc(a,r,3.9)],'#c3c2b5');
    if(i%4===0)for(const rad of [r-.6,r-6.35]){
      const [px,,pz]=arc(a,rad,0);
      cylinder(batch,px,pz,y-.7,y+3.6,.24,.24,'#bbbdb2',8);
    }
  }
}

function sail(batch,x,z,y,r,angle) {
  const axis=localFrame([x,z],angle), n=9;
  const at=(u,v)=>{
    // The four fabric corners are higher than its tensioned saddle.
    const side=.75+.25*u*u, length=.75+.25*v*v;
    return up(axis(u*r*length,v*r*side),y+3.7+2.1*(u*v+1)*.5+.8*(u*u+v*v));
  };
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const a=i*2/n-1,b=(i+1)*2/n-1,c=j*2/n-1,d=(j+1)*2/n-1;
    batch.top([at(a,c),at(b,c),at(b,d),at(a,d)],'#f1eee1');
  }
  for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
    const [px,py,pz]=at(u,v);
    cylinder(batch,px,pz,y-.35,py+.1,.13,.13,'#9fa7a0',6);
  }
}

function monument(batch,x,z,y,angle,signs) {
  const axis=localFrame([x,z],angle);
  for(let i=0;i<4;i++) prism(batch,rect(axis,0,0,7.1-i*1.12,6.3-i*.98),y+i*.25,y+(i+1)*.26,'#a99b86','#c1b59c',litSurface.graniteFacing);
  prism(batch,rect(axis,0,0,2.15,1.85),y+.95,y+2.9,'#ad9b83','#c0ad91',litSurface.graniteFacing);
  prism(batch,rect(axis,0,0,1.5,1.34),y+2.85,y+6.9,'#b6a68e','#c0b097',litSurface.graniteFacing);
  prism(batch,rect(axis,0,0,1.7,1.5),y+6.8,y+7.3,'#af9e86','#c5b698');
  signs.push({label:'海堤纪念碑',a:axis(-.69,.674),b:axis(.69,.674),y:y+4.08,height:.28});
}

export function buildIslandParks(batch,geo,lamps,obstacles,signs,plantings) {
  for(const park of islandParks){
    for(const ring of park.lawn)patch(batch,geo,ring,'#779154',0,.16);
    for(const ring of park.paving)patch(batch,geo,ring,pavement,litSurface.stone,.24);
    buildPaths(batch,geo,park);
    for(const [kind,x,z,r,a] of park.features){
      const y=ground(geo,x,z);
      if(kind==='pavilion'||kind==='island-roof')pavilion(batch,x,z,y,r,a,kind==='pavilion');
      if(kind==='tower')tower(batch,geo,x,z,y,plantings);
      if(kind==='crescent')crescent(batch,x,z,y,r,a);
      if(kind==='sail')sail(batch,x,z,y,r,a);
      if(kind==='medallion')medallion(batch,x,z,y,r);
      if(kind==='memorial')monument(batch,x,z,y,a,signs);
    }
  }
}
