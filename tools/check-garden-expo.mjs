import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openWorld } from './streaming-headless-world.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const world=await openWorld(root,process.argv.includes('--integrated'));
const {geo,load,three,scenery}=world;
const [{expoBridgeProfile,expoBridges,expoGateAt,expoGates,expoGround,expoGroundRoutes,expoIslandAt,expoIslands,expoMoonPlatformHeight,expoPavedRuns,expoWorkAt},
  {buildGardenExpoGround},{MeshBatch},{registerLandmarkDetail,mergeLandmarkSilhouette,updateLandmarkDetail,releaseLandmarkDetail},
  {stations,venueViews,routePoint,approachDistance},{drawExpoChart},{expoArchSpans}]=await Promise.all([
  load('src/parks/yuanbo-ground/layout.js'),load('src/parks/yuanbo-ground/scenery.js'),load('src/scenery-mesh.js'),
  load('src/landmark-detail.js'),load('src/route.js'),load('src/parks/yuanbo-ground/chart.js'),
  load('src/parks/yuanbo-ground/bridge-forms.js'),
]);
const round=n=>+n.toFixed(3);
const fail=[];
const check=(condition,text)=>{if(!condition)fail.push(text);};
const datum=expoGround.datum;
const {BufferGeometry,Group,MeshStandardMaterial,PerspectiveCamera,Raycaster,Vector3}=three;
const name='厦门园林博览苑 · 岸线与跨岛游路';
const group=scenery?.group??new Group();
const plantings=[];
if(!scenery){
  const batch=new MeshBatch(),material=new MeshStandardMaterial({vertexColors:true});
  batch.landmarkRegister=(label,draw,scale)=>registerLandmarkDetail(group,material,name+' · '+label,draw,{scale});
  buildGardenExpoGround(batch,geo,null,null,null,plantings);
  mergeLandmarkSilhouette(group,name,0);
}
const getMeshes=()=>group.children.filter(mesh=>mesh.isMesh&&mesh.name.startsWith(name+' · '));
const far=getMeshes().find(mesh=>mesh.name.endsWith('远景'));
assert(far,'Missing normal distant Expo mesh');
const originalIndices=far.geometry.getIndex().count;
const toCheck=mesh=>mesh.geometry.getAttribute('position').array.every(Number.isFinite)&&
  (mesh.geometry.computeBoundingBox(),[...mesh.geometry.boundingBox.min,...mesh.geometry.boundingBox.max].every(Number.isFinite));
check(far.geometry instanceof BufferGeometry&&toCheck(far),'Non-finite Expo mesh');
const ray=new Raycaster(),up=new Vector3(0,1,0),down=new Vector3(0,-1,0);
const vector=(x,y,z)=>new Vector3(x,y,z);
const surface=(meshes,x,z)=>{ray.set(vector(x,145,z),down);return ray.intersectObjects(meshes,false);};
const under=(meshes,x,z)=>{ray.set(vector(x,datum+.035,z),up);return ray.intersectObjects(meshes,false);};
const ve=(p,side)=>[p.x+p.rx*side,p.z+p.rz*side];
const profiles=expoBridges.map(bridge=>({bridge,rows:expoBridgeProfile(geo,bridge)}));
const landings=profiles.flatMap(({rows})=>[rows[0],rows.at(-1)]);
const paths=new Map(expoGroundRoutes.map(route=>[route.id,{...route,runs:expoPavedRuns(geo,route,landings)}]));
const exteriorEyes=venueViews.filter(v=>v.id.startsWith('expo-'));
const tips=[];
for(const [id,g] of Object.entries(expoGates)){
  const y=geo.roadTerrainAt(...g.point);
  check(y>datum,id+' threshold is underwater');
  check(expoGateAt(...g.point)===g,id+' threshold is absent');
  tips.push({id,xz:g.point,y:round(y),walk:g.walk,coach:g.coach});
}
check(expoIslandAt(-6330,-11377)?.id==='hot-spring','West II assignment');
check(expoIslandAt(...expoGround.points.dIsland)?.name==='D 岛','West III assignment');
check(expoGates.west1.coach===false&&expoGates.west1.walk===true,'West I closure changed walker access');

