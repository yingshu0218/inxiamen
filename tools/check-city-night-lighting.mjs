import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Vector3, MathUtils } from 'three';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,watch:null}});
const load=name=>vite.ssrLoadModule(name);
const { loadMainlandRoadGeography }=await load('/tools/mainland-road-geography.mjs');
const { airportFrame }=await load('/src/airport-layout.js');
const { runway }=await load('/src/route.js');
const { solarDay, clockText, lightPresetMinute }=await load('/src/atmosphere.js');
const { buildHubinRoad }=await load('/src/landmark-hubin-road.js');
const { buildYanwu }=await load('/src/landmark-yanwu.js');
const { addStreets }=await load('/src/scenery-streets.js');
const { MeshBatch, LampBatch, ObstacleIndex, litSurface }=await load('/src/scenery-mesh.js');
const { fixtures, approachCityDarkness }=await load('/src/city-night-lighting.js');

await vite.close();

const geo=loadMainlandRoadGeography(), lights=new LampBatch(), group=new Group();
const kinds=new Map(Object.entries(fixtures).map(([key,p])=>[Math.round(p.gain*255),key]));
const batch=new MeshBatch(), obstacles=new ObstacleIndex();
buildHubinRoad(batch,geo,lights,obstacles,[]);
buildYanwu(batch,geo,lights,obstacles);
const records=JSON.parse(readFileSync('public/geo/urban-streets.json')).roads.filter(r=>
  r[0]===4 && r[1]===0 && r[2]===0 && r.slice(3).some((x,i,p)=>
    i%2===0 && x>=0 && x<1500 && p[i+1]>-180 && p[i+1]<250));
addStreets(group,geo,records,null,airportFrame(runway),lights,[]);
// Check modeled support beneath fixtures whose plan projection is water.
const triangles=new Map(), cell=32;
const bucket=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
for(let i=0;i<batch.indices.length;i+=3){
  const tri=batch.indices.slice(i,i+3).map(v=>batch.positions.slice(3*v,3*v+3));
  const xs=tri.map(v=>v[0]), zs=tri.map(v=>v[2]);
  for(let k=Math.floor(Math.min(...xs)/cell);k<=Math.floor(Math.max(...xs)/cell);k++){
    for(let j=Math.floor(Math.min(...zs)/cell);j<=Math.floor(Math.max(...zs)/cell);j++){
      const key=k+','+j;
      if (!triangles.has(key)) triangles.set(key,[]);
      triangles.get(key).push(tri);
    }
  }
}
function supported(x,y,z){
  return triangles.get(bucket(x,z))?.some(([a,b,c])=>{
    const bx=b[0]-a[0], bz=b[2]-a[2], cx=c[0]-a[0], cz=c[2]-a[2], det=bx*cz-bz*cx;
    if(Math.abs(det)<1e-8) return false;
    const u=((x-a[0])*cz-(z-a[2])*cx)/det, v=(bx*(z-a[2])-bz*(x-a[0]))/det;
    const h=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);
    return u>=-1e-5 && v>=-1e-5 && u+v<=1.00001 && h<=y+.03 && h>0 && y-h<10;
  });
}
const count={}, wet={}, unsupported=[], darkness={value:0};
const dots=lights.finish(group,darkness);
assert.equal(dots.material.uniforms.dusk,darkness);
assert.equal(dots.geometry.attributes.position.count,dots.geometry.attributes.lampProfile.count);
for(let i=0;i<lights.strength.length;i++){
  const name=kinds.get(lights.profiles[i*3+2]);
  if (!name) continue;
  count[name]=(count[name]??0)+1;
  const [x,y,z]=lights.positions.slice(3*i,3*i+3);
  assert.ok([x,y,z].every(Number.isFinite));
  if (geo.waterAt(x,z) || geo.coastDistance(x,z)<0) {
    wet[name]=(wet[name]??0)+1;
    if(!supported(x,y,z)) unsupported.push({name,x,y,z});
  }
}
assert.ok(Object.keys(fixtures).every(key=>count[key]>0));
assert.equal(wet.led??0,0);
assert.deepEqual(unsupported,[]);
const styles=[...batch.surfaces.filter((_,i)=>i%2===0)];
assert.ok(styles.includes(litSurface.hubinAvenue) && styles.includes(litSurface.yanwuRail));
assert.ok(group.children.some(n=>n.geometry?.attributes.surfaceData?.array.includes(litSurface.lianqianLED)));
const day=solarDay(new Date('2026-11-27T04:00:00Z'));
const presets=['afternoon','blue','night'].map(preset=>{
  const m=lightPresetMinute(day,preset),sun=day.direction(m,new Vector3());
  const dark=1-MathUtils.smoothstep(sun.y,-.12,.045);
  const gain=Object.fromEntries(Object.entries(fixtures).map(([k,p])=>{
    const byte=v=>Math.round(v*255)/255;
    return [k,+((MathUtils.smoothstep(dark,byte(p.start),byte(p.end))*(.56+.44*MathUtils.smoothstep(dark,.78,1))*byte(p.gain)).toFixed(4))];
  }));
  return {preset,time:clockText(m),dark,gain};
});
let d=0, maxStep=0;
for(let i=0;i<120;i++){
  const n=approachCityDarkness(d,1,1/60);
  assert.ok(n>=d && n<1);
  maxStep=Math.max(maxStep,n-d); d=n;
}
assert.ok(maxStep<.05 && d>.997);
console.log(JSON.stringify({sceneDate:'2026-11-27',roadRecords:records.length,profileCounts:count,
  waterMaskHits:wet,unsupportedOverWater:unsupported.length,pointDrawObjects:group.children.filter(n=>n.isPoints).length,profileAttributeBytes:dots.geometry.attributes.lampProfile.array.byteLength,
  presets,riseAt60Hz:{maxStep,afterTwoSeconds:d}},null,2));
