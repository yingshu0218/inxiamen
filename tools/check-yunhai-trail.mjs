import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {openWorld} from './streaming-headless-world.mjs';

const world=await openWorld(resolve(process.argv[2]??'.'),true);
try {
  const {geo,load,three,scenery,scene}=world;
  const modules=await Promise.all([
    'parks/yunhai/layout','parks/yunhai/scenery','parks/linhai/scenery','parks/linhai/structures',
    'parks/yunhai/bridges','parks/yunhai/wuling-rail','parks/yunhai/structures','parks/yunhai/views',
    'scenery-mesh','road-pavement','route','parks/trail-structures','island-road-surface',
  ].map(n=>load('src/'+n+'.js')));
  const [
    {yunhaiProfile,sharedJunction,hubianJunction,hubianSharedBridge},{buildYunhai},{trailProfile},{linhaiStructurePaths},
    {yunhaiBridges,roadClearanceAt},{wulingRails,wulingRailLevel},{trailStation},{yunhaiViews},
    {LampBatch,MeshBatch},{pavementHeightAt},route,{drawTrailSections,trailTerrain},{islandWays},
  ]=modules;
  const linhai=trailProfile(geo),paths=yunhaiProfile(geo,linhai);
  const sharedIds=['839802289','895819326','472104832','895819327','ortho-bay','348206548','1231732555','1231732567',hubianSharedBridge];
  const shared=linhai.filter(p=>sharedIds.includes(p.source));
  const graph=new Map();
  const key=(x,z)=>x.toFixed(1)+','+z.toFixed(1);
  function node(id){
    if(!graph.has(id))graph.set(id,[]);
    return graph.get(id);
  }
  for(const path of [...paths,...shared]){
    const id=path.id??path.source;
    for(let i=1;i<path.points.length;i++){
      const a=path.points[i-1],b=path.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const ka=key(...a),kb=key(...b);
      const kind=path.kind==='viaduct'||path.kind==='deck'||path.kind==='hex'||path.kind==='hemei'?'elevated':path.kind==='owned'?'reused':'ground';
      if(ka!==kb){node(ka).push([kb,len,kind,id]);node(kb).push([ka,len,kind,id]);}
    }
  }
  function lengthTo(from,to,{avoid}={}){
    const base=key(...from),goal=key(...to),pending=[[0,base]],best=new Map([[base,0]]);
    const prev=new Map();
    while(pending.length){
      pending.sort((a,b)=>b[0]-a[0]);
      const [d,id]=pending.pop();
      if(best.get(id)<d)continue;
      if(id===goal){
        const byKind={elevated:0,ground:0,reused:0};
        const ways=new Set();
        for(let point=id;point!==base;){
          const [next,m,kind,way]=prev.get(point);
          byKind[kind]+=m;ways.add(way);point=next;
        }
        return {total:d,byKind,ways:[...ways].reverse()};
      }
      for(const [to,len,kind,way] of node(id)){
        if(way===avoid)continue;
        if(d+len>=(best.get(to)??Infinity))continue;
        best.set(to,d+len);prev.set(to,[id,len,kind,way]);pending.push([d+len,to]);
      }
    }
    throw Error('Disconnected '+goal);
  }
  const west=[-5283.5,-454.4];
  const starts={
    jinshan:lengthTo(west,sharedJunction),
    wuyuan:lengthTo(west,[3702.5,-3921.8]),
    hubian:lengthTo(west,[4030.1,-2019.8]),
    tapuWest:lengthTo(west,[5894,-1727.3]),
    parkWithoutStairs:lengthTo(hubianJunction,[3711.9,-2662.9],{avoid:'1231732561'}),
  };
  assert(starts.tapuWest.total>starts.hubian.total+1800);
  assert(!paths.some(p=>p.id===hubianSharedBridge));
  const shore=linhai.find(p=>p.source===hubianSharedBridge);
  const shoreHead=shore.rows[0];
  const stairs=paths.find(p=>p.id==='1231732561').rows;
  const ramp=paths.find(p=>p.id==='1231732558').rows;
  const parkEnd=paths.find(p=>p.id==='1231732557').rows[0];
  const sharedPoint=p=>shore.rows.find(r=>key(r.x,r.z)===key(p.x,p.z));
  const stairHead=sharedPoint(stairs[0]),rampHead=sharedPoint(ramp[0]);
  const common=linhai.find(p=>p.source==='1231732567').rows.find(r=>key(r.x,r.z)===key(...hubianJunction));
  assert.equal(shoreHead.y,common.y);
  assert.equal(stairHead.y,stairs[0].y);
  assert.equal(rampHead.y,ramp[0].y);
  assert.equal(stairs.at(-1).y,parkEnd.y);
  assert(starts.parkWithoutStairs.ways.includes('1231732558'));
  assert(starts.parkWithoutStairs.ways.includes('1231732556'));
  const maxRiser=Math.max(...stairs.slice(1).map((row,i)=>Math.abs(row.y-stairs[i].y)));
  assert(maxRiser<.24);
  const selected=new Set(Object.values(yunhaiBridges).flatMap(b=>[b.name,b.way]));
  selected.add('895819355');
  selected.add(hubianSharedBridge);
  const callbacks=new Map(),collect=new MeshBatch();
  collect.landmarkRegister=(label,fn)=>callbacks.set(label,fn);
  buildYunhai(collect,geo,new LampBatch());
  const commonBridges=linhaiStructurePaths(linhai,geo).filter(p=>p.id==='1231732567'||p.id===hubianSharedBridge);
  drawTrailSections(collect,commonBridges,(x,z)=>trailTerrain(geo,x,z));
  const ray=new three.Raycaster(),up=new three.Vector3(0,1,0),down=up.clone().negate();
  const material=new three.MeshStandardMaterial();
  function cast(meshes,x,y,z,direction){
    ray.set(new three.Vector3(x,y,z),direction);
    ray.far=45;
    return ray.intersectObjects(meshes,false)[0]?.point.y;
  }
  function baseRoad(bridge,r){
    const estimate=roadClearanceAt(geo,bridge,r);
    if(!Number.isFinite(estimate))return null;
    return pavementHeightAt(geo,r.x,r.z,estimate)??estimate;
  }
  const clearance=[],shoreGeometry=[];
  for(const tier of [0,1,2]){
    const built=new Map();
    for(const [label,draw] of callbacks){
      if(!selected.has(label.split('/')[0]))continue;
      const batch=new MeshBatch();batch.landmarkTier=tier;
      draw(batch,tier===0);
      assert(batch.positions.every(Number.isFinite),label);
      const mesh=batch.finish(new three.Group(),material,label);
      built.set(label,mesh);
    }
    for(const [name,bridge] of Object.entries(yunhaiBridges)){
      const p=bridge.shared?linhai.find(p=>p.source===bridge.way):paths.find(p=>p.id===bridge.way);
      const meshes=[...built.values()].filter(m=>m&&(m.name.startsWith(bridge.way+'/')||m.name===bridge.name));
      const body=meshes.filter(m=>m.name.startsWith(bridge.way+'/'));
    let top=0,under=0,minGap=Infinity,minRailOffset=Infinity;
      for(let s=bridge.main[0]+2;s<bridge.main[1]-1;s+=2){
        const r=trailStation(p.rows,s);
        if(Number.isFinite(cast(body,r.x,r.y+4,r.z,down)))top++;
        if(Number.isFinite(cast(body,r.x,r.y-4,r.z,up)))under++;
        for(const lateral of [-1,0,1]){
          const at={...r,x:r.x+lateral*r.rx,z:r.z+lateral*r.rz};
          const road=baseRoad(bridge,at);
          if(road!==null){
            const soffit=cast(meshes,at.x,road+.1,at.z,up);
            assert(Number.isFinite(soffit),JSON.stringify({name,tier,at,road}));
            minGap=Math.min(minGap,soffit-road);
          }
        }
      }
      if(name==='wuling'){
        const pier=trailStation(p.rows,(bridge.rail[0]+bridge.rail[1])/2);
        for(const [j,alignment] of wulingRails.entries()){
          minRailOffset=Math.min(minRailOffset,alignment.path.nearest(pier.x,pier.z).distance);
          const crossing=trailStation(p.rows,bridge.rail[j]);
          const s=alignment.path.nearest(crossing.x,crossing.z).s;
          const rail=alignment.path.sample(s),level=wulingRailLevel(geo,rail.x,rail.z);
          const hit=cast(meshes,rail.x,level+.1,rail.z,up);
          assert(Number.isFinite(hit),JSON.stringify({name,tier,rail,level,crossing}));
          minGap=Math.min(minGap,hit-level);
        }
        assert(minRailOffset>2.3);
      }
      assert(top>30&&under===top,JSON.stringify({name,tier,top,under}));
      assert(minGap>=(name==='wuling'?7.3:5.0),JSON.stringify({name,tier,minGap}));
      clearance.push({name,kind:bridge.kind,tier,top,under,measuredGap:Number.isFinite(minGap)?minGap:null,
        railPierCentreDistance:Number.isFinite(minRailOffset)?minRailOffset:null,faces:meshes.reduce((n,m)=>n+m.geometry.index.count/3,0)});
    }
    const p={x:3166.41004,z:-2484.26402};
    const meshes=[...built.values()].filter(m=>m?.name.startsWith(hubianSharedBridge+'/'));
    ray.set(new three.Vector3(p.x,70,p.z),down);
    ray.far=60;
    const hits=ray.intersectObjects(meshes,false);
    const topHeights=[...new Set(hits.map(hit=>+hit.point.y.toFixed(5)))].filter(y=>y>27);
    assert.equal(topHeights.length,1,JSON.stringify({tier,p,topHeights}));
    shoreGeometry.push({tier,...p,topHeights});
  }
  const cityEntries=[...route.tourStops,...route.venueViews];
  const poses=yunhaiViews.map(v=>{
    assert(cityEntries.some(site=>site.id===v.id),v.id);
    const ground=geo.heightAt(v.view.x,v.view.z),y=Math.max(v.view.y,ground+2);
    return {id:v.id,eye:[v.view.x,y,v.view.z],target:[v.x,v.focusHeight,v.z],ground};
  });
  const camera=new three.PerspectiveCamera(54,16/9,.55,82000);
  const visible=(pattern,x,z)=>{
    const meshes=[];
    scene.traverseVisible(mesh=>{
      if(!mesh.isMesh||!pattern.test(mesh.name))return;
      const bounds=mesh.geometry.boundingBox??(mesh.geometry.computeBoundingBox(),mesh.geometry.boundingBox);
      if(!bounds?.min) return;
      const b=new three.Box3().copy(bounds).applyMatrix4(mesh.matrixWorld);
      if(b.min.x<=x&&x<=b.max.x&&b.min.z<=z&&z<=b.max.z)meshes.push(mesh);
    });
    return meshes;
  };
  async function move(id){
    const pose=poses.find(v=>v.id===id);
    camera.position.fromArray(pose.eye);
    camera.lookAt(...pose.target);
    let frames=0;
    do{
      scenery.updateView(1/60,camera,720);
      await new Promise(resolve=>setTimeout(resolve,2));
      frames++;
    }while((frames<40||scenery.streaming.busy)&&frames<500);
    assert(!scenery.streaming.busy,id);
    scene.updateMatrixWorld(true);
    const {errors,resident}=scenery.streaming.stats();
    assert.equal(errors,0,id);
    return {id,frames,resident};
  }
  const shorePoint=[3166.41004,-2484.26402];
  const trailNames=/云海线|林海线/;
  function residentShore(){
    const [x,z]=shorePoint;
    ray.set(new three.Vector3(x,62,z),down);
    ray.far=35;
    // The top stripe is 1.6 cm above its own deck, whereas the old duplicate
    // was about 2.9 m below it. A footing lower than 27 m is outside this ray.
    const hits=ray.intersectObjects(visible(trailNames,x,z),false).filter(hit=>hit.face.normal.y>.65);
    assert(hits.length>0,'Missing shared shore span');
    assert(hits.every(hit=>!hit.object.name.includes('云海线')),JSON.stringify(hits.map(h=>[h.object.name,h.point.y])));
    assert(hits.every(hit=>Math.abs(hit.point.y-hits[0].point.y)<.03),JSON.stringify(hits.map(h=>[h.object.name,h.point.y])));
    return [...new Set(hits.map(h=>h.object.name))].map(name=>({name,y:hits.find(h=>h.object.name===name).point.y}));
  }
  const streamed=[];
  streamed.push({...await move('yunhai-guanhu-under'),shore:residentShore()});
  const roadSamples=[];
  const roads=yunhaiBridges.guanhu.roads.map(id=>islandWays.find(w=>w.id===id));
  const main=commonBridges.find(p=>p.id===yunhaiBridges.guanhu.way);
  const pavementNames=/^滨海街巷 -?\d+,-?\d+$/;
  function actualClearance(x,z,expected){
    const pavement=cast(visible(pavementNames,x,z),x,expected+1.25,z,down);
    if(!Number.isFinite(pavement)||Math.abs(pavement-expected)>1.25)return null;
    const underside=cast(visible(trailNames,x,z),x,pavement+.04,z,up);
    return {x,z,pavement,underside,gap:underside-pavement};
  }
  for(let s=yunhaiBridges.guanhu.main[0];s<=yunhaiBridges.guanhu.main[1];s+=1.2){
    const r=trailStation(main.rows,s);
    for (const lateral of [-1.2,0,1.2]){
      const spot={...r,x:r.x+lateral*r.rx,z:r.z+lateral*r.rz};
      const expected=roadClearanceAt(geo,yunhaiBridges.guanhu,spot);
      if(!Number.isFinite(expected))continue;
      const hit=actualClearance(spot.x,spot.z,expected);
      if(hit&&Number.isFinite(hit.underside))roadSamples.push(hit);
    }
  }
  const exactRoad=actualClearance(3148.77641,-2451.31138,24.73303);
  assert(roads.every(Boolean)&&exactRoad?.gap>=5&&roadSamples.length>=30,JSON.stringify({exactRoad,samples:roadSamples.length}));
  const minimum=roadSamples.reduce((a,b)=>a.gap<b.gap?a:b);
  assert(minimum.gap>=5,JSON.stringify(minimum));
  const pierX=3150.21084,pierZ=-2441.93364;
  const pierDeck=cast(visible(pavementNames,pierX,pierZ),pierX,25.9,pierZ,down);
  const blockingHeights=[];
  for(let y=24.5;y<=28.01;y+=.25){
    const pool=visible(trailNames,pierX,pierZ);
    ray.set(new three.Vector3(pierX-1,y,pierZ),new three.Vector3(1,0,0));
    ray.far=2;
    if(ray.intersectObjects(pool,false).length)blockingHeights.push(y);
  }
  assert(Number.isFinite(pierDeck)&&blockingHeights.length===0,JSON.stringify({pierDeck,blockingHeights}));
  streamed.push(await move('yunhai-huzaishan'));
  streamed.push(await move('yunhai-guanyin-end'));
  streamed.push({...await move('yunhai-guanhu-under'),shore:residentShore()});
  const result={paths:paths.length,shortestRoutes:starts,sharedSeamMetres:shoreHead.y-common.y,eastSeamMetres:stairs[0].y-stairHead.y,
    rampSeamMetres:ramp[0].y-rampHead.y,shoreGeometry,clearance,poses,
    compiledRailIds:wulingRails.map(w=>w.id),landmarkParts:callbacks.size,streamed,
    shoreStairs:{length:stairs.at(-1).s,rise:stairs[0].y-stairs.at(-1).y,steps:stairs.length-1,maxRiser},
    actualGuanhuRoad:{samples:roadSamples.length,minimum,exactRoad,pier:{x:pierX,z:pierZ,road:pierDeck,blockingHeights}}};
  console.log(JSON.stringify(result,null,2));
} finally { world.scenery?.dispose(); await world.close(); }
