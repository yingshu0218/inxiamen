import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openWorld } from './streaming-headless-world.mjs';

const root=resolve(process.argv[2]??'.');
const world=await openWorld(root);
try {
  const {geo,load,scene,scenery,three}=world;
  const [layout,{buildNanhuDistrict},{nanhuDistrictViews},{MeshBatch,LampBatch,ObstacleIndex,inRing},
    {measuredPath},{nanhuCrossing},{islandWays,roadLaneOffset},{pavementHeightAt},{venueViews},{shapeKey}]=await Promise.all([
      'parks/nanhu/layout','parks/nanhu/scenery','parks/nanhu/views','scenery-mesh','measured-path',
      'downtown-landmark-layout','island-road-surface','road-pavement','route','survey-footprints',
    ].map(n=>load('src/'+n+'.js')));
  const {parkWalks,housingPaths,streetBridgeHeads,housingGate,nanhuHousing,retireNanhuHousing}=layout;
  const report={scenery:[],cuts:[],trails:{},housing:[]};
  const sample=(p,step=5)=>p.sections(step).slice(1,-1);
  const material=new three.MeshStandardMaterial();
  const down=new three.Vector3(0,-1,0), up=down.clone().negate();
  const ray=new three.Raycaster();
  const cast=(meshes,x,z,y,direction,far=50)=>{
    ray.set(new three.Vector3(x,y,z),direction);
    ray.far=far;
    return ray.intersectObjects(meshes,false).filter(h=>direction===down?h.face.normal.y>.45:h.face.normal.y<-.45);
  };
  const name=/南湖公园及槟榔西里|南湖公园 · 桃花岛/;
  const paths=[...parkWalks,...housingPaths];
  for(const w of paths){
    const wet=sample(w.path,1.5).filter(s=>geo.waterAt(s.x,s.z)!=null);
    assert(w.tone==='boardwalk'?wet.length>0:!wet.length,w.label+' '+JSON.stringify(wet.slice(0,2)));
    report.trails[w.label]={length:w.path.length,wetCentreSamples:wet.length};
  }
  const bridgeRoute=measuredPath(streetBridgeHeads);
  const lanes=[128827190,435316239].map(id=>islandWays.find(w=>w.id===id));
  const laneLines=lanes.map(w=>measuredPath(w.points));
  const threeLevels=[];
  const islandRoof = new Map();
  for(const tier of [0,1,2]){
    const batch=new MeshBatch(),obstacles=new ObstacleIndex(),parent=new three.Group(),lamps=new LampBatch();
    batch.landmarkRegister=(label,render)=>{
      const b=new MeshBatch();b.landmarkTier=tier;
      const result=render(b);
      assert(b.positions.every(Number.isFinite),label);
      b.finish(parent,material,label);
      return result;
    };
    buildNanhuDistrict(batch,geo,lamps,obstacles);
    const meshes=parent.children;
    let pavingProbes=0,maxCoverError=0;
    for(const w of paths){
      const surfaces=meshes.filter(mesh=>mesh.name===w.label);
      assert(surfaces.length,w.label);
      for(const row of sample(w.path,3.8)){
        const y=geo.heightAt(row.x,row.z), hit=cast(surfaces,row.x,row.z,y+6,down)[0];
        assert(hit && hit.point.y>=y-.08,JSON.stringify({name:w.label,tier,s:row.s,x:row.x,z:row.z,y,deck:hit?.point.y}));
        pavingProbes++;
        maxCoverError=Math.max(maxCoverError,y-hit.point.y);
      }
    }
    const roofs=[];
    for(const b of nanhuHousing){
      assert(retireNanhuHousing(b),b.label);
      const points=b.rings[0];
      const centre=points.reduce((a,[x,z])=>[a[0]+x/points.length,a[1]+z/points.length],[0,0]);
      const p=[centre,...points.map(([x,z])=>[x*.75+centre[0]*.25,z*.75+centre[1]*.25])]
        .find(([x,z])=>inRing(x,z,points));
      assert(p,b.label);
      const hit=cast(meshes.filter(m=>m.name===b.label),...p,65,down,70)[0];
      const roof=obstacles.heightAt(...p);
      assert(hit&&Math.abs(hit.point.y-roof)<.02,b.label);
      roofs.push(roof);
      if(tier===2)islandRoof.set(b.label,{point:p,roof});
    }
    assert(!obstacles.heightAt(-2250,-247),'Gate has an authored obstacle');
    const between=meshes.filter(m=>m.name.startsWith('湖滨东路 · 南湖公园人行天桥/'));
    const mid=bridgeRoute.sample(bridgeRoute.length/2);
    const deck=cast(between,mid.x,mid.z,30,down)[0]?.point.y;
    const bottom=cast(between,mid.x,mid.z,4,up)[0]?.point.y;
    assert(deck>10 && deck-bottom>.57);
    const gateGround=cast(meshes.filter(m=>m.name==='东门开敞铺装'),-2250,-247,20,down)[0]?.point.y;
    assert(gateGround>=geo.heightAt(-2250,-247)-.08 && gateGround<8.5);
    threeLevels.push({tier,triangles:meshes.reduce((n,m)=>n+m.geometry.index.count/3,0),pavingProbes,maxCoverError,gateGround,deck,bottom,roofs});
    for(const mesh of meshes)mesh.geometry.dispose();
  }
  report.scenery=threeLevels;
  for(const b of nanhuHousing){
    for(const w of housingPaths)for(const {x,z,rx,rz} of sample(w.path,1.2))
      assert(![-.8,0,.8].some(s=>inRing(x+s*rx,z+s*rz,b.rings[0])),b.label+' crosses '+w.label);
  }
  const cockpit=new three.PerspectiveCamera(54,16/9,.55,82000);
  async function move(view){
    cockpit.fov=view.fov;cockpit.updateProjectionMatrix();
    cockpit.position.set(view.view.x,view.view.y,view.view.z);
    cockpit.lookAt(view.x,view.focusHeight,view.z);
    let frames=0;
    do{
      scenery.updateView(1/60,cockpit,720);
      await new Promise(resolve=>setTimeout(resolve,2));
      frames++;
    }while((frames<38||scenery.streaming.busy)&&frames<600);
    assert(!scenery.streaming.busy,view.id);
    scene.updateMatrixWorld(true);
    const {errors,resident}=scenery.streaming.stats();
    assert.equal(errors,0);
    return {id:view.id,frames,resident,eye:cockpit.position.toArray()};
  }
  function localMeshes(pattern,x,z){
    const result=[];
    scene.traverseVisible(mesh=>{
      if(!mesh.isMesh||!pattern.test(mesh.name))return;
      if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
      const b=new three.Box3().copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      if(b.min.x<=x&&x<=b.max.x&&b.min.z<=z&&z<=b.max.z)result.push(mesh);
    });
    return result;
  }
  const open=(x,z)=>cast(localMeshes(name,x,z),x,z,25,down);
  const streetName=/^滨海街巷 -?\d+,-?\d+$|湖滨北路 · 湖东桥/;
  const ordinaryName=/厦门街区天际线|厦门普通街区/;
  const evidence=nanhuDistrictViews.find(v=>v.id==='nanhu-east-bridge');
  report.cuts.push(await move(evidence));
  const laneSamples=[];
  for(const p of sample(bridgeRoute,.6)){
    if(!laneLines.some((lane,i)=>lane.nearest(p.x,p.z).distance<lanes[i].width*.46)) continue;
    const roads=localMeshes(streetName,p.x,p.z);
    const asphalt=cast(roads,p.x,p.z,9,down,10).find(h=>h.point.y>geo.heightAt(p.x,p.z)-.25)?.point.y;
    const reference=pavementHeightAt(geo,p.x,p.z,geo.roadTerrainAt(p.x,p.z)+.38);
    if(!Number.isFinite(asphalt))continue;
    const bridge=cast(localMeshes(name,p.x,p.z),p.x,p.z,asphalt+.1,up,12)[0]?.point.y;
    if(Number.isFinite(bridge))laneSamples.push({x:p.x,z:p.z,asphalt,bridge,reference,gap:bridge-asphalt});
  }
  assert(laneSamples.length>=12,laneSamples.length+' real road samples');
  assert(laneSamples.every(s=>s.gap>5),JSON.stringify(laneSamples.filter(s=>s.gap<=5)));
  report.road={samples:laneSamples.length,minimum:laneSamples.reduce((a,b)=>a.gap<b.gap?a:b),centreSpan:bridgeRoute.length};
  const roadProbes=[];
  for(const [w,line] of lanes.map((w,i)=>[w,laneLines[i]])){
    const ends=[-445,-185].map(z=>line.nearest(z*.545-2052,z).s).sort((a,b)=>a-b);
    for(let s=ends[0];s<=ends[1];s+=1.75){
      const {x,z,ux,uz}=line.sample(s);
      for(let lane=0;lane<w.lanes[0]+w.lanes[1];lane++){
        const offset=roadLaneOffset(w,lane),px=x-uz*offset,pz=z+ux*offset;
        const m=localMeshes(streetName,px,pz),base=geo.roadTerrainAt(px,pz);
        const road=cast(m,px,pz,base+1.6,down,2.4)[0]?.point.y;
        assert(Number.isFinite(road)&&Math.abs(road-base)<1.1,JSON.stringify({id:w.id,lane,px,pz,base,road}));
        const oldRoofs=cast(localMeshes(ordinaryName,px,pz),px,pz,45,down,50)
          .filter(h=>h.point.y>road+.9);
        assert(!oldRoofs.length,JSON.stringify({id:w.id,lane,px,pz,roof:oldRoofs[0]?.point.y}));
        roadProbes.push({id:w.id,lane,x:px,z:pz});
      }
    }
  }
  const originalRoadGrid=[];
  for(const x of [-2204,-2200,-2197,-2194,-2190,-2186]){
    for(let z=-270;z<=-200;z+=5)originalRoadGrid.push([x,z]);
  }
  originalRoadGrid.push([-2171.875,-217.875],[-2159.125,-205]);
  for(const [x,z] of originalRoadGrid){
    const roofs=cast(localMeshes(ordinaryName,x,z),x,z,47,down,50).filter(h=>h.point.y>geo.heightAt(x,z)+3);
    assert(!roofs.length,JSON.stringify({x,z,roof:roofs[0]?.point.y}));
  }
  report.road.approachSamples=Object.fromEntries(lanes.map(w=>[w.id,roadProbes.filter(p=>p.id===w.id).length]));
  report.road.originalGridSamples=originalRoadGrid.length;
  const gate={x:-2250,z:-247};
  const gateTransect=measuredPath([[gate.x,gate.z],[-2232,-263]]);
  function verifyEastGate(){
    const ground=geo.heightAt(gate.x,gate.z);
    const obstacle=scenery.obstacleHeight(gate.x,gate.z);
    const transect=gateTransect.sections(1.25);
    for(const {x,z} of transect){
      const localY=geo.heightAt(x,z);
      const roofs=cast(localMeshes(/厦门街区天际线|街区|住宅|滨海建筑/,x,z),x,z,80,down,80)
        .filter(h=>h.point.y>localY+3);
      const contact=scenery.obstacleHeight(x,z);
      assert(!roofs.length && contact<localY+2,JSON.stringify({x,z,roofs:roofs.map(h=>h.object.name),contact,localY}));
    }
    const plaza=cast(localMeshes(/东门开敞铺装|南湖公园及槟榔西里 · 远景/,gate.x,gate.z),gate.x,gate.z,24,down)[0];
    const openSurface=open(gate.x,gate.z)[0];
    assert(plaza&&openSurface&&plaza.point.y<ground+.35&&openSurface.point.y<ground+.35,JSON.stringify({plaza:plaza?.point.y,open:openSurface?.point.y,ground}));
    return {...gate,ground,plaza:plaza.point.y,obstacle,transectSamples:transect.length};
  }
  report.eastGate=verifyEastGate();
  report.cuts.push(await move(nanhuDistrictViews.find(v=>v.id==='nanhu-binlang-court')));
  assert(scenery.obstacleHeight(...housingGate)<geo.heightAt(...housingGate)+1);
  report.housingApproach=[];
  for(const w of housingPaths){
    let swept=0;
    for(const row of sample(w.path,.72)){
      for(const lateral of [-w.width/2+.18,0,w.width/2-.18]){
        const x=row.x+row.rx*lateral,z=row.z+row.rz*lateral;
        const ground=geo.heightAt(x,z);
        const hit=cast(localMeshes(name,x,z),x,z,ground+1.15,down,2.05)[0];
        const obstacle=scenery.obstacleHeight(x,z);
        assert(hit && obstacle<hit.point.y+.6,JSON.stringify({label:w.label,x,z,ground,paving:hit?.point.y,obstacle}));
        swept++;
      }
    }
    report.housingApproach.push({label:w.label,length:w.path.length,width:w.width,swept});
  }
  report.preservedLowBuilding=[[-2225.32,-437.77],[-2225.079,-437.778]].map(([x,z])=>{
    const roof=cast(localMeshes(ordinaryName,x,z),x,z,32,down)[0]?.point.y;
    const obstacle=scenery.obstacleHeight(x,z);
    assert(roof>10 && roof<12 && Math.abs(roof-obstacle)<.02,JSON.stringify({roof,obstacle}));
    return {x,z,roof,obstacle};
  });
  for(const [label,{point,roof}] of islandRoof){
    const obstacle=scenery.obstacleHeight(...point);
    const visibleRoof=cast(localMeshes(name,...point),...point,105,down,110)[0];
    assert(Math.abs(obstacle-roof)<.024&&visibleRoof&&Math.abs(visibleRoof.point.y-roof)<.06,label);
    report.housing.push({label,point,roof,obstacle});
  }
  report.cuts.push(await move(nanhuDistrictViews.find(v=>v.id==='nanhu-west-lawn')));
  const a=nanhuCrossing[0], b=nanhuCrossing[1];
  const centre=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const deck=open(...centre)[0], water=geo.waterAt(...centre);
  assert(deck && deck.point.y>0.7 && water?.h===0 && water?.name==='后埭溪',JSON.stringify({centre,deck:deck?.point.y,water}));
  report.creek={length:Math.hypot(a[0]-b[0],a[1]-b[1]),deck:deck.point.y};
  report.cuts.push(await move(evidence));
  report.eastGateAfterReturn=verifyEastGate();
  assert(nanhuDistrictViews.every(v=>venueViews.some(s=>s.id===v.id)));
  report.retiredShapes=JSON.parse(readFileSync('src/parks/nanhu/housing.json')).retire.map(b=>shapeKey(b.rings));
  console.log(JSON.stringify(report,null,2));
} finally { world.scenery.dispose();await world.close(); }
