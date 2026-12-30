// CPU check. Use production mesh construction and the island's local terrain.
// The before pass replays precisely the old skyline inputs and mapped-house policy.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'vite';
import {Color,Group,MeshBasicMaterial} from 'three';

const before=process.argv.includes('--before');
const beforeOrdinary=process.argv.includes('--before-ordinary-surveys');
const review='tools/data/island-footprints/';
const json=path=>JSON.parse(fs.readFileSync(path));
const bytes=path=>{const b=fs.readFileSync(path);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
const vite=await createServer({configFile:false,logLevel:'error',server:{ws:false,middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true},plugins:[{name:'previous-building-input',enforce:'pre',
    transform(source,id){
      // The replacement houses share the same footprint as the surveyed
      // removals. Replay the pre-survey block split without their obstacles.
      if(beforeOrdinary && id.endsWith('/src/shapowei-art-west.js')){
        return source.replace('buildShapoweiHouses(batch,geo,lamps,obstacles,signs);','');
      }
      if(beforeOrdinary && id.endsWith('/src/ordinary-building-surveys.js')){
        const select='const surveys = Object.values(documents);';
        assert(source.includes(select));
        return source.replace(select,'const surveys = [];');
      }
      if(!id.endsWith('/src/city-layout.js'))return;
      source=source.replace('function drawBuilding(batch,b,geo,index) {',
        'function drawBuilding(batch,b,geo,index) { globalThis.__xm009Rendered.push(b); globalThis.__xm009Active=b;');
      source=source.replace('  function enqueue(b) {',
        '  globalThis.__xm009Survey=survey;\n  function enqueue(b) {');
      if(process.argv.includes('--before-service-sites')){
        assert(source.includes('?? publicServiceFootprintPieces(building)'));
        source=source.replace('?? publicServiceFootprintPieces(building)','');
      }
      if(process.argv.includes('--before-home-profiles')){
        assert(source.includes('islandResidencePieces(body) ?? [body]'));
        source=source.replace('islandResidencePieces(body) ?? [body]','[body]');
      }
      // Paired exports compare one survey at a time with all other current
      // policies held constant. Never write the alternate layout to public/.
      if(process.argv.includes('--before-gaoqi-survey')){
        const retire='if(replacesGaoqiApproachVolume(building))continue;';
        const add='for(const volume of gaoqiApproachVolumes) enqueue({...volume,reviewedDistrict:true,approachSurvey:true});';
        assert(source.includes(retire) && source.includes(add));
        source=source.replace(retire,'').replace(add,'');
      }
      if(!before)return source;
      const start=source.indexOf('  const outlines = decodeCityLayout'),end=source.indexOf('  const base = deduplicate',start);
      assert(start>=0 && end>start);
      return (source.slice(0,start)+'  const outlines = decodeCityLayout(buffer);\n'+source.slice(end))
        .replace('islandLanePieces(building) ?? neicuoaoPieces(building)','neicuoaoPieces(building)');
    }}]});
try {
  const load=name=>vite.ssrLoadModule('/src/'+name+'.js');
  const {buildCity,decodeCityLayout}=await load('city-layout');
  const {runway,tourStops}=await load('route'),{airportFrame}=await load('airport-layout');
  const {ObstacleIndex,inRing,LampBatch}=await load('scenery-mesh');
  const {elevationField}=await load('geography');
  const {gradeNeicuoaoEntrance}=await load('gulangyu-layout');
  const geoPath='public/geo/', islands=json(geoPath+'islands.json');
  const manifest=json(geoPath+'manifest.json'),detail=manifest.gulangyuDetail;
  const heights=b=>new Int16Array(bytes(geoPath+b));
  const islandHeights=heights(detail.file);
  gradeNeicuoaoEntrance(detail,islandHeights);
  const islandHeight=elevationField(detail,islandHeights,detail.metresPerUnit);
  const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  const mainland=loadMainlandRoadGeography();
  const {readLakes}=await load('inland-water'),{mazeWater}=await load('parks/layout');
  const {lakes}=readLakes([...json(geoPath+'inland-water.json').water,mazeWater]);
  const heightAt=(x,z)=>inRing(x,z,islands.gulangyu)?Math.max(0,islandHeight(x,z)):mainland.heightAt(x,z);
  const geo={...mainland,lakes,islands,heightAt,rawHeightAt:(x,z)=>inRing(x,z,islands.gulangyu)?islandHeight(x,z):mainland.rawHeightAt(x,z)};
  const input=bytes(geoPath+'city-layout.bin'),extra=bytes(geoPath+'island-footprints.bin');
  const plans=json(geoPath+'residential-blocks.json').blocks,scene=new Group(),index=new ObstacleIndex();
  const ringKey=r=>r.join(';');
  const {buildLandmarks,landmarkReserved}=await load('scenery-landmarks'),{bridgeCorridors}=await load('scenery-streets');
  const material=new MeshBasicMaterial(),landmarks=new Group();
  const cityBlockOutput=process.argv.find(arg=>arg.startsWith('--city-block-source='))?.slice('--city-block-source='.length);
  if (cityBlockOutput && fs.existsSync('src/ordinary-surveys/xm-013-huli-wanda.json')) {
    const {eastMallFrontageAnchors:anchors}=await load('east-mall-streetscape');
    const [wanda,wanyue]=['huli-wanda','wuyuan-wanyue']
      .map(id=>json('src/ordinary-surveys/xm-013-'+id+'.json').buildings[0]);
    assert.equal(anchors.wanda.datum,wanda.datum);
    assert(anchors.wanda.wall.every(point=>wanda.rings[0].some(vertex=>point.join(',')===vertex.join(','))));
    assert.equal(anchors.wanyue.datum,wanyue.datum);
    assert.equal(anchors.wanyue.roofHeight,wanyue.height);
    assert.deepEqual(anchors.wanyue.wall,wanyue.rings[0].slice(5,12));
  }
  function withSignCanvas(build){
    // Textures on sign boards do not affect the occupied ground.
    const context={fillText(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}};
    globalThis.document={createElement:()=>({getContext:()=>context})};
    try{
      return build();
    }finally{
      delete globalThis.document;
    }
  }
  if(cityBlockOutput){
    const {buildAirport}=await load('scenery-airport');
    withSignCanvas(()=>buildAirport(landmarks,geo,runway,material,new LampBatch(),index));
  }
  const network=buildLandmarks(landmarks,geo,material,new LampBatch(),index,[],material,[]);
  if(cityBlockOutput){
    const {buildJinyuanStreet}=await load('jinyuan-street');
    const {buildSiliGround}=await load('sili-community');
    const {buildBrtScenery}=await load('brt-scenery');
    const {buildHuandao}=await load('coast/scenery');
    buildJinyuanStreet(landmarks,geo,material,index,[],[]);
    buildSiliGround(landmarks,geo,material,index,[],[]);
    withSignCanvas(()=>buildBrtScenery(landmarks,geo,material,new LampBatch(),index));
    buildHuandao(landmarks,geo,material,new LampBatch(),index);
  }
  const authoredOutput=process.argv.find(arg=>arg.startsWith('--authored-bodies='))?.slice('--authored-bodies='.length);
  if(authoredOutput){
    const objects=new Set([...index.cells.values()].flat());
    fs.writeFileSync(authoredOutput,JSON.stringify([...objects].map(({points,holes,height,bounds})=>({
      rings:[points,...holes],height,
      terrain:heightAt((bounds[0]+bounds[1])/2,(bounds[2]+bounds[3])/2),
    }))));
  }
  const {publicServiceSites}=await load('public-service-footprints');
  const authoredServiceBodies={};
  for(const site of publicServiceSites){
    authoredServiceBodies[site.id]=0;
    for(const b of site.buildings){
      const [x,z]=b.rings[0][0];
      const cell=index.cells.get(index.key(Math.floor(x/100),Math.floor(z/100))) ?? [];
      const matches=cell.filter(o=>ringKey(o.points)===ringKey(b.rings[0]) &&
        JSON.stringify(o.holes)===JSON.stringify(b.rings.slice(1)));
      assert.equal(matches.length,1,'Missing or doubled authored body '+site.id);
      authoredServiceBodies[site.id]++;
    }
  }
  const bridgeFootprint=bridgeCorridors(network.filter(road=>road.carOffsets).flatMap(road=>road.metro?[road,road.metro,road.northernDeck]:[road]));
  const sites=json('src/gulangyu-lane-houses.json');
  const inspected=new Set(sites.flatMap(s=>s.buildings.map(b=>ringKey(before?b.original:b.ring))));
  const obstaclesByRoof=new Map(),addObstacle=index.add.bind(index);
  const blockCollisions=new Map();
  index.add=(ring,h,holes)=>{
    const b=globalThis.__xm009Active;
    if(b){
      if(b!==active){
        active=b;activeKey=ringKey(b.rings[0]);
      }
      if(inspected.has(activeKey))obstaclesByRoof.set(activeKey,(obstaclesByRoof.get(activeKey)??0)+1);
      if(cityBlockOutput){
        if(!blockCollisions.has(b))blockCollisions.set(b,[]);
        blockCollisions.get(b).push({rings:[ring,...(holes??[])],height:h});
      }
    }
    addObstacle(ring,h,holes);
  };
  let active,activeKey;
  globalThis.__xm009Rendered=[];
  const t=performance.now();
  const update=await buildCity(scene,geo,airportFrame(runway),material,index,input,bridgeFootprint,plans,before?undefined:extra);
  const stats={cpuBuildMs:Math.round(performance.now()-t),meshes:scene.children.length,
    triangles:scene.children.reduce((n,m)=>n+m.geometry.index.count/3,0),lanes:{},cameras:{}};
  const origins=decodeCityLayout(input).filter(b=>b.streetFrontage && [islands.xiamen,islands.gulangyu].some(p=>inRing(...b.rings[0][0],p)));
  const added=decodeCityLayout(extra);
  stats.authoredServiceBodies=authoredServiceBodies;
  stats.drawnIslandBodies={main:0,gulangyu:0};
  stats.correctedResidentialCollisions=0;
  for(const b of globalThis.__xm009Rendered){
    if(inRing(b.x,b.z,islands.xiamen))stats.drawnIslandBodies.main++;
    if(inRing(b.x,b.z,islands.gulangyu))stats.drawnIslandBodies.gulangyu++;
    if(b.correctedResidentialFootprint){
      const [x,z]=b.rings[0][0];
      const bucket=index.cells.get(index.key(Math.floor(x/100),Math.floor(z/100)))??[];
      assert(bucket.some(o=>o.points===b.rings[0] && o.holes.every((hole,i)=>hole===b.rings[i+1])),
        'Missing corrected residential collider at '+x+','+z);
      stats.correctedResidentialCollisions++;
    }
  }
  if(cityBlockOutput){
    // Log exact raw bodies already superseded by landmark reservations.
    // Only the counterfactual carries metadata. Keep the production export byte-identical.
    let landmarkExclusions;
    if(beforeOrdinary){
      const {shapeKey}=await load('survey-footprints');
      const retirements=new Map(fs.readdirSync('src/ordinary-surveys').filter(n=>n.endsWith('.json'))
        .flatMap(name=>json('src/ordinary-surveys/'+name).retire)
        .map(row=>[(row.base??0)+':'+shapeKey(row.rings),row]));
      const reserved=rings=>{
        const ring=rings[0];
        const [x,z]=[0,1].map(k=>ring.reduce((sum,p)=>sum+p[k],0)/ring.length);
        return landmarkReserved(x,z,ring);
      };
      landmarkExclusions=decodeCityLayout(input).flatMap(({rings,base},record)=>{
        const row=retirements.get(base+':'+shapeKey(rings));
        if(!row || !reserved(rings))return [];
        return [{record,rings,base,clipped:(row.keep??[]).filter(reserved)}];
      });
    }
    fs.writeFileSync(cityBlockOutput,JSON.stringify({
      version:1, landmarkExclusions, bodies:globalThis.__xm009Rendered.map(volume=>{
        const heights=volume.rings[0].map(([x,z])=>heightAt(x,z)).sort((a,b)=>a-b);
        return {
          volume:{...volume,ground:[heights[0],volume.datum??heights[heights.length>>1]]},
          collisions:blockCollisions.get(volume)??[],
        };
      }),
    }));
  }
  const serviceOutput=process.argv.find(arg=>arg.startsWith('--service-bodies='))?.slice('--service-bodies='.length);
  if(serviceOutput){
    const rows=globalThis.__xm009Rendered.map(({id,ordinarySurvey,rings,base,height,use,heightSource,mappedHeight,reviewedDistrict,
      surveyedVolume,lot,neicuoaoRoof,residentialProfile})=>
      ({id,ordinarySurvey,rings,base,height,use,heightSource,mappedHeight,reviewedDistrict,residentialProfile,
        authored:!!(surveyedVolume || lot || neicuoaoRoof)}));
    const output=process.argv.includes('--before-service-sites')?{stage:'before-public-service-sites',bodies:rows}:rows;
    fs.writeFileSync(serviceOutput,JSON.stringify(output));
  }
  const bodies=new Set(globalThis.__xm009Rendered.map(b=>ringKey(b.rings[0])));
  const junctionTrims=json('src/east-district-trims.json');
  stats.eastOfficeTrimSurvivors=0;
  for(const trim of junctionTrims){
    assert(!bodies.has(ringKey(trim.rings[0])));
    for(const replacement of trim.keep){
      assert(bodies.has(ringKey(replacement[0])));
      stats.eastOfficeTrimSurvivors++;
    }
  }
  const seen=b=>bodies.has(ringKey(b.rings[0]));
  const {shapeKey}=await load('survey-footprints');
  const currentSurveyIds=new Set(globalThis.__xm009Rendered.map(b=>b.id));
  const assessed=new Set(fs.readdirSync('src/ordinary-surveys')
    .filter(n=>n.startsWith('xm-006-')&&n.endsWith('.json'))
    .flatMap(n=>json('src/ordinary-surveys/'+n).retire)
    .filter(r=>(r.requires??[]).every(id=>currentSurveyIds.has(id)))
    .map(r=>shapeKey(r.rings)));

  stats.unsupportedInput=origins.length;
  stats.unsupportedDrawn=origins.filter(seen).length;
  stats.supplementDrawn=added.filter(seen).length;
  if(!before){
    assert.equal(stats.unsupportedDrawn,0);
    const shadowed=added.filter(b=>!seen(b));
    stats.reservedAtRuntime=0;
    stats.supplementResidentialRefits=0;
    stats.supplementApproachReplacements=0;
    stats.supplementSurveyReplacements=0;
    const {islandResidencePieces}=await load('residential/island-profiles');
    const {replacesGaoqiApproachVolume}=await load('gaoqi-approach-layout');
    const {roadEdgeBodies}=await load('island-housing');
    stats.roadsideRefits=0;
    for(const b of shadowed){
      const parts=roadEdgeBodies(b);
      if(parts){
        for(const rings of parts)assert(seen({rings}),'Missing roadside replacement '+rings[0][0]);
        stats.roadsideRefits++;
        continue;
      }
      const refit=process.argv.includes('--before-home-profiles')?undefined:islandResidencePieces(b);
      if(refit && refit.every(seen)){stats.supplementResidentialRefits++;continue;}
      if(replacesGaoqiApproachVolume(b)){stats.supplementApproachReplacements++;continue;}
      if(!b.base && assessed.has(shapeKey(b.rings))){stats.supplementSurveyReplacements++;continue;}
      const surveyPieces=globalThis.__xm009Survey?.replace(b);
      if(surveyPieces && surveyPieces.every(rings=>seen({rings}))){
        stats.supplementSurveyReplacements++;
        continue;
      }
      stats.reservedAtRuntime++;
      const r=b.rings[0],c=[0,1].map(k=>r.reduce((s,v)=>s+v[k]/r.length,0));
      assert(bridgeFootprint(...c) || landmarkReserved(...c,r),'Unexpected missing building '+c);
    }
  }
  const {neicuoaoGrade}=await load('gulangyu-neighborhoods');
  for(const site of sites){
    const {path,buildings}=site;
    let length=0,samples=0,occupied=0,walkingBlocked=0;
    for(let i=1;i<path.length;i++){
      const [ax,az]=path[i-1],dx=path[i][0]-ax,dz=path[i][1]-az,len=Math.hypot(dx,dz);
      length+=len;
      for(let j=0;j<Math.ceil(len/.5);j++){
        const t=j/Math.ceil(len/.5);
        const offsets=[-.45,0,.45];
        // The mapped line passes within 45 cm of the north wall here.
        const walking=site.id==='gongping' && i===6?[0,.45,.9]:offsets;
        for(const w of walking){
          const x=ax+t*dx+w*dz/len,z=az+t*dz-w*dx/len;
          if(index.heightAt(x,z)>heightAt(x,z)+1.6)walkingBlocked++;
        }
        for(const w of offsets){
          const x=ax+t*dx+w*dz/len,z=az+t*dz-w*dx/len;
          if(index.heightAt(x,z)>heightAt(x,z)+1.6)occupied++;
          samples++;
        }
      }
    }
    const rows=before?buildings.map(b=>b.original):buildings.map(b=>b.ring);
    const physical=rows.filter(r=>bodies.has(ringKey(r))).length;
    stats.lanes[site.id]={physical,expected:rows.length,lengthM:+length.toFixed(2),samples,occupied,walkingBlocked};
    const grades=buildings.map(b=>neicuoaoGrade(b.ring,heightAt,b.roof[1]).grade);
    stats.lanes[site.id].maxWallGroundDifferenceM=+Math.max(...grades).toFixed(2);
    stats.lanes[site.id].attachedObstacles=rows.reduce((n,r)=>n+Math.max(0,(obstaclesByRoof.get(ringKey(r))??0)-1),0);
    assert.equal(physical,rows.length);
    if(!before)assert.equal(walkingBlocked,0);
    for(const v of tourStops.filter(v=>v.id.startsWith(site.id+'-'))){
      const {x,y,z}=v.view;
      stats.cameras[v.id]={clearance:+(y-Math.max(heightAt(x,z),index.heightAt(x,z))).toFixed(2)};
      if(!before)assert(stats.cameras[v.id].clearance>1.6);
    }
  }
  for(const mesh of scene.children)assert(mesh.geometry.attributes.position.array.every(Number.isFinite));
  const views=Object.values(json(review+'coverage.json').samples);
  stats.lod=views.map(v=>{
    update(v.x,v.z);const near=scene.children.filter(m=>m.visible).length;
    update(v.x+8000,v.z);const far=scene.children.filter(m=>m.visible).length;
    update(v.x,v.z);assert.equal(scene.children.filter(m=>m.visible).length,near);
    return {id:v.id,near,far};
  });
  const dir=process.argv.find(a=>a.startsWith('--plot='))?.slice(7);
  if(dir){
    fs.mkdirSync(dir,{recursive:true});
    const color=new Color();
    for(const site of sites){
      const [x,z]=site.id==='kangtai'?[-6850,3432]:[-6490,3700],tri=[];
      for(const m of scene.children){
        const g=m.geometry,{position:p,color:c,normal:n}=g.attributes,ix=g.index.array;
        for(let i=0;i<ix.length;i+=3){
          const a=ix[i];
          if(Math.abs(p.getX(a)-x)>100 || Math.abs(p.getZ(a)-z)>85)continue;
          const light=.72+.28*Math.max(0,-.42*n.getX(a)+.8*n.getY(a)-.42*n.getZ(a));
          color.setRGB(c.getX(a)*light,c.getY(a)*light,c.getZ(a)*light);
          tri.push([color.getHexString(),...[a,ix[i+1],ix[i+2]].flatMap(j=>[p.getX(j),p.getY(j),p.getZ(j)].map(k=>+k.toFixed(2)))]);
        }
      }
      fs.writeFileSync(dir+'/'+site.id+'-'+(before?'before':'after')+'.json',JSON.stringify(tri));
    }
  }
  console.log(JSON.stringify(stats,null,2));
}finally{await vite.close();}