const bridgeReport=[];
for(const {bridge,rows} of profiles){
  let top=0,bottom=0,minClearance=Infinity,worstTopError=0;
  let wetRows=0,maxSlope=0;
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    const row=Object.fromEntries(['x','z','y','rx','rz'].map(k=>[k,(a[k]+b[k])/2]));
    const floor=geo.roadTerrainAt(row.x,row.z);
    const wet=floor<datum;
    if(wet)wetRows++;
    maxSlope=Math.max(maxSlope,Math.abs(a.y-b.y)/(b.s-a.s));
    if(i%3!==1)continue;
    for(const side of [-.43,0,.43]){
      const xz=ve(row,bridge.width*side);
      const hits=surface([far],...xz);
      const error=Math.min(...hits.map(hit=>Math.abs(hit.point.y-row.y)));
      worstTopError=Math.max(error,worstTopError);
      check(error<.035,`${bridge.id} missing deck at ${round(a.s)} / ${side}: ${error}`);
      top++;
    }
    if(wet){
      const xz=ve(row,bridge.width*.21);
      const hits=under([far],...xz);
      const expect=row.y-bridge.depth;
      check(hits.some(hit=>Math.abs(hit.point.y-expect)<.04),bridge.id+' missing underside '+round(a.s));
      minClearance=Math.min(minClearance,expect-datum);
      bottom++;
    }
  }
  check(wetRows>0,bridge.id+' has no open water underneath');
  check([rows[0],rows.at(-1)].every(row=>geo.rawHeightAt(row.x,row.z)>datum),bridge.id+' abutment is not dry');
  bridgeReport.push({id:bridge.id,name:bridge.name,length:round(bridge.line.length),width:bridge.width,wetRows,top,bottom,
    form:bridge.form??bridge.kind,minimumSampledClearance:bottom?round(minClearance):null,
    worstTopError:round(worstTopError),maxSlope:round(maxSlope),
    ends:[rows[0],rows.at(-1)].map(p=>[p.x,p.z,round(p.y)])});
}

const polygons=expoIslands.filter(i=>i.access==='observe').map(i=>i.id);
const moonLand=paths.get('moon-platform-arrival').runs;
const moonEnd=moonLand.at(-1)?.at(-1);
const moonHeight=expoMoonPlatformHeight(geo);
check(moonLand.length===1&&moonEnd?.s>70&&Math.abs(moonEnd.y-moonHeight)<.035,'Moon platform ramp does not meet the platform');
if(scenery){
  const arch=group.children.filter(mesh=>mesh.isMesh&&mesh.name.startsWith('厦门园林博览苑 · 杏林阁与主展岛'));
  check(surface(arch,...expoGround.points.moonPlatform).some(hit=>Math.abs(hit.point.y-moonHeight)<.05),
    'Moon platform top missing from the integrated scenery');
}
const splitChannels=[[-5865.89,-11365.91],[-5942.77,-11675.58],[-6005.32,-11932.68]];
const wetProbes=[...splitChannels,[-5348,-10585],[-5090,-12587],[-4920,-11645],[-5327,-12084],
  [-6160,-12270],[-6527,-12329],[-6035,-10323],[-5508,-12604],[-5200,-11690],
  [-5859.06,-12213.94],[-5885,-12214],[-7087.89,-12242.75],[-7087.89,-12257]];
const controls=wetProbes.map(p=>({xz:p,y:round(geo.rawHeightAt(...p)),land:expoIslandAt(...p)?.id??null,
  hasPavement:surface([far],...p).some(hit=>hit.point.y>datum)}));
