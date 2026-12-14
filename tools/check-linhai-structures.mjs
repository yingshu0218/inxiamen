// Runs the production terrain, street tiles and landmark detail controllers on the CPU.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openWorld} from './streaming-headless-world.mjs';

const output = process.argv[2];
const world = await openWorld(process.cwd());
const {geo,scene,scenery,three,load} = world;
const {PerspectiveCamera,Raycaster,Vector3} = three;
const round = value => +value.toFixed(5);
const trailNames = /林海线|云海线|观湖台/;
const roadNames = /^滨海街巷 (?!.*(?:标线|防撞墙))/;

function meshes(match) {
  const found=[];
  scene.traverseVisible(mesh=>{
    if (!mesh.isMesh || !match.test(mesh.name)) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    found.push({mesh,bounds});
  });
  return found;
}

function vertical(pool,x,z,y,direction,reach) {
  const hits=[], ray=new Raycaster(new Vector3(x,y,z),new Vector3(0,direction,0),0,reach);
  for (const {mesh,bounds} of pool) {
    if (x<bounds.min.x || x>bounds.max.x || z<bounds.min.z || z>bounds.max.z) continue;
    for (const hit of ray.intersectObject(mesh,false)) hits.push({name:mesh.name,y:round(hit.point.y)});
  }
  return [...new Map(hits.map(hit=>[hit.name+hit.y,hit])).values()].sort((a,b)=>a.y-b.y);
}

async function select(view) {
  const camera = new PerspectiveCamera(view.fov,16/9,.55,82000);
  camera.position.set(view.view.x,view.view.y,view.view.z);
  camera.lookAt(view.x,view.focusHeight,view.z);
  scenery.releaseView();
  for (let frame=0;frame<520;frame++) {
    scenery.updateView(1/60,camera,720);
    await new Promise(resolve=>setTimeout(resolve,3));
    if (frame>=60 && !scenery.streaming.busy) break;
  }
  assert(!scenery.streaming.busy,view.id);
  scene.updateMatrixWorld(true);
}

function component(paths,start,targets) {
  const nodes=new Map(),distances=new Map(),queue=[];
  for (const {points} of paths) for(let i=1;i<points.length;i++) {
    const a=points[i-1].join(','),b=points[i].join(',');
    const distance=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    for (const [from,to] of [[a,b],[b,a]]) {
      if (!nodes.has(from)) nodes.set(from,[]);
      nodes.get(from).push([to,distance]);
    }
  }
  queue.push(start.join(','));
  distances.set(queue[0],0);
  for (let i=0;i<queue.length;i++) for (const [to,length] of nodes.get(queue[i])) {
    const cost=distances.get(queue[i])+length;
    if (cost >= (distances.get(to)??Infinity)-1e-8) continue;
    distances.set(to,cost);
    queue.push(to);
  }
  return {vertices:nodes.size,connected:distances.size,targets:Object.fromEntries(Object.entries(targets).map(([name,point])=>{
    const d=distances.get(point.join(','));
    return [name,{point,metres:d===undefined?null:round(d)}];
  }))};
}

