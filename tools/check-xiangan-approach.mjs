import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openWorld } from './streaming-headless-world.mjs';

const root = new URL('../',import.meta.url).pathname;
const bridgePlan=JSON.parse(readFileSync(new URL('../src/north-crossings-plan.json',import.meta.url)));
const world = await openWorld(root);
try {
  const {scene,scenery,geo,three,load} = world;
  const [{expoPoint,expoInterfaces},{approachRoads,approachPavements,metroExits,xianganApproachTerrain},
    {venueViews},{measuredPath},{geometryUsage},{shoreCrossingSupports}] = await Promise.all([
    load('src/xiangan-expo/layout.js'),load('src/xiangan-expo/approach/layout.js'),load('src/route.js'),
    load('src/measured-path.js'),load('src/streaming/scheduler.js'),load('src/xiangan-expo/approach/shore-crossing.js'),
  ]);
  scene.add(geo.group);
  scene.updateMatrixWorld(true);
  const base = scenery.group.children.filter(node=>/^翔安国博场外 · .+ · 地面$/.test(node.name));
  const crossing = scenery.group.children.find(node=>node.name==='翔安国博场外 · 荻花洲天桥');
  const terrain = geo.group.children.filter(node=>node.name===xianganApproachTerrain.name);
  const expoPaving = scenery.group.children.find(node=>node.name==='厦门国际博览中心 · 翔安展览中心 · 远景');
  assert.equal(base.length,4);
  assert(terrain.length>0);
  assert(crossing);
  const meshes = [...base,...terrain,crossing];
  for(const node of meshes){
    node.geometry.computeBoundingBox();
    assert(node.geometry.attributes.position.array.every(Number.isFinite),node.name);
    assert([node.geometry.boundingBox.min,node.geometry.boundingBox.max].every(p=>[p.x,p.y,p.z].every(Number.isFinite)));
  }
  const ray = new three.Raycaster(new three.Vector3(),new three.Vector3(0,-1,0),0,100);
  function cast(nodes,x,z){
    ray.ray.origin.set(x,60,z);
    return ray.intersectObjects(nodes.filter(({geometry:{boundingBox:{min,max}}})=>
      x>=min.x-.005 && x<=max.x+.005 && z>=min.z-.005 && z<=max.z+.005),false);
  }
  const faults = [], samples = [];
  for(const run of [...approachRoads,...approachPavements]){
    if(run.kind==='crossing')continue;
    let count=0,minGap=Infinity,maxGap=-Infinity,minGround=Infinity;
    for(const row of run.line.sections(5.4).slice(1,-1)){
      for(const d of [-.42,0,.42]){
        const x=row.x+row.rx*d*run.width,z=row.z+row.rz*d*run.width;
        const surface=cast(base,x,z)[0],ground=cast(terrain,x,z)[0];
        if(!surface || !ground){faults.push({id:run.id,s:row.s,reason:'surface or terrain missing',x,z});continue;}
        const gap=surface.point.y-ground.point.y;
        if(gap<.018 || gap>.34 || ground.point.y<.34)faults.push({id:run.id,s:row.s,reason:'grade/visibility',gap,ground:ground.point.y,x,z});
        count++; minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap);minGround=Math.min(minGround,ground.point.y);
      }
    }
    samples.push({id:run.id,kind:run.kind,length:run.line.length,probes:count,minGap,maxGap,minGround});
  }
  const connectors = [
    ['4号口至西登录厅',[[-115,-100],[-122,-100],[-123,-45],expoInterfaces.west]],
    ['6号口至西登录厅',[[-116,-157],[-122,-157],[-122,-100],[-123,-45],expoInterfaces.west]],
    ['2号口至会议中心外侧',[[-123,48],[-123,77],[-124,122],[-109,125],[-91,126]]],
    ['鸿江道至东登录厅',[[731,349],[935,348],[950,342],[953,329],[953,296],[952,192],[952,70],[952,-45],expoInterfaces.east]],
    ['北侧活动接面',[[585,-451],expoInterfaces.north]],
  ].map(([label,points])=>{
    const route=measuredPath(points.map(p=>expoPoint(...p)));
    let count=0, clear=Infinity, slope=0, previous;
    for(const row of route.sections(2.5).slice(1,-1)){
      for(const d of [-1.0,0,1.0]){
        const x=row.x+row.rx*d,z=row.z+row.rz*d,surface=cast(base,x,z)[0];
        if(!surface){faults.push({label,s:row.s,x,z,reason:'walk missing'});continue;}
        const h=surface.point.y, free=h+1.75-scenery.obstacleHeight(x,z);
        if(free<.15)faults.push({label,s:row.s,x,z,reason:'body collision',free});
        clear=Math.min(clear,free);count++;
        if(d!==0)continue;
        if(previous)slope=Math.max(slope,Math.abs(h-previous.h)/(row.s-previous.s));
        previous={h,s:row.s};
      }
    }
    return {label,len:route.length,count,clear,maxGradePercent:100*slope};
  });
  const controlSeams=Object.entries(expoInterfaces).map(([id,[u,v]])=>{
    const [x,z]=expoPoint(u,v);
    const [a,b]=id==='north'?[[u,v-.15],[u,v+.15]]:id==='west'?[[u-.15,v],[u+.15,v]]:[[u+.15,v],[u-.15,v]];
    const outside=cast(base,...expoPoint(...a))[0]?.point.y;
    expoPaving.geometry.computeBoundingBox();
    const inside=cast([expoPaving],...expoPoint(...b)).find(hit=>hit.point.y<3)?.point.y;
    assert(Math.abs(outside-2.10)<.012 && Math.abs(inside-outside)<.005,JSON.stringify({id,outside,inside}));
    return {id,x,z,outside,inside,joinHeight:2.1};
  });
  const shore = [
    ['鸿江道西侧海侧铺面',[-178,361],true],['鸿江道西侧岸道',[-115,409],true],
    ['复核旧掩膜已处海面的新岸地',[388,448],true],['鸿江道外湾水',[388,486],false],
    ['东侧道路外陆边',[1015,285],true],['扬帆路外的海湾',[1065,286],false],
    ['荻花洲湾水',[-280,465],false],
  ].map(([label,p,dry])=>{
    const [x,z]=expoPoint(...p),rendered=cast(terrain,x,z)[0]?.point.y ?? null;
    const ground=geo.rawHeightAt(x,z);
    assert(dry ? rendered>.18 && ground>.18 : rendered<.12 && ground<.12, JSON.stringify({label,p,rendered,ground}));
    return {label,x,z,ground,rendered,dry};
  });
  const portal=metroExits.map(exit=>{
    const [x,z]=expoPoint(exit.u,exit.v), roof=cast(base,x,z)[0]?.point.y;
    assert(roof>5.1 && scenery.obstacleHeight(x,z)>5.1);
    return {number:exit.number,x,z,roof,direction:exit.direction};
  });
  const under = new three.Raycaster(new three.Vector3(),new three.Vector3(0,1,0),0,15);
  const crossingChecks = approachRoads.filter(road=>/^(hongjiang|yangfan)/.test(road.id)).map(road=>{
    let columns=0,clearance=Infinity;
    for (const row of road.line.sections(2.5)) {
      for (const d of [-.40,0,.40]) {
        const x=row.x+row.rx*d*road.width,z=row.z+row.rz*d*road.width;
        const roadHeight=cast(base,x,z)[0]?.point.y;
        if(roadHeight===undefined)continue;
        under.ray.origin.set(x,roadHeight+.02,z);
        const underside=under.intersectObject(crossing)[0];
        if(!underside)continue;
        assert(underside.distance>4.5,JSON.stringify({road:road.id,x,z,clearance:underside.distance}));
        columns++;clearance=Math.min(clearance,underside.distance+.02);
      }
    }
    assert(columns>0,road.id+' bridge span missing');
    return {id:road.id,columns,clearance};
  });
  for(const [u,v,r] of shoreCrossingSupports){
    const [x,z]=expoPoint(u,v);
    for(const road of approachRoads.filter(road=>road.kind==='street')){
      assert(road.line.nearest(x,z).distance>road.width*.5+r,JSON.stringify({road:road.id,u,v,reason:'support in traffic lane'}));
    }
  }
  const eastWalk=approachPavements.find(run=>run.id==='east-sidewalk');
  const eastRoad=approachRoads.find(run=>run.id==='yangfan-inner');
  const northeastClearance=Math.min(...eastWalk.line.sections(2.5).filter(row=>row.s<180)
    .map(row=>eastRoad.line.nearest(row.x,row.z).distance-eastWalk.width/2-eastRoad.width/2));
  assert(northeastClearance>0,`East sidewalk crosses Yangfan Road: ${northeastClearance}`);
  const cameras=venueViews.filter(v=>['xiang-expo-metro','xiang-expo-east-approach','xiang-expo-shore-crossing'].includes(v.id));
  assert.equal(cameras.length,3);
  assert(venueViews.some(view=>view.id==='xiangan-international-expo'));
  const airport=[116,-7022], island=[4941,847], bridge=[5300,-7280], jimei=[-5890,-11200];
  const outside=[airport,island,bridge,jimei].map(([x,z])=>({x,z,ground:geo.roadTerrainAt(x,z),raw:geo.rawHeightAt(x,z)}));
  const bridgeSamples = [bridgePlan.xiangan,...bridgePlan.xianganRamps,bridgePlan.xianganAirportBranch]
    .flatMap(line=>measuredPath(line.map(([lon,lat])=>[(lon-118.125)*101220,(24.48-lat)*111100])).sections(22))
    .map(({x,z})=>({x,z,ground:geo.roadTerrainAt(x,z),raw:geo.rawHeightAt(x,z)}));
  if(process.env.XM_XIANG_BASELINE) {
    const baseline=JSON.parse(readFileSync(process.env.XM_XIANG_BASELINE,'utf8'));
    assert.deepEqual({outside,bridgeSamples},baseline);
  }
  const camera = new three.PerspectiveCamera(57,16/9,.2,44000);
  const launch = async (position,target,label,verify)=>{
    camera.position.set(...position);camera.lookAt(...target);
    for(let i=0;i<350;i++){
      scenery.updateView(1/45,camera,900);
      const stats=scenery.streaming.stats(), provider=stats.byProvider['xiangan-approach'];
      if(verify(provider) && !scenery.streaming.busy)return {label,provider,frame:stats.frame,started:stats.started,errors:stats.errors};
      await new Promise(resolve=>setImmediate(resolve));
    }
    throw Error(JSON.stringify({label,stats:scenery.streaming.stats()}));
  };
  const [x,z]=expoPoint(435,-36);
  const [cx,cz]=expoPoint(-125,-95);
  const lod=[];
  lod.push(await launch([cx,45,cz],[x,20,z],'near',p=>p.near===4));
  lod.push(await launch([x-70,1980,z-100],[x,5,z],'mid',p=>p.near===0 && p.mid===4));
  lod.push(await launch([x-3400,2100,z+4100],[x,5,z],'far',p=>p.active===0));
  lod.push(await launch([cx,45,cz],[x,20,z],'back',p=>p.near===4));
  for (const stage of lod) assert.equal(stage.errors,0);
  const streamed = scenery.group.children.filter(node=>/^翔安国博场外 · .+ · near$/.test(node.name));
  assert.equal(streamed.length,4);
  for(const group of streamed)group.traverse(node=>assert(node.geometry?.attributes.position.array.every(Number.isFinite)??true));
  const stats = world.scenery.streaming.stats();
  assert.equal(stats.byProvider['xiangan-approach'].near,4);
  assert.deepEqual(scenery.group.children.filter(node=>/^翔安国博场外 · .+ · 地面$/.test(node.name)),base);
  const assetCount = collection=>collection.map(node=>({name:node.name,...geometryUsage(node)}));
  console.log(JSON.stringify({roadCount:approachRoads.length,roadLength:approachRoads.reduce((sum,r)=>sum+r.line.length,0),
    pedestrianCount:approachPavements.length,samples,connectors,controlSeams,shore,portal,crossingChecks,cameras,outside,
    northeastClearance,bridgeRegression:{probes:bridgeSamples.length,frozen5466Compared:Boolean(process.env.XM_XIANG_BASELINE)},lod,
    floor:assetCount([...base,crossing]),details:assetCount(streamed),faults},null,2));
  assert.equal(faults.length,0,`First faults: ${JSON.stringify(faults.slice(0,12))}`);
} finally { await world.close(); }
