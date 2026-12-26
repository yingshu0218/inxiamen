// Exercise the actual GLB, assembly and airline swap without a DOM or GPU.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Raycaster, Texture, TextureLoader, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createServer } from 'vite';
import { AIRLINES } from '../src/airlines.js';

const near = (a,b) => assert(Math.abs(a-b)<.003, `${a} vs ${b}`);
const dimensions = model => new Box3().setFromObject(model,true).getSize(new Vector3()).toArray();
const file = url => readFileSync('public'+url);

// Use connected components, not vertex counts. A co-rendered high-speed
// disk or duplicated spinner would add a component in each engine.
function checkFan(mesh) {
  const {position} = mesh.geometry.attributes;
  const indices = mesh.geometry.index.array;
  const parent = Array.from({length:position.count},(_,i)=>i);
  function find(i) {
    while (parent[i]!==i) i=parent[i];
    return i;
  }
  for (let i=0;i<indices.length;i+=3) {
    parent[find(indices[i+1])]=find(indices[i]);
    parent[find(indices[i+2])]=find(indices[i]);
  }
  const radii = new Map();
  for (let i=0;i<position.count;i++) {
    const id=find(i);
    const r=Math.hypot(position.getX(i),position.getY(i));
    radii.set(id, Math.max(r,radii.get(id)??0));
  }
  const blades = [...radii.values()].filter(r=>r>1);
  assert.equal(blades.length,18);
  assert.equal(radii.size,19);
  blades.forEach(radius=>near(2*radius,111.1*.0254));
}