const patch=geo.group.children.filter(mesh=>mesh.geometry?.getAttribute('nativeShore'));
check(patch.length>0&&patch.every(toCheck),'Expo terrain tile or its vertices are missing');
for(const [i,p] of controls.entries()){
  check(p.y<datum,`wet control ${i} became land at ${p.xz} = ${p.y}`);
  if(![8,9].includes(i))check(!p.hasPavement,`wet control ${i} has pavement at ${p.xz}`);
  const y=surface(patch,...p.xz)[0]?.point.y;
  check(y===undefined||y<datum&&Math.abs(y-p.y)<.025,'Visible terrain blocks charted water at '+p.xz);
}
const dryBankProbes=[[-5824,-12214],[-5421.19,-12150.76],[-5440,-12155],[-7087.89,-12207]];
for(const p of [...Object.values(expoGates).map(g=>g.point),expoGround.points.ocean,expoGround.points.education,expoGround.points.dIsland,...dryBankProbes]){
  const y=surface(patch,...p)[0]?.point.y;
  check(y>datum&&Math.abs(y-geo.rawHeightAt(...p))<.025,'Visible dry terrain and ground sampler differ at '+p);
}
const shoreline=wetProbes.slice(-4).map(xz=>({xz,wet:!expoIslandAt(...xz),y:round(geo.rawHeightAt(...xz))}))
  .concat(dryBankProbes.map(xz=>({xz,wet:!expoIslandAt(...xz),y:round(geo.rawHeightAt(...xz))})));
check(expoWorkAt(-5310,-10480)&&!expoWorkAt(-5660,-10442),'Work area versus open avenue');
check(polygons.length>=6,'Observe-only wetland landforms missing');
check(!expoBridges.some(bridge=>bridge.points.some(p=>expoIslandAt(...p)?.access==='observe')),'A visitor bridge touches an ecological islet');

const bigGap=4.4;
function at(rows,s){
  if(s==='end')return rows.at(-1);
  if(s<rows[0].s-.05||s>rows.at(-1).s+.05)return;
  const i=rows.findIndex(row=>row.s>=s);
  if(i<1)return i===0?rows[0]:rows.at(-1);
  const a=rows[i-1],b=rows[i],t=(s-a.s)/(b.s-a.s);
  return Object.fromEntries(['x','z','y','s','rx','rz'].map(k=>[k,a[k]+(b[k]-a[k])*t]));
}
const bridgeById=id=>profiles.find(p=>p.bridge.id===id);
const yuanrong=bridgeById('west-two');
const arcs=expoArchSpans(yuanrong.bridge);
function crossAt(profile,s,y){
  const {x,z,rx,rz}=at(profile.rows,s),half=profile.bridge.width/2;
  const rayDirection=vector(rx,0,rz).normalize();
  ray.set(vector(x-(half+5)*rx,y,z-(half+5)*rz),rayDirection);
  return ray.intersectObject(far).some(hit=>hit.distance<(half+5)*2);
}
const openArches=arcs.filter(([a,b])=>!crossAt(yuanrong,(a+b)/2,datum+.65)).length;
const supports=arcs.filter(([a])=>crossAt(yuanrong,a,datum+.65)).length;
check(arcs.length===15&&openArches===15&&supports===15,'Yuanrong must have 15 visible openings and spring supports');
const danbo=bridgeById('west-three');
check(danbo.bridge.access==='controlled'&&bridgeById('chengming').bridge.access==='service-closed',
  'West III and the sports island crossing must keep their access restrictions');
