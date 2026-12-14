// Actual game mesh height under the wheels, plus directed topology and bridge clearances.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, MeshBasicMaterial } from 'three';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
const {createIslandRoadNetwork}=await vite.ssrLoadModule('/src/island-road-network.js');
const {islandStreetRecords,islandWays,pierOverRoad}=await vite.ssrLoadModule('/src/island-road-surface.js');
const {addStreets}=await vite.ssrLoadModule('/src/scenery-streets.js');
const {MeshBatch, LampBatch, ObstacleIndex}=await vite.ssrLoadModule('/src/scenery-mesh.js');
const {buildHubinRoad}=await vite.ssrLoadModule('/src/landmark-hubin-road.js');
const {buildWuyuanBridge}=await vite.ssrLoadModule('/src/coast/wuyuan-bridge.js');
const {drawHuandaoRoads}=await vite.ssrLoadModule('/src/coast/carriageways.js');
const {airportFrame}=await vite.ssrLoadModule('/src/airport-layout.js');
const {runway}=await vite.ssrLoadModule('/src/route.js');
await vite.close();

const geo=loadMainlandRoadGeography(),network=createIslandRoadNetwork(geo);
const keys=['hubin-east','hubin-west','lianqian-east','lianqian-west','huandao-east','huandao-west','hubin-to-coast'];
const cases=keys.flatMap(key=>[0,1].map(lane=>[key+'/'+lane,network.corridor(key,lane)]));
const anchor=(name,x,z,ux,uz)=>({name,x,z,ux,uz});
const extras=[
  ['五缘湾—高崎方向',anchor('环岛东路',6410,-4470,-.2,-1),anchor('枋钟路',-350,-5390,-1,0)],
  ['湖里—东渡',anchor('湖里大道',-2010,-4710,-1,0),anchor('东渡路',-5010,-2100,0,1)],
  ['成功大道上跨吕岭路',anchor('成功大道',670,-1490,.2,-1),anchor('成功大道',753,-1920,.2,-1)],
  ['吕岭路地面',anchor('吕岭路',430,-1700,1,0),anchor('吕岭路',1010,-1610,1,.3)],
];
for(const [label,a,b] of extras)cases.push([label,network.trip([a,b])]);
for(const [key,route] of cases){
  assert(route,'no directed trip '+key);
  const edges=route.edgeIds.map(id=>network.edges.get(id));
  for(let i=0;i<edges.length;i++){
    if(i)assert(network.canTurn(edges[i-1],edges[i]),key+' disconnected');
  }
}
const group=new Group(), material=new MeshBasicMaterial(),lights=new LampBatch(),obs=new ObstacleIndex();
const records=islandStreetRecords(JSON.parse(readFileSync('public/geo/urban-streets.json')).roads);
addStreets(group,geo,records.filter(r=>r[0]>=1),material,airportFrame(runway),lights,[]);
const lakeMesh=new MeshBatch();
buildHubinRoad(lakeMesh,geo,lights,obs,[]);
lakeMesh.finish(group,material,'湖滨车道');
const shore=new MeshBatch();
drawHuandaoRoads(shore,new MeshBatch(),geo,lights);
shore.finish(group,material,'环岛车道');
buildWuyuanBridge(group,(x,z)=>Math.max(.89,geo.heightAt(x,z)),material,lights,obs,geo.roadTerrainAt,geo);