try {
  const [{trailProfile},{yunhaiProfile},{yunhaiBridges},{linhaiStructurePaths},{venueViews},{createIslandRoadNetwork}]=await Promise.all([
    load('src/parks/linhai/scenery.js'),load('src/parks/yunhai/layout.js'),load('src/parks/yunhai/bridges.js'),
    load('src/parks/linhai/structures.js'),load('src/route.js'),load('src/island-road-network.js'),
  ]);
  const paths=trailProfile(geo), yunhai=yunhaiProfile(geo,paths), profile=linhaiStructurePaths(paths,geo);
  const view=id=>venueViews.find(v=>v.id===id);
  const guanhu=yunhaiBridges.guanhu;
  const shared=paths.find(w=>w.source===guanhu.way);
  const laneModel=createIslandRoadNetwork(geo);
  const result={};
  await select(view('yunhai-guanhu-under'));
  const trails=meshes(trailNames), roads=meshes(roadNames);
  const prior=[3148.77641,-2451.31138];
  const priorRoad=vertical(roads,...prior,26,-1,3).at(-1);
  const priorBridge=vertical(trails,...prior,priorRoad.y+.03,1,18)[0];
  assert(priorBridge && priorBridge.y-priorRoad.y>5.2);
  result.reportedClearance={point:prior,road:priorRoad,bridge:priorBridge,net:round(priorBridge.y-priorRoad.y),obstacle:scenery.obstacleHeight(...prior)};
  const previousPier=[3150.21084,-2441.93364];
  let verticalProbes=0, horizontalProbes=0;
  for(let dx=-.65;dx<=.66;dx+=.13) for(let dz=-.65;dz<=.66;dz+=.13){
    const hit=vertical(trails,previousPier[0]+dx,previousPier[1]+dz,28,-1,4.2);
    assert.equal(hit.length,0,'Old pier occupies the roadway');
    verticalProbes++;
  }
  for(const height of [24.5,25,26,27,28])for(const offset of [-.35,-.2,0,.2,.35]){
    const ray=new Raycaster(new Vector3(previousPier[0]-2,height,previousPier[1]+offset),new Vector3(1,0,0),0,4);
    for(const {mesh,bounds} of trails){
      if (height<bounds.min.y || height>bounds.max.y || previousPier[1]+offset<bounds.min.z || previousPier[1]+offset>bounds.max.z) continue;
      assert.equal(ray.intersectObject(mesh,false).length,0,'Old pier crosses the driving direction');
    }
    horizontalProbes++;
  }
  result.reportedPier={point:previousPier,verticalProbes,horizontalProbes,obstacle:scenery.obstacleHeight(...previousPier)};

  const lanes=[];
  for(const way of guanhu.roads)for(const edge of laneModel.edges.values()){
    if(edge.way.id!==way)continue;
    for(let i=0;i<edge.lanes;i++){
      const test={way,direction:edge.sign,lane:i,roadSamples:0,underBridge:0,worst:null};
      for(let s=0;s<edge.length;s+=.35){
        const p=laneModel.onLane(edge,s,i);
        if (p.x<3095 || p.x>3200 || p.z<-2510 || p.z>-2390) continue;
        if(shared.path.nearest(p.x,p.z).distance>8)continue;
        for(const lateral of [-1.34,0,1.34]){
          const x=p.x-p.uz*lateral,z=p.z+p.ux*lateral;
          const road=vertical(roads,x,z,p.y+.23,-1,.55).at(-1);
          assert(road,`Missing pavement for ${way}, lane ${i} at ${x}, ${z}`);
          test.roadSamples++;
          const top=vertical(trails,x,z,p.y+.03,1,16)[0];
          if (!top) continue;
          const clearance=top.y-Math.max(p.y,road.y);
          test.underBridge++;
          if(!test.worst || clearance<test.worst.clearance)test.worst={point:[round(x),round(z)],
            clearance:round(clearance),roadY:road.y,laneY:round(p.y),structure:top,obstacle:scenery.obstacleHeight(x,z)};
        }
      }
      if(!test.roadSamples)continue;
      assert(test.underBridge>0 && test.worst.clearance>=5.2, JSON.stringify(test));
      lanes.push(test);
    }
  }
  assert(new Set(lanes.map(lane=>lane.way)).size===2);
  result.lanes=lanes;
  const lowest=Math.min(...lanes.map(lane=>lane.worst.clearance));
  // The sedan and bus templates top out at 1.45 m and 3.55 m, plus their scene offset.
  result.vehicleAllowance={minimum:lowest,sedanHeight:1.466,sedanRemaining:round(lowest-1.466),
    busHeight:3.565,busRemaining:round(lowest-3.565)};

  const branch=paths.find(w=>w.source==='1231732562');
  assert(!yunhai.some(w=>w.id===branch.source),'Shared bridge was assigned to two renderers');
  const branchAt=[3166.41004,-2484.26402];
  const surfaces=vertical(trails,...branchAt,46,-1,23);
  const deck=surfaces.find(hit=>Math.abs(hit.y-31.33395)<.03);
  assert(deck && surfaces.every(hit=>hit.name===deck.name && Math.abs(hit.y-28.43268)>.1),JSON.stringify(surfaces));
  const exits=['1231732561','1231732558'].map(id=>{
    const east=yunhai.find(w=>w.id===id).rows[0];
    const joint=branch.rows.find(p=>Math.hypot(p.x-east.x,p.z-east.z)<.001);
    assert(joint && Math.abs(east.y-joint.y)<.001,`Shared shore exit ${id} is not aligned`);
    return {id,point:[east.x,east.y,east.z]};
  });
  result.sharedEast={point:branchAt,deck,surfaces,exits};

  await select(view('linhai-tianquan'));
  const ring=paths.find(w=>w.source==='1231732604');
  const ringClose=ring.rows.findLastIndex(r=>r.x===ring.rows[0].x&&r.z===ring.rows[0].z);
  const newRing=meshes(/林海线/), streets=meshes(/^滨海街巷/);
  const ringProbes=[];
  for(let s=.65;s<ring.rows[ringClose].s;s+=.7){
    const p=ring.path.sample(s),y=ring.rows[0].y;
    for(const side of [-.64,0,.64]){
      const x=p.x-p.uz*side,z=p.z+p.ux*side;
      const platform=vertical(newRing,x,z,y+.35,-1,.5);
      const overlapping=vertical(streets,x,z,y+.44,-1,.72);
      assert(platform.length,`Missing Pangui platform at ${s} / ${side}`);
      assert.equal(overlapping.length,0,`Legacy road above Pangui at ${s} / ${side}`);
      ringProbes.push({s:round(s),side,point:[round(x),round(z)],y:platform[0].y,obstacle:scenery.obstacleHeight(x,z)});
    }
  }
  assert(ringProbes.length>100);
  const adjacentRoad=[[793,5975],[759,5996],[719,6018],[663,6038],[617,6047]].map(point=>{
    const ground=geo.heightAt(...point);
    const hit=vertical(streets,...point,ground+2,-1,2.4).at(-1);
    assert(hit,`Retained adjacent road is absent at ${point}`);
    return {point,pavement:hit,obstacle:scenery.obstacleHeight(...point)};
  });
  result.pangui={surfaces:ringProbes,adjacentRoad};

  scenery.releaseView();
  const far=meshes(/林海线.*远景/)[0].mesh.geometry;
  const farCount=()=>Math.min(far.drawRange.count,far.index.count)/3;
  const farFaces=farCount();
  await select(view('linhai-dongshan-under'));
  const near=meshes(/林海线/).filter(o=>!o.mesh.name.endsWith('远景'));
  const nearFarFaces=farCount();
  let disposed=0;
  for(const {mesh} of near)mesh.geometry.addEventListener('dispose',()=>disposed++);
  scenery.releaseView();
  assert(near.length && nearFarFaces<farFaces && disposed===near.length && farCount()===farFaces);
  result.detail={nearMeshes:near.length,nearFarFaces,farFaces,releasedMeshes:disposed,restoredFarFaces:farCount()};

  const north=paths[0].points[0],south=[129.9,5880.2];
  result.linhai=component(paths,north,{Tianquan:south});
  result.yunhai=component([...paths,...yunhai],yunhai[0].points.at(-1),{
    Jinshan:[3058.3,-3297.5],HubianEast:[4030.1,-2019.8],TapuStop:[5894,-1727.3],GuanyinBeach:[7030,-1568],
  });
  if(output){
    writeFileSync(join(output,'geometry-check.json'),JSON.stringify(result,null,2)+'\n');
    const lines=['source,type,station_m,x_m,z_m,top_y_m,under_y_m,ground_y_m,water_y_m,width_m'];
    for(const {id,type,spec,rows,width} of profile)for(const p of rows){
      const underside=['bridge','boardwalk','platform'].includes(type)?round(p.y-(spec.depth??.64)):'';
      lines.push([id,type,round(p.s),round(p.x),round(p.z),round(p.y),underside,
        round(geo.roadTerrainAt(p.x,p.z)),geo.waterAt(p.x,p.z)?.h??'',round(width*Math.hypot(p.rx,p.rz))].join(','));
    }
    writeFileSync(join(output,'linhai-profile.csv'),lines.join('\n')+'\n');
  }
  result.pangui={renderedSamples:ringProbes.length,adjacentRoad};
  console.log(JSON.stringify(result,null,2));
} finally { await world.close(); }