const danboArches=expoArchSpans(danbo.bridge);
const danboStart=danboArches[0][0],danboEnd=danboArches.at(-1)[1];
const danboAxis=[[-7328.9,-12092.99],[-7259.65,-12163.94]];
const axisChecks=Array.from({length:9},(_,i)=>{
  const t=i/8,xz=danboAxis[0].map((x,j)=>x+(danboAxis[1][j]-x)*t);
  const p=at(danbo.rows,danboStart+(danboEnd-danboStart)*t);
  const offset=Math.hypot(p.x-xz[0],p.z-xz[1]);
  check(offset<.025,'Danbo bridge deviates from the indexed straight axis at '+t);
  return {fraction:t,xz:xz.map(round),offset:round(offset)};
});
const danboOpenings=danboArches.map(([a,b])=>{
  const s=(a+b)/2,p=at(danbo.rows,s);
  const bed=Math.max(...[-.42,0,.42].map(side=>geo.rawHeightAt(...ve(p,danbo.bridge.width*side))));
  const y=Math.max(datum,bed)+.45,clear=!crossAt(danbo,s,y);
  check(clear&&y<p.y-danbo.bridge.depth,'Danbo opening blocked at '+round(s-danboStart));
  check(crossAt(danbo,a,y),'Danbo spring support missing at '+round(a-danboStart));
  return {station:round(s-danboStart),xz:[round(p.x),round(p.z)],terrain:round(bed),rayHeight:round(y),clear};
});
check(danboOpenings.length===7,'Danbo must have seven visible arch openings');
const danboLandings=[];
for(const s of [.5,danboStart-.5,danboStart+.5,danboEnd-.5,danboEnd+.5,danbo.bridge.line.length-.5]){
  const p=at(danbo.rows,s),terrain=geo.rawHeightAt(p.x,p.z);
  if(s<danboStart||s>danboEnd)check(terrain>datum,'Danbo approach must meet dry terrain at '+round(s));
  for(const offset of [-1.25,0,1.25]){
    const xz=ve(p,offset),y=surface([far],...xz).find(hit=>Math.abs(hit.point.y-p.y)<.06)?.point.y;
    check(Number.isFinite(y),'Danbo bridge approach lacks continuous paving at '+xz.map(round));
    danboLandings.push({station:round(s),xz:xz.map(round),y:y===undefined?null:round(y),terrain:round(terrain)});
  }
}
for(const [id,bridgeEnd,west] of [['d-gate-service',danbo.rows[0],true],['d-controlled-spine',danbo.rows.at(-1),false]]){
  const rows=paths.get(id).runs.at(west?-1:0);
  const end=rows.at(west?-1:0);
  check(Math.hypot(end.x-bridgeEnd.x,end.z-bridgeEnd.z)<.02&&Math.abs(end.y-bridgeEnd.y)<.02,
    'Danbo approach does not match the connecting path '+id);
  const p=at(rows,end.s+(west?-.5:.5));
  for(const offset of [-1.25,0,1.25]){
    const xz=ve(p,offset),y=surface([far],...xz).find(hit=>Math.abs(hit.point.y-p.y)<.06)?.point.y;
    check(Number.isFinite(y),'Danbo approach joint has a gap on '+id);
    danboLandings.push({connection:id,xz:xz.map(round),y:y===undefined?null:round(y)});
  }
}
const drive=bridgeById('yunzhen'),pedestrian=bridgeById('yunzhen-walk');
const road=at(drive.rows,drive.bridge.line.length*.59);
const onFoot=at(pedestrian.rows,pedestrian.bridge.line.nearest(road.x,road.z).s);
const clearSplit=Math.hypot(onFoot.x-road.x,onFoot.z-road.z)-(drive.bridge.width+pedestrian.bridge.width)/2;
check(clearSplit>1.3&&onFoot.y-road.y>1.5,'Yunzhen carriageway and elevated foot deck must visibly separate');
const towers={};
for(const [id,low,high] of [['yunzhen',47,50],['yi-yuan',67.8,70]]){
  const {bridge}=bridgeById(id);
  const p=bridge.line.sample(bridge.line.length*.62), vertices=far.geometry.getAttribute('position');
  let maxY=0;
  for(let i=0;i<vertices.count;i++){
    if(Math.hypot(vertices.getX(i)-p.x,vertices.getZ(i)-p.z)>36)continue;
    maxY=Math.max(maxY,vertices.getY(i));
  }
  check(maxY>low&&maxY<high,id+' pylon must appear in the merged far mesh');
  towers[id]=round(maxY);
}
const ruizhi=bridgeById('education-west');
const haojie=[bridgeById('education-mintai'),bridgeById('education-mintai-west')];
check(ruizhi.bridge.name==='睿智桥'&&haojie.every(({bridge})=>bridge.name.startsWith('皓洁桥')),
  'Public bridge names must match the respective islands');
