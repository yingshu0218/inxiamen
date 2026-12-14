// Run from the project root. An optional output path exports the model's WGS84 trace.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { tracks, coastLanding } from '../src/parks/linhai/layout.js';
import { trailProfile, buildLinhai } from '../src/parks/linhai/scenery.js';
import { linhaiViews } from '../src/parks/linhai/views.js';
import { MeshBatch } from '../src/scenery-mesh.js';

const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{ws:false,middlewareMode:true,hmr:false,watch:null}});
let geo,registered;
try {
  const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  geo=loadMainlandRoadGeography();
  registered=(await vite.ssrLoadModule('/src/route.js')).venueViews;
} finally { await vite.close(); }

const net=new Map(),key=p=>p.join(',');
for(const {points} of tracks)for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(const [from,to] of [[a,b],[b,a]]){
    if(!net.has(key(from)))net.set(key(from),[]);
    net.get(key(from)).push([key(to),d]);
  }
}
const start=key(tracks[0].points[0]),end=key(coastLanding);
const distance=new Map([[start,0]]),via=new Map(),queue=[start];
for(let i=0;i<queue.length;i++){
  const k=queue[i];
  for(const [next,d] of net.get(k)){
    const cost=distance.get(k)+d;
    if(cost>=(distance.get(next)??Infinity))continue;
    distance.set(next,cost);via.set(next,k);queue.push(next);
  }
}
assert.equal(distance.size,net.size);
const through=[];
for(let k=end;k!==undefined;k=via.get(k))through.push(k.split(',').map(Number));
through.reverse();
assert.equal(key(through[0]),start);
const paths=trailProfile(geo),joined=new Map(),bodies={};
let minClearance=Infinity,samples=0;
for(const {source,rows,width} of paths)for(const [i,b] of rows.entries()){
  const k=[b.x,b.z].map(n=>n.toFixed(1)).join(',');
  if(joined.has(k))assert(Math.abs(joined.get(k)-b.y)<.001,'unequal joint '+source);
  joined.set(k,b.y);
  if(!i)continue;
  const a=rows[i-1],n=Math.ceil((b.s-a.s)/1.4);
  for(let j=0;j<=n;j++)for(const side of [-.5,0,.5]){
    const t=j/n,offset=width*side;
    const x=(a.x+a.rx*offset)*(1-t)+(b.x+b.rx*offset)*t;
    const z=(a.z+a.rz*offset)*(1-t)+(b.z+b.rz*offset)*t;
    const y=a.y+(b.y-a.y)*t;
    const water=geo.waterAt(x,z);
    minClearance=Math.min(minClearance,y-Math.max(geo.roadTerrainAt(x,z),water?water.h+.13:-Infinity));
    samples++;
  }
}
assert(minClearance>0,'deck below rendered terrain or water');
const lakeRecords=JSON.parse(readFileSync('public/geo/inland-water.json')).water;
const selected=lakeRecords.filter(l=>['东山水库','湖边水库','上李水库'].includes(l.name));
assert.equal(selected.length,3);
for(const lake of selected){
  const ring=lake.rings[0],xs=ring.filter((_,i)=>i%2===0),zs=ring.filter((_,i)=>i%2);
  let wet=0,exposed=0;
  for(let x=Math.min(...xs);x<Math.max(...xs);x+=6)for(let z=Math.min(...zs);z<Math.max(...zs);z+=6){
    if(geo.waterAt(x,z)?.name!==lake.name)continue;
    wet++;if(geo.roadTerrainAt(x,z)>=lake.h+.13)exposed++;
  }
  assert(wet>100&&exposed/wet<.002);
  bodies[lake.name]={level:lake.h,samples:wet,exposed};
}
const batch=new MeshBatch(),trees=[];
buildLinhai(batch,geo,null,{heightAt:()=>0},[],trees);
assert(batch.positions.every(Number.isFinite)&&batch.indices.length>0);
for(const view of linhaiViews){
  assert(registered.some(v=>v.id===view.id));
  for(let j=0;j<=100;j++){
    const t=j/100,x=view.view.x+(view.x-view.view.x)*t,z=view.view.z+(view.z-view.view.z)*t;
    assert(view.view.y+(view.focusHeight-view.view.y)*t>geo.heightAt(x,z),'terrain obscures '+view.id);
  }
}
if(process.argv[2]){
  const wgs=([x,z])=>[+(118.125+x/101220).toFixed(7),+(24.48-z/111100).toFixed(7)];
  const feature=(properties,type,coordinates)=>({type:'Feature',properties,geometry:{type,coordinates}});
  const main=feature({name:'五缘湾至天泉步道广场，游戏最短连通线'},'LineString',through.map(wgs));
  const sections=tracks.map(w=>feature({source:w.source,kind:w.kind},'LineString',w.points.map(wgs)));
  const reservoirs=selected.map(l=>feature({name:l.name,level:l.h},'Polygon',l.rings.map(flat=>{
    const ring=[];
    for(let i=0;i<flat.length;i+=2)ring.push(wgs([flat[i],flat[i+1]]));
    return [...ring,ring[0]];
  })));
  writeFileSync(process.argv[2],JSON.stringify({type:'FeatureCollection',features:[main,...sections,...reservoirs]})+'\n');
}
console.log(JSON.stringify({connectedVertices:distance.size,throughMetres:distance.get(end),
  networkMetres:tracks.reduce((s,w)=>s+w.path.length,0),deckSamples:samples,minClearance,bodies,
  triangles:batch.indices.length/3,crownCandidates:trees.length,registeredViews:linhaiViews.length},null,2));