const server=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,watch:null,hmr:false,ws:false}});
try {
  const {createDreamliner}=await server.ssrLoadModule('/src/dreamliner.js');
  const {createTrafficModels,setTrafficGear,trafficTypes}=await server.ssrLoadModule('/src/air-traffic-model.js');
  // Only the image decode and contact-shadow canvas are stubbed. Keep the
  // loader's real URL remapping and verify every requested local file exists.
  globalThis.self=globalThis;
  const context={createRadialGradient:()=>({addColorStop(){}}), fillRect(){}};
  globalThis.document={createElement:()=>({getContext:()=>context})};
  function texture(path) {
    assert(file(path).length);
    return new Texture({path,close(){this.closed=true;}});
  }
  GLTFLoader.prototype.loadAsync=function(path) {
    this.manager.addHandler(/\.(jpg|png|webp)$/,{
      load:(url,ready)=>ready(texture(this.manager.resolveURL(url))),
    });
    const data=file(path);
    return this.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'/aircraft/787/');
  };
  let fail=false;
  TextureLoader.prototype.loadAsync=async url=>{
    if (fail && url.endsWith('ge-nacelles.webp')) throw Error('failed engine decode');
    return texture(url);
  };

  const jet=await createDreamliner();
  const fans=[], sleeves=[], wheels=[], paint=new Map();
  jet.group.traverse(obj=>{
    const role=obj.userData.kind;
    if (role==='fan') fans.push(obj);
    if (role==='reverse') sleeves.push(obj);
    if (role==='wheel') wheels.push(obj);
    if (['Porcelain paint','GEnx nacelle'].includes(obj.material?.name))
      paint.set(obj.material,obj.material.map);
  });
  assert.deepEqual([fans.length,sleeves.length,wheels.length],[2,2,5]);
  assert(paint.size>=2);
  fans.forEach(checkFan);
  dimensions(jet.group).forEach((size,i)=>near(size,[60.12,17.02,62.81][i]));
  wheels.forEach(wheel=>near(new Box3().setFromObject(wheel,true).min.y,-jet.groundClearance));
  jet.update(.016,{grounded:true,noseSteering:0,gear:1,pitch:0,speed:65,flaps:1,spoilers:1,
    noseOnGround:true,reverseThrust:1,throttle:0,heading:0,altitude:jet.groundClearance},0);
  sleeves.forEach(part=>near(part.position.z,.78));
  fans.forEach(part=>assert(part.rotation.z>0));

  function checkPaint(id) {
    assert.equal(jet.group.userData.airlineId,id);
    const airline=AIRLINES.find(a=>a.id===id);
    for(const [material,binding] of paint) {
      assert.equal(material.map,binding,'shadow samplers must keep the same texture');
      const name=material.name==='Porcelain paint'?airline.skin:airline.engine;
      assert.equal(binding.image.path,'/aircraft/787/'+name);
      assert(!binding.image.closed);
    }
  }
  checkPaint('xiamenair');
  fail=true;
  await assert.rejects(jet.setAirline('hainan'),/failed engine/);
  checkPaint('xiamenair');
  fail=false;
  const old=[...paint.values()].map(map=>map.image);
  await Promise.all([jet.setAirline('hainan'),jet.setAirline('china-southern')]);
  checkPaint('china-southern');
  assert(old.every(img=>img.closed));
  for (const name of ['hainan','xiamenair']) {
    await jet.setAirline(name);
    checkPaint(name);
  }

  const traffic=createTrafficModels();
  const budgets={};
  for(const [id,type] of Object.entries(trafficTypes)) {
    const {body,gear}=traffic.create('xiamenair',id);
    const [span,height,length]=dimensions(body);
    near(span,type.span);
    near(length,type.length);
    near(height,id==='B738'?12.54:11.76);
    for (const section of [body,gear]) {
      const geo=section.geometry;
      assert(geo.attributes.uv.array.every(n=>n>=0&&n<=1));
      assert(geo.attributes.position.array.every(Number.isFinite));
    }
    // The rendered struts must reach the wing, including at intermediate
    // gear settings. An upward translation would poke through the top.
    const xyz=gear.geometry.attributes.position;
    const vertex=i=>gear.getVertexPosition(i,new Vector3());
    for(const side of [-1,1]) {
      const x=2.83*side;
      const ray=new Raycaster(new Vector3(x,-2,type.axle),new Vector3(0,1,0));
      const [lower,upper]=ray.intersectObject(body,false).map(hit=>hit.point.y);
      const leg=Array.from({length:xyz.count},(_,i)=>i).filter(i=>Math.abs(xyz.getX(i)-x)<.15);
      const pivot=Math.max(...leg.map(i=>xyz.getY(i)));
      assert(pivot>lower && pivot<upper, `${id} disconnected main leg`);
    }
    const start=vertex(10).distanceTo(vertex(28));
    for(let i=0;i<=40;i++) {
      setTrafficGear(gear,1-i/40);
      assert.equal(gear.visible,i<40);
      near(vertex(10).distanceTo(vertex(28)),start);
      for(let j=0;j<xyz.count;j++) {
        const p=vertex(j);
        if(Math.abs(p.x)>type.radius) assert(p.y<0,'leg protrudes through wing');
      }
    }
    // No last-frame pop when the nose wheels disappear into the bay.
    setTrafficGear(gear,.0101);
    const ray=new Raycaster();
    for(let j=0;j<xyz.count;j++) {
      if (xyz.getZ(j)>-10) continue;
      const p=vertex(j);
      ray.set(new Vector3(p.x,-5,p.z),new Vector3(0,1,0));
      const hull=ray.intersectObject(body,false)[0];
      assert(hull && p.y>hull.point.y, `${id} nose gear outside bay at stow ${p.toArray()} vs ${hull?.point.y}`);
    }
    assert.equal(traffic.create('xiamenair',id).body.geometry,body.geometry);
    budgets[id]=[body,gear].map(m=>m.geometry.index.count/3);
    assert(budgets[id][0]<=(id==='B738'?668:688) && budgets[id][1]<=564);
  }
  const atlas=file('/aircraft/xiamenair-traffic.webp');
  assert.equal(atlas.toString('ascii',8,12),'WEBP');
  assert(atlas.length<200*1024);
  traffic.dispose();
  console.log(JSON.stringify({fanBlades:18,paintBindings:paint.size,budgets,atlasBytes:atlas.length}));
} finally {
  await server.close();
}