const crown=at(ruizhi.rows,ruizhi.bridge.line.length*.52);
const crownHits=surface([far],...ve(crown,ruizhi.bridge.width*.48));
const crownRise=crownHits[0]?.point.y-crown.y;
check(crownRise>29.5&&crownRise<30.7,'Ruizhi missing the steel arch rising 30 m above the roadway');
const accessibleLinkJoins=[];
for(const id of ['kongming-east','qingyuan','qingyuan-west']){
  const {bridge,rows}=bridgeById(id);
  const fwd=bridge.line.sample(0),back=bridge.line.sample(bridge.line.length);
  for(const [row,p,dir] of [[rows[0],fwd,-1],[rows.at(-1),back,1]]){
    const across=bridge.width*.22;
    const points=[];
    for(const delta of [-.50,.50])for(const offset of [-across,0,across]){
      const x=row.x+dir*delta*p.ux+offset*row.rx,z=row.z+dir*delta*p.uz+offset*row.rz;
      const y=surface([far],x,z).find(hit=>Math.abs(hit.point.y-row.y)<.49)?.point.y;
      check(Number.isFinite(y),id+' edge landing missing at '+[round(x),round(z)]);
      points.push({x:round(x),z:round(z),y:y===undefined?null:round(y)});
    }
    accessibleLinkJoins.push({id,end:[row.x,row.z,round(row.y)],points});
  }
}
const routeResults=[];
const allViews=new Set([...stations,...venueViews].map(view=>view.id));
const chartStrokes=[];
const noop=()=>{};
const chartContext={beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop,fill:noop,save:noop,restore:noop,
  stroke(){chartStrokes.push(this.strokeStyle);}};
drawExpoChart(chartContext,x=>(x+8000)*.1,z=>(z+14000)*.1,.1,800,550,true);
check(chartStrokes.includes('#ecd096')&&chartStrokes.includes('#94d6c6'),'Both park routes must appear on the zoomed city map');
for(const walk of expoGround.walks){
  let gap=0,gradeChange=0,length=0,samples=0,previous;
  for(const [id,s,t] of walk.legs){
    const bridge=profiles.find(r=>r.bridge.id===id);
    const path=paths.get(id);
    const rows=bridge?.rows??path?.runs.find(r=>at(r,s)&&at(r,t));
    check(rows&&at(rows,s)&&at(rows,t),walk.id+' has a truncated leg '+id);
    if(!rows)continue;
    check(!bridge?.bridge.access&&(!path?.access||path.access==='public'),walk.id+' uses a controlled link '+id);
    const begin=at(rows,s),end=at(rows,t);
    if(!begin||!end)continue;
    if(previous){
      const d=Math.hypot(begin.x-previous.x,begin.z-previous.z),dh=Math.abs(begin.y-previous.y);
      gap=Math.max(gap,d);gradeChange=Math.max(gradeChange,dh);
      check(d<bigGap&&dh<.7,walk.id+' join '+id+' distance '+d+' grade step '+dh);
      for(const t of [.2,.4,.6,.8]){
        const x=previous.x+(begin.x-previous.x)*t,z=previous.z+(begin.z-previous.z)*t;
        const y=previous.y+(begin.y-previous.y)*t;
        check(surface([far],x,z).some(hit=>Math.abs(hit.point.y-y)<.35),
          `${walk.id} uncovered join before ${id} at ${round(x)},${round(z)}`);
      }
    }
    previous=end;
    const run=Math.abs(end.s-begin.s);
    length+=run;
    for(let i=0,n=Math.ceil(run/5);i<=n;i++){
      const p=at(rows,begin.s+(end.s-begin.s)*(i/n));
      if(!p)continue;
      check(!expoWorkAt(p.x,p.z),walk.id+' intersects the closure');
      check(surface([far],p.x,p.z).some(hit=>Math.abs(hit.point.y-p.y)<.13),
        walk.id+' has no visible paving on '+id+' at '+round(p.s));
      samples++;
    }
  }
  check(walk.stops.every(id=>allViews.has(id)),walk.id+' missing a map stop');
  routeResults.push({id:walk.id,length:round(length),maxJoinDistance:round(gap),maxJoinHeight:round(gradeChange),samples});
}

