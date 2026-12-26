import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createServer} from 'vite';
import {Group,MeshBasicMaterial} from 'three';

const root='public/geo';
const json=path=>JSON.parse(fs.readFileSync(path));
const manifest=json(root+'/city-blocks/manifest.json');
const levels=['near','mid','far','collision'];
const number={};
for(const level of levels)number[level]={records:0,bytes:0,triangles:0};
const checks={elementsWithPreservedHeight:0,preservedHoles:0,fullResidentialProfiles:0};
const vite=await createServer({configFile:false,logLevel:'error',server:{
  ws:false,hmr:false,watch:null,middlewareMode:true,
},optimizeDeps:{noDiscovery:true}});
try{
  const {createCityBlockMesh,cityTilesWithin,disposeCityBlockMesh,createCityBlockCollisionIndex}
    =await vite.ssrLoadModule('/src/city-blocks.js');
  const {loadMainlandRoadGeography}=await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  const {elevationField}=await vite.ssrLoadModule('/src/geography.js');
  const {gradeNeicuoaoEntrance}=await vite.ssrLoadModule('/src/gulangyu-layout.js');
  const {inRing}=await vite.ssrLoadModule('/src/scenery-mesh.js');
  const {venueViews,tourStops}=await vite.ssrLoadModule('/src/route.js');
  const {arrivalStops,AirlinerArrival}=await vite.ssrLoadModule('/src/airliner-arrival.js');
  const mainland=loadMainlandRoadGeography();
  const detail=json(root+'/manifest.json').gulangyuDetail;
  const terrain=fs.readFileSync(root+'/'+detail.file);
  const data=new Int16Array(terrain.buffer,terrain.byteOffset,terrain.byteLength/2);
  gradeNeicuoaoEntrance(detail,data);
  const gulangyuHeight=elevationField(detail,data,detail.metresPerUnit);
  const geo={...mainland,heightAt:(x,z)=>inRing(x,z,mainland.islands.gulangyu)
    ?Math.max(0,gulangyuHeight(x,z)):mainland.heightAt(x,z)};
  const parent=new Group(),material=new MeshBasicMaterial();
  const load=(tile,level)=>{
    const bytes=fs.readFileSync('public'+tile[level].url);
    const value=JSON.parse(gunzipSync(bytes));
    assert.equal(bytes.length,tile[level].bytes);
    assert.equal(value.id,tile.id);
    assert.equal(value.version,manifest.version);
    assert.equal(value.level,level);
    assert.equal(value.records.length,tile[level].records);
    number[level].bytes+=bytes.length;
    number[level].records+=value.records.length;
    return value.records;
  };
  for(const tile of manifest.tiles){
    const input=load(tile,'near');
    assert.equal(input.length,tile.bodies);
    checks.fullResidentialProfiles+=input.filter(b=>b.residentialProfile).length;
    for(const level of levels.slice(0,-1)){
      const rows=level==='near'?input:load(tile,level);
      assert.equal(rows.length,input.length);
      if(level!=='near') for(let i=0;i<rows.length;i++){
        const a=input[i], b=rows[i];
        assert(Math.abs(a.height-b.height)<.006 && (a.base??0)===(b.base??0));
        assert.equal(a.rings.length,b.rings.length);
        if (a.approachSurvey || a.verifiedLaneTrim || a.ordinarySurvey || a.rings.length>1)
          assert.deepEqual(a.rings,b.rings,'surveyed approach and courtyard outline must be stable');
        if (a.roof) assert.deepEqual(a.roof,b.roof);
        checks.elementsWithPreservedHeight++;
        checks.preservedHoles+=a.rings.length-1;
      }
      const mesh=await createCityBlockMesh(parent,geo,material,rows,level);
      number[level].triangles+=(mesh?.geometry.index.count??0)/3;
      disposeCityBlockMesh(mesh);
    }
    const obstacles=load(tile,'collision');
    if(obstacles.length) assert(createCityBlockCollisionIndex(obstacles).cells.size>0);
    assert.equal(parent.children.length,0);
  }

  function summary(x,z,level,radius) {
    const selected=cityTilesWithin(manifest,x,z,radius);
    return {radius,tiles:selected.length,bodies:selected.reduce((n,t)=>n+t.bodies,0),
      compressedBytes:selected.reduce((n,t)=>n+t[level].bytes,0)};
  }
  const samples={};
  for(const id of ['nanhu','gongping-houses','island-home-jinshang','island-park-base-dailiao','island-tianquan-shingle']){
    const station=[...venueViews,...tourStops].find(v=>v.id===id);
    if(station)samples[id]=summary(station.x,station.z,'near',1200);
  }
  const plane=new AirlinerArrival(5.8);
  const start=arrivalStops.find(s=>s.id==='787');
  const approach=[];
  for(const meters of [0,4850,9700,10900,12100,13300,14480]){
    plane.spawnAt(start.distance+meters);
    approach.push({remainingM:14500-meters,x:Math.round(plane.x),z:Math.round(plane.z),height:Math.round(plane.altitude),
      ...summary(plane.x,plane.z,'near',1200)});
  }
  const oldSourceBytes=['city-layout.bin','island-footprints.bin','residential-blocks.json']
    .reduce((n,name)=>n+fs.statSync(root+'/'+name).size,0);
  const manifestBytes=fs.statSync(root+'/city-blocks/manifest.json').size;
  console.log(JSON.stringify({revision:manifest.revision,tileCount:manifest.tiles.length,number,checks,oldSourceBytes,
    manifestBytes,samples,approach},null,2));
}finally{
  await vite.close();
}
