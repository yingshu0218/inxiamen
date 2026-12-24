// Run from the project root. Optionally write the before/after plan to an SVG path.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';

const vite = await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true, ws:false, hmr:false,watch:null}});
try {
const load = name => vite.ssrLoadModule('/src/'+name);
const { buildCity, decodeCityLayout } = await load('city-layout.js');
const { applyResidentialBlocks } = await load('residential-blocks.js');
const { buildJinyuanStreet, levelWalk, signalCrossing, gardenWalk, gardenFrame, gardenRows, northGate, replacesJinyuanBuilding, replacesJinbangFootbridge, fitJinyuanFrontage } = await load('jinyuan-street.js');
const { measuredPath } = await load('measured-path.js');
const { elevationField } = await load('geography.js');
const { ObstacleIndex } = await load('scenery-mesh.js');
const { airportFrame } = await load('airport-layout.js');
const { brtLinks, brtRoadHeight } = await load('brt-layout.js');
const { runway, tourStops, venueViews } = await load('route.js');



const read=name=>fs.readFileSync('public/geo/'+name);
const meta=JSON.parse(read('xiamen-relief.json'));
const samples=read('xiamen-relief.bin');
const terrain=elevationField(meta,new Int16Array(samples.buffer,samples.byteOffset,samples.length/2),meta.metresPerUnit);
const geo={heightAt:terrain,roadTerrainAt:terrain,islands:{gulangyu:[]}};
const buffer=read('city-layout.bin');
const slice=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const records=decodeCityLayout(slice(buffer));
const plans=JSON.parse(read('residential-blocks.json')).blocks;
let pos=8;
const nearby=[];
for(const b of records){
  const bytes=8+b.rings.reduce((n,r)=>n+2+r.length*4,0);
  if(b.rings[0].some(([x,z])=>x>-2480&&x< -1830&&z>700&&z<1210))nearby.push(buffer.subarray(pos,pos+bytes));
  pos+=bytes;
}
const header=Buffer.from(buffer.subarray(0,8));header.writeUInt32LE(nearby.length,4);
const local=slice(Buffer.concat([header,...nearby]));
const before=[...applyResidentialBlocks(decodeCityLayout(local),plans)];
const removed=before.filter(replacesJinyuanBuilding);
const root=new THREE.Group(), material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
const street=new ObstacleIndex(), city=new ObstacleIndex(), signs=[], plantings=[];
buildJinyuanStreet(root,geo,material,street,signs,plantings);
const volumes=[...new Set([...street.cells.values()].flat())];
assert(root.children[0].geometry.getAttribute('position').array.every(Number.isFinite));
await buildCity(root,geo,airportFrame(runway),material,city,local,undefined,plans);
root.updateMatrixWorld(true);
const roads=JSON.parse(read('urban-streets.json')).roads;
const bridgeRecords=roads.filter(([k,f,,...p])=>replacesJinbangFootbridge(k,f,p));
assert.equal(bridgeRecords.length,1);
const gate=[...tourStops,...venueViews].find(s=>s.id==='jinbang-north');
assert.deepEqual(northGate,[gate.view.x,gate.view.z]);
const cameras=tourStops.filter(s=>s.id==='jinyuan-garden'||s.id==='jinyuan-street').map(s=>{
  const point=new THREE.Vector3(s.view.x,s.view.y,s.view.z);
  const camera=new THREE.PerspectiveCamera(s.fov,16/9,1,15000);
  camera.position.copy(point);camera.lookAt(s.x,s.focusHeight,s.z);camera.updateMatrixWorld();
  const visible=(x,y,z)=>{
    const target=new THREE.Vector3(x,y,z),screen=target.clone().project(camera);
    const delta=target.sub(point);
    const ray=new THREE.Raycaster(point,delta.clone().normalize(),.05,delta.length()-.20);
    return Math.abs(screen.x)<1&&Math.abs(screen.y)<1&&Math.abs(screen.z)<1&&!ray.intersectObjects(root.children).length;
  };
  const roofs=gardenRows.map(([lo,hi,n,s])=>gardenFrame((lo+hi)/2,(n+s)/2))
    .filter(([x,z])=>visible(x,street.heightAt(x,z)+.3,z)).length;
  const sign=signs[0], plaque=[(sign.a[0]+sign.b[0])/2,sign.y+sign.height/2,(sign.a[1]+sign.b[1])/2];
  const floor=Math.max(terrain(point.x,point.z),city.heightAt(point.x,point.z),street.heightAt(point.x,point.z));
  return {id:s.id,clearance:+(point.y-floor).toFixed(2),roofs,plaqueVisible:visible(...plaque)};
});
const deckY=Math.max(...gardenWalk.slice(12,14).map(p=>terrain(...p)))+5.1;
function checkWalk(points,bridgeRoute) {
  const obstructions=[],heights=points.map((p,i)=>bridgeRoute&&(i===12||i===13)?deckY:terrain(...p)+.54);
  let samples=0;
  for(let j=0;j<points.length-1;j++){
    const seg=measuredPath(points.slice(j,j+2));
    for(let d=.25;d<seg.length;d+=.5){
      const p=seg.sample(d),t=d/seg.length;
      const walkingY=heights[j]*(1-t)+heights[j+1]*t;
      for(const offset of [-.55,0,.55]){
        const x=p.x-p.uz*offset,z=p.z+p.ux*offset;
        const top=Math.max(city.heightAt(x,z),street.heightAt(x,z));
        if(top>walkingY+1.75)obstructions.push([j,+x.toFixed(1),+z.toFixed(1)]);
        samples++;
      }
    }
  }
  return {length:+measuredPath(points).length.toFixed(1),samples,obstructions:obstructions.length,first:obstructions.slice(0,2)};
}
const bridgeWalk=checkWalk(gardenWalk,true),crosswalk=checkWalk(levelWalk,false);
const {xiahe}=brtLinks, bridge=measuredPath(gardenWalk.slice(12,14));
let underside=Infinity,pierDistance=Infinity,crossingPierDistance=Infinity;
const crossingPath=measuredPath(signalCrossing);
for(let s=0;s<=bridge.length;s+=.2){
  const p=bridge.sample(s),b=xiahe.path.nearest(p.x,p.z);
  if(b.distance<4.6)underside=Math.min(underside,brtRoadHeight(geo,xiahe,b.s)-1.76-street.heightAt(p.x,p.z));
}
for(let s=30;s<xiahe.path.length-10;s+=30) {
  const p=xiahe.path.sample(s);
  pierDistance=Math.min(pierDistance,bridge.nearest(p.x,p.z).distance);
  crossingPierDistance=Math.min(crossingPierDistance,crossingPath.nearest(p.x,p.z).distance);
}
const housing=gardenRows.map(([lo,hi,n,s])=>gardenFrame((lo+hi)/2,(n+s)/2));
const duplicates=housing.filter(([x,z])=>city.heightAt(x,z)>terrain(x,z)+2);
const court=gardenFrame(63,-40.5);
assert.equal(city.heightAt(...court),0);
if(process.argv[2]) {
  const width=616,height=542,scale=1.65;
  const polygon=(ring,color)=>'<polygon points="'+ring.map(([x,z])=>[(x+2248)*scale,(z-808)*scale].map(n=>n.toFixed(1)).join(',')).join(' ')+'" fill="'+color+'" stroke="#25332f" stroke-width=".65"/>';
  const baseRoads=roads.filter(r=>r.slice(3).some((v,i)=>i%2===0 && v>-2300&&v< -1850&&r[i+4]>740&&r[i+4]<1150));
  const streets=baseRoads.map(([k,f,l,...p])=>'<polyline points="'+p.reduce((str,v,i)=>str+(i%2?((v-808)*scale).toFixed(1)+' ':((v+2248)*scale).toFixed(1)+','),'')+'" stroke="'+(l?'#b2b6ab':'#dfdfd5')+'" fill="none" stroke-width="'+Math.max(1.4,(k+2)*1.3)+'"/>').join('');
  const scene=(after)=>streets+before.filter(b=>!after||!replacesJinyuanBuilding(b)).map(b=>polygon((after?fitJinyuanFrontage(b):b).rings[0],'#c3c6bd')).join('')+
    (after?volumes.filter(v=>v.points.length>2).map(v=>polygon(v.points,'#bd8865')).join(''):'')+
    '<polyline points="'+gardenWalk.map(([x,z])=>[(x+2248)*scale,(z-808)*scale].join(',')).join(' ')+'" fill="none" stroke="#00756e" stroke-width="2.2"/>'+
    '<polyline points="'+levelWalk.slice(11).map(([x,z])=>[(x+2248)*scale,(z-808)*scale].join(',')).join(' ')+'" fill="none" stroke="#00756e" stroke-dasharray="4,3" stroke-width="2.3"/>';
  const labels=['改前 · PR #1 普通楼','改后 · 住宅、沿街建筑和天桥'];
  const annotations=[[-2212,930,'西侧街口',-12,16],[-2051,849,'凯旋市集',-18,-14],[-1990,1109,'公园北门',-49,21],[-1957,1071,'天桥',13,4]];
  const tags=annotations.map(([x,z,label,dx,dy])=>'<g transform="translate('+((x+2248)*scale)+','+((z-808)*scale)+')"><circle r="3" fill="#006b61"/><rect x="'+(dx-2)+'" y="'+(dy-12)+'" width="'+(label.length*13+4)+'" height="16" rx="2" fill="#f9f7f1"/><text x="'+dx+'" y="'+dy+'" font-size="13" fill="#25332f">'+label+'</text></g>').join('');
  const panels=labels.map((title,i)=>'<g transform="translate('+(15+i*(width+12))+',52)"><rect width="'+width+'" height="'+height+'" fill="#f5f3ed"/><g clip-path="url(#area)">'+scene(i)+tags+'</g><text y="-14">'+title+'</text></g>').join('');
  fs.writeFileSync(process.argv[2],'<svg xmlns="http://www.w3.org/2000/svg" width="1274" height="645" viewBox="0 0 1274 645"><defs><clipPath id="area"><rect width="'+width+'" height="'+height+'"/></clipPath></defs><rect width="1274" height="645" fill="white"/><g font-family="PingFang SC, sans-serif" font-size="22" fill="#25332f">'+panels+'<text x="18" y="626" font-size="17">北向上　绿色为同一路线　灰色为普通楼　褐色为本轮模型</text><path d="M1088 620h82.5" stroke="#25332f" stroke-width="2"/><text x="1183" y="626" font-size="17">50 米</text></g></svg>');
}
console.log(JSON.stringify({removed:removed.length,bridgeRecords:bridgeRecords.length,bridgeWalk,crosswalk,duplicates:duplicates.length,
  bridgeHeadroom:+underside.toFixed(2),nearestBrtPierAxis:+pierDistance.toFixed(2),crossingPierAxis:+crossingPierDistance.toFixed(2),gate:northGate,cameras,
  triangles:root.children[0].geometry.index.count/3,signs:signs.map(s=>s.label)},null,2));
assert.equal(bridgeWalk.obstructions,0);
assert.equal(crosswalk.obstructions,0);
assert(crossingPierDistance>3.6);
assert.equal(duplicates.length,0);
assert.equal(removed.length,14);
assert.equal(before.filter(b=>fitJinyuanFrontage(b)!==b).length,1);
assert(underside>2.1 && pierDistance>3.7);
assert(cameras.every(c=>c.clearance>1));
assert(cameras[0].roofs>=5 && cameras[1].plaqueVisible);
} finally { await vite.close(); }