const cruise=stations.find(s=>s.id==='expo-cruise');
let minFlightClearance=Infinity,flightSamples=0;
for(let d=cruise.distance;d<=cruise.distance+cruise.flybyMetres;d+=20){
  const p=routePoint(d);
  minFlightClearance=Math.min(minFlightClearance,p.y-Math.max(geo.heightAt(p.x,p.z),scenery?.obstacleHeight(p.x,p.z)??0));
  flightSamples++;
}
check(minFlightClearance>100&&cruise.distance+cruise.flybyMetres<approachDistance,'Cruise hits terrain or the airport approach');

const camera=new PerspectiveCamera(50,16/9,.55,140000);
camera.position.set(-5888,24,-12084);camera.lookAt(-5890,2,-12154);
camera.updateMatrixWorld(true);
for(let i=0;i<65;i++)updateLandmarkDetail(group,camera,900,{maxBuilds:3});
const details=getMeshes().filter(mesh=>mesh!==far);
check(details.length>0&&details.every(toCheck),'Near patches did not build or have non-finite vertices');
const nearIndices=far.geometry.drawRange.count;
check(nearIndices<originalIndices,'Detailed section did not replace far faces');
releaseLandmarkDetail(group);
check(getMeshes().length===1&&far.geometry.drawRange.count===originalIndices,'Geometry did not return to far representation');
const report={integrated:!!scenery,islands:expoIslands.length,ecological:polygons,bridgeMeshes:bridgeReport,gateLevels:tips,
  usableRoutes:routeResults,waterControls:controls,plantings:scenery?undefined:plantings.length,
  moonPlatform:{centre:expoGround.points.moonPlatform,southJoin:[moonEnd.x,moonEnd.z,round(moonEnd.y)],platformY:round(moonHeight)},
  terrainTiles:patch.length,chartStrokes:chartStrokes.length,shoreline,
  bridgeForms:{yuanrong:{arcs:arcs.length,openArches,supports,spanLength:round(arcs.at(-1)[1]-arcs[0][0])},
    danbo:{spanLength:round(danboEnd-danboStart),axisChecks,openings:danboOpenings,landings:danboLandings},
    yunzhen:{horizontalGap:round(clearSplit),heightDifference:round(onFoot.y-road.y)},towers,
    ruizhi:{width:ruizhi.bridge.steelSpan,rise:round(crownRise),xz:[round(crown.x),round(crown.z)]},
    haojie:haojie.map(({bridge})=>bridge.name),accessibleLinkJoins},
  views:exteriorEyes.map(v=>({id:v.id,eye:v.view,target:[v.x,v.focusHeight,v.z]})),
  cruise:{distance:round(cruise.flybyMetres),minTerrainClearance:round(minFlightClearance),samples:flightSamples},
  lod:{farIndices:originalIndices,indicesWithNearDetails:nearIndices,nearParts:details.length,reset:far.geometry.drawRange.count},fail};
console.log(JSON.stringify(report,null,2));
await world.close();
if(fail.length)process.exitCode=1;