// Bin upward pavement triangles only; overhead scenery, piers and stripes cannot pass this test.
const bins=new Map();
for(const mesh of group.children){
  if(mesh.name.includes('提篮拱'))continue;
  const g=mesh.geometry,p=g.attributes.position,type=g.attributes.surfaceData,index=g.index.array;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2],style=type.getX(a);
    if(mesh.name==='湖滨车道' && ![0,31,87].includes(style))continue;
    if(mesh.name.startsWith('滨海街巷') && ![29,49,86].includes(style))continue;
    const x=p.getX(a),z=p.getZ(a),y=p.getY(a),dx=p.getX(b)-x,dz=p.getZ(b)-z,ex=p.getX(c)-x,ez=p.getZ(c)-z;
    const det=dx*ez-dz*ex;
    if(det>=-.00001)continue;
    const tri={x,y,z,dx,dz,ex,ez,det,dy:p.getY(b)-y,ey:p.getY(c)-y};
    for(let u=Math.floor((x+Math.min(0,dx,ex))/32);u<=Math.floor((x+Math.max(0,dx,ex))/32);u++)
      for(let v=Math.floor((z+Math.min(0,dz,ez))/32);v<=Math.floor((z+Math.max(0,dz,ez))/32);v++){
        const k=u*4096+v; if(!bins.has(k))bins.set(k,[]);
        bins.get(k).push(tri);
      }
  }
}
function surfaces(x,z){
  const hits=[];
  for(const t of bins.get(Math.floor(x/32)*4096+Math.floor(z/32))??[]){
    const u=((x-t.x)*t.ez-(z-t.z)*t.ex)/t.det,v=(t.dx*(z-t.z)-t.dz*(x-t.x))/t.det;
    if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)hits.push(t.y+u*t.dy+v*t.ey);
  }
  return hits;
}
const rows=[];
for(const [key,route] of cases){
  let worst=0,missing=0,maxStep=0,prev,first,errors=[],worstPoint;
  for(let s=0;s<route.length;s+=1){
    const p=route.sample(s); assert(Number.isFinite(p.y));
    const hits=surfaces(p.x,p.z),error=Math.min(...hits.map(y=>Math.abs(y-p.y)));
    if(!hits.length){missing++;first??=[Math.round(s),p.x,p.z,p.wayId];}
    else{errors.push(error); if(error>worst){worst=error;worstPoint=[Math.round(s),p.x,p.z,p.wayId];}}
    if(prev)maxStep=Math.max(maxStep,Math.hypot(p.x-prev.x,p.z-prev.z));
    prev=p;
  }
  errors.sort((a,b)=>a-b);
  rows.push({key,metres:Math.round(route.length),samples:Math.ceil(route.length),edges:route.edgeIds.length,missing,worst:+worst.toFixed(3),
    p99:+errors[Math.floor(errors.length*.99)].toFixed(3),maxStep:+maxStep.toFixed(3),first,worstPoint});
}
for(const row of rows){
  assert.equal(row.missing,0,'uncovered wheel centre on '+row.key+' '+JSON.stringify(row.first));
  assert(row.worst<.15,'pavement height drift on '+row.key);
  assert(row.maxStep<1.001,'discontinuous station on '+row.key);
}
const r=network.corridor('hubin-east');
let closest=Infinity,reference;
for(let s=2500;s<2560;s+=.01){
  const p=r.sample(s),d=Math.hypot(p.x+1125.585,p.z+1078.787);
  if(d<closest){
    closest=d;
    reference={s:+s.toFixed(2),x:+p.x.toFixed(3),z:+p.z.toFixed(3),vehicleY:+p.y.toFixed(3),
      pavedY:+surfaces(p.x,p.z).sort((a,b)=>Math.abs(a-p.y)-Math.abs(b-p.y))[0].toFixed(3)};
  }
}
assert(closest<.03 && Math.abs(reference.vehicleY-reference.pavedY)<.01);
const upper=islandWays.find(w=>w.id===127162217),lower=islandWays.find(w=>w.id===129281099);
let crossing;
for(let i=1;i<upper.points.length;i++)for(let j=1;j<lower.points.length;j++){
  const [x,z]=upper.points[i-1],[bx,bz]=upper.points[i],[cx,cz]=lower.points[j-1],[ex,ez]=lower.points[j];
  const dx=bx-x,dz=bz-z,ux=ex-cx,uz=ez-cz,det=dx*uz-dz*ux;
  if(Math.abs(det)<1e-8)continue;
  const t=((cx-x)*uz-(cz-z)*ux)/det,u=((cx-x)*dz-(cz-z)*dx)/det;
  if(t<0||t>1||u<0||u>1)continue;
  const px=x+dx*t,pz=z+dz*t,ys=surfaces(px,pz);
  crossing={x:px,z:pz,lower:Math.min(...ys),upper:Math.max(...ys),pierExcluded:!!pierOverRoad(upper,px,pz)};
}
assert(crossing?.pierExcluded && crossing.upper-crossing.lower-.82>4.4,'interchange clearance');
assert(!upper.joins.some(([,node])=>lower.joins.some(([,other])=>node===other)));
const coastLoop=network.corridor('huandao-coastal-loop');
assert(coastLoop.edgeIds.some(id=>id.startsWith('1388159487/')) && coastLoop.edgeIds.some(id=>id.startsWith('127162296/')));
assert(Math.hypot(coastLoop.sample(0).x-coastLoop.sample(coastLoop.length).x,coastLoop.sample(0).z-coastLoop.sample(coastLoop.length).z)<.02);
console.log(JSON.stringify({ways:islandWays.length,edges:network.edges.size,oneMetreWheelSamples:rows.reduce((sum,r)=>sum+r.samples,0),rows,
  fixedReference:reference,interchange:crossing,coastalLoopMetres:Math.round(coastLoop.length)},null,2));
