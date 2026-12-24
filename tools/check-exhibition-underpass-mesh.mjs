import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {openWorld} from './streaming-headless-world.mjs';

const root=resolve(process.argv[2]??'.');
const reference=process.argv[3] && process.argv[3]!=='--full'
  ? JSON.parse(readFileSync(resolve(process.argv[3]),'utf8')) : null;
if(reference)assert(Array.isArray(reference.portals));
const world=await openWorld(root,process.argv.includes('--full'));
try {
  const {geo,load,three,scenery}=world;
  const [{buildHuandao},{LampBatch,ObstacleIndex},{createHuandaoCarriageways},{exhibitionPortalCuts,tunnelLocal,tunnelPosition}]=
    await Promise.all(['coast/scenery','scenery-mesh','coast/carriageways','coast/exhibition-underpass'].map(name=>load('src/'+name+'.js')));
  const {Group,MeshStandardMaterial,DoubleSide,Raycaster,Vector3}=three;
  const locality=scenery?.group??new Group();
  if(!scenery)buildHuandao(locality,geo,new MeshStandardMaterial(),new LampBatch(),new ObstacleIndex());
  geo.group.updateMatrixWorld(true);
  locality.updateMatrixWorld(true);
  const roadMesh=locality.children.find(o=>o.name.includes('分幅机动车道'));
  const structure=locality.children.find(o=>o.name.includes('沿线天桥'));
  const pathMesh=locality.children.find(o=>o.name.includes('滨海步道与骑行线'));
  const terrain=geo.group.children.filter(mesh=>{
    mesh.geometry.computeBoundingBox();
    const box=mesh.geometry.boundingBox;
    return box.max.x>5590&&box.min.x<5980&&box.max.z>1100&&box.min.z<1510;
  });
  assert(terrain.length>0&&roadMesh&&structure&&pathMesh);
  for(const mesh of terrain) mesh.material.side=DoubleSide;
  const physical=[...terrain,roadMesh,structure,pathMesh];
  const nearbyStreets=[];
  if(scenery)scenery.group.traverse(o=>{
    if(!o.isMesh || physical.includes(o) || !/道路|路网|车道|街巷|环岛东路辅路/.test(o.name))return;
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    const box=o.geometry.boundingBox;
    if(box.max.x>5590&&box.min.x<5980&&box.max.z>1100&&box.min.z<1510)nearbyStreets.push(o);
  });
  const sceneGeometry=[...physical,...nearbyStreets];
  const up=new Vector3(0,1,0),down=up.clone().negate(),ray=new Raycaster();
  const vector=(x,y,z)=>new Vector3(x,y,z);
  function cast(from,direction,objects,max=120) {
    ray.set(from,direction); ray.far=max;
    return ray.intersectObjects(objects,false)[0];
  }
  function line(from,to) {
    const delta=to.clone().sub(from);
    const hit=cast(from,delta.clone().normalize(),sceneGeometry,delta.length()-.001);
    return hit?{object:hit.object.name,at:hit.point.toArray(),distance:hit.distance}:null;
  }
  const routes=Object.values(createHuandaoCarriageways(geo)),portals=[];
  for(const cut of exhibitionPortalCuts) {
    const {tube,station,inward}=cut;
    const end=station===0?'a':'b';
    const old=reference?.portals.find(p=>p.tube===String(tube.id)&&p.end===end);
    if(reference)assert(old && Array.isArray(old.rows));
    const {frames,sample}=routes.find(r=>r.tube.id===tube.id);
    const anchor=frames.find(f=>Math.hypot(f.x-tube[end][0],f.z-tube[end][1])<.001);
    const xyz=(depth,side=0)=>tunnelPosition(tube,station+inward*depth,side);
    const sampleFloor=depth=>sample(anchor.distance+inward*depth).y;
    const pavement=(depth,side)=>sample(anchor.distance+inward*depth,side);
    const atEye=(depth,side,height)=>{const [x,z]=xyz(depth,side);return vector(x,sampleFloor(depth)+height,z);};
    // Always probe the current centreline. Historical observations add a second,
    // independent set of rays and ground samples when a capture is supplied.
    const eye=atEye(-32,0,2.65),aim=atEye(16,0,2.1);
    const centre={from:eye.toArray(),to:aim.toArray(),blocker:line(eye,aim),inside:line(eye,atEye(28,0,2.1))};
    assert(!centre.blocker && !centre.inside,JSON.stringify({tube:tube.id,end,centre}));
    const original=old?{
      originalSightline:{from:old.eye,to:old.aim,blocker:line(new Vector3(...old.eye),new Vector3(...old.aim))},
      originalEyeToInside:line(new Vector3(...old.eye),atEye(28,0,2.1)),
    }:null;
    const lanes=[-2.175,2.175].map(lane=>{
      const from=atEye(-32,lane,2.65),inside=atEye(33,lane,2.35);
      return {lane,inbound:line(from,inside),outbound:line(inside,from)};
    });
    let worstPavement=0,minVertical=Infinity,gradeOutsideCut=0,minSideGround=Infinity;
    const rows=[];
    for(const depth of [-75,-66,-53,-43,-36,-26,-12,-8,-4,-1.5,-.05,0,.05,1,2,4,8,12,16,24,33,45]){
      for(const side of [-3.6,-2.175,0,2.175,3.6]){
        const p=pavement(depth,side);
        const standing=vector(p.x,p.y+2.70,p.z);
        const floor=cast(standing,down,[roadMesh],5);
        assert(floor,JSON.stringify({tube:tube.id,end,depth,side,missing:'asphalt'}));
        worstPavement=Math.max(worstPavement,Math.abs(p.y-floor.point.y));
        assert(Math.abs(floor.point.y-p.y)<.04,JSON.stringify({tube:tube.id,end,depth,side,p,floor:floor.point}));
        const occupying=cast(standing,down,[...terrain,structure],2.65);
        if(occupying)rows.push({depth,side,blockedBy:occupying.object.name,height:occupying.point.y-p.y});
        if(depth>0.1){
          const ceiling=cast(vector(p.x,p.y+.13,p.z),up,physical,18);
          assert(ceiling,JSON.stringify({tube:tube.id,end,depth,side,missing:'ceiling'}));
          minVertical=Math.min(minVertical,ceiling.point.y-p.y);
        }
        if(depth< -cut.approachLength)gradeOutsideCut=Math.max(gradeOutsideCut,Math.max(0,(cast(vector(p.x,30,p.z),down,terrain)?.point.y??p.y)-p.y));
      }
    }
    for(const depth of [-36,-20,-2,4,12,24,46,74]){
      for(const offset of [-24,-21,-17,17,21,24]) {
        const [x,z]=xyz(depth,offset);
        if(exhibitionPortalCuts.some(c=>{
          const {s,w}=tunnelLocal(c.tube,x,z);
          return s>c.minS && s<c.maxS && Math.abs(w)<c.halfWidth;
        }))continue;
        const ground=cast(vector(x,40,z),down,[...terrain,structure]);
        assert(ground&&ground.point.y>sampleFloor(depth)+.5,JSON.stringify({tube:tube.id,end,depth,offset,missing:'side bank'}));
        minSideGround=Math.min(minSideGround,ground.point.y-sampleFloor(depth));
      }
    }
    const repeatedPoints=old?.rows.map(({station,offset,x,z,roadY,terrainMeshY,terrainMinusRoad})=>{
      const ground=cast(vector(x,40,z),down,terrain);
      if(station<0)assert(!ground,JSON.stringify({tube:tube.id,end,station,offset,uncutTerrain:ground?.point.y}));
      const obstruction=cast(vector(x,roadY+2.7,z),down,[...terrain,structure],2.65);
      const pavement=cast(vector(x,roadY+2.7,z),down,[roadMesh],4);
      assert(pavement && !obstruction,JSON.stringify({tube:tube.id,end,station,offset,x,z,
        obstruction:obstruction?.point.y,missingPavement:!pavement}));
      return {station,offset,x,z,oldTerrain:terrainMeshY,oldTerrainMinusRoad:terrainMinusRoad,
        terrain:ground?.point.y??null,pavement:pavement.point.y,obstruction:null};
    });
    const middle=xyz(62,0);
    const cover=cast(vector(middle[0],40,middle[1]),down,[...terrain,structure]);
    assert(cover&&cover.point.y-sampleFloor(62)>5.4);
    portals.push({tube:tube.id,end,centre,...original,
      lanes,verticalSamples:110,repeatedPoints,worstPavement,minVertical,gradeOutsideCut,minSideGround,coverHeight:cover.point.y,rows});
  }
  const externalGeometry=[];
  const frontages=[[5822.8,1186.8],[5744.8,1300.4],[5695.3,1372.5],[5868.3,1214.3],[5755.2,1379.3],[5644.5,1544.3]];
  const [{survey},{sections}]=await Promise.all(['coast/layout','coast/geometry'].map(name=>load('src/'+name+'.js')));
  for(const f of sections(survey.bikes.find(row=>row.id===128840159).points,8)){
    if(f.x<5630||f.x>5950||f.z<1190||f.z>1500)continue;
    const hit=cast(vector(f.x,40,f.z),down,[pathMesh]);
    assert(hit&&hit.point.y>geo.roadTerrainAt(f.x,f.z));
    externalGeometry.push({mode:'cycle',x:f.x,z:f.z,y:hit.point.y});
  }
  for(const [x,z] of frontages){
    const terrainHit=cast(vector(x,40,z),down,terrain);
    assert(terrainHit&&Math.abs(terrainHit.point.y-geo.roadTerrainAt(x,z))<.02);
    const streetHit=scenery?cast(vector(x,40,z),down,nearbyStreets):null;
    if(scenery)assert(streetHit&&streetHit.point.y-terrainHit.point.y>.20&&streetHit.point.y-terrainHit.point.y<.75);
    externalGeometry.push({mode:'frontage',x,z,ground:terrainHit.point.y,street:streetHit?.point.y??null});
  }
  assert(portals.length>0);
  const result={referenceCapture:!!reference,productionScenery:!!scenery,terrainMeshes:terrain.length,nearbyStreetMeshes:nearbyStreets.map(o=>o.name),externalGeometry,triangleCounts:{
    terrain:terrain.reduce((s,m)=>s+m.geometry.index.count/3,0),
    pavement:roadMesh.geometry.index.count/3,structure:structure.geometry.index.count/3,
  },portals};
  console.log(JSON.stringify(result,null,2));
  for(const p of portals)assert((!reference || (!p.originalSightline.blocker&&!p.originalEyeToInside))&&p.lanes.every(lane=>!lane.inbound&&!lane.outbound)
    && p.rows.length===0&&p.minVertical>=5.1&&p.gradeOutsideCut<.03,JSON.stringify(p));
} finally { world.scenery?.dispose(); await world.close(); }
