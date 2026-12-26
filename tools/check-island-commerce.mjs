// Static geometry regressions. The optional paired city export verifies
// that the surveyed host of the Wanda roofs survives landmark registration.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';
import sites from '../src/island-commercial-sites.json' with {type:'json'};
import divided from '../src/island-divided-sections.json' with {type:'json'};

const vite=await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
try{
  const load=file=>vite.ssrLoadModule('/src/'+file+'.js');
  const {buildCommercialSites}=await load('landmark-commercial');
  const {MeshBatch,ObstacleIndex,LampBatch,inRing}=await load('scenery-mesh');
  const {meetsAuthoredFootprint}=await load('residential/authored-footprints');
  const {venueViews}=await load('route');
  const {streetSection,deckJoint,deckProfile}=await load('island-street-repairs');
  const {islandStreetRecords}=await load('island-road-surface');
  const geo={heightAt:()=>12};
  const index=new ObstacleIndex(), lamps=new LampBatch(), signs=[], trees=[];
  const choices=new Map();
  buildCommercialSites({landmarkRegister(name,draw){
    assert(!choices.has(name),name);
    choices.set(name,draw);
  }},geo,lamps,index,signs,trees);

  const totals=[0,0,0];
  const count=()=>[new Set([...index.cells.values()].flat()).size, lamps.strength.length, signs.length, trees.length];
  for(const site of sites){
    const {name,id,parts}=site;
    const spot=venueViews.find(v=>id==='eastmall' ? v.id==='huli-wanda' : v.name===name);
    assert(spot?.view && Number.isFinite(spot.focusHeight),name);
    const draw=choices.get(name);
    assert(draw,name);
    const initial=count()[0];
    let registered;
    for(const tier of [0,1,2]){
      const batch=new MeshBatch();
      batch.landmarkTier=tier;
      draw(batch,tier===0);
      assert(batch.indices.length>0 && batch.indices.length%3===0,name);
      assert(batch.indices.every(i=>i>=0 && 3*i<batch.positions.length),name);
      for(const attr of [batch.positions,batch.normals,batch.uvs,batch.surfaces])
        assert(attr.every(Number.isFinite),name);
      totals[tier]+=batch.indices.length/3;
      if(tier===0)registered=count();
      else assert.deepEqual(count(),registered,'LOD registered duplicate objects at '+name);
    }
    assert.equal(registered[0]-initial,parts.length,name);
    assert(parts.every(({ring})=>ring.length>=3),name);
  }
  // Ground-level openings must remain passable, even in the far silhouette.
  assert.equal(index.heightAt(4238,1086),0,'Qianpu garden');
  assert.equal(index.heightAt(5089.6,-3212.3),0,'Guomao south road');
  assert(index.heightAt(-5512,1384)>350,'Lvfa tower');
  assert(index.heightAt(4817,-3138)>48.7,'Wanda glass cap');
  const mall=JSON.parse(readFileSync('src/ordinary-surveys/xm-013-huli-wanda.json'));
  for(const {rings,id} of mall.buildings)
    assert(!meetsAuthoredFootprint(index,rings,geo),'Attached roof displaced '+id);
  for(const [x,,z] of trees)
    assert(!sites.find(s=>s.id==='qianpu').parts.some(p=>inRing(x,z,p.ring)));

  const records=islandStreetRecords(JSON.parse(readFileSync('public/geo/urban-streets.json')).roads);
  const keys=new Set(records.filter(r=>!r.way).map(r=>r.join(',')));
  const joins=new Map();
  for(const [row,width,lanes,,,deck] of divided){
    if(!deck)continue;
    assert(keys.has(row.join(',')),'Retired street has a stale bridge joint');
    const section=streetSection(row);
    assert.equal(section.width,width);
    assert.equal(section.lanes,lanes);
    const end=deck.joint==='end';
    const axis=deckJoint(section,!end,end);
    assert(Math.abs(Math.hypot(axis.ux,axis.uz)-1)<1e-5);
    if(deck.mouth)continue;
    const key=(end ? row.slice(-2) : row.slice(3,5)).join(',');
    const elevation=deck.height && deckProfile(deck.height,end?Infinity:0);
    const seam={axis,elevation,width};
    if(joins.has(key)){
      assert.deepEqual(seam,joins.get(key),key);
      joins.delete(key);
    }else joins.set(key,seam);
  }
  assert.equal(joins.size,0);
  if(process.argv[2]){
    const {bodies}=JSON.parse(readFileSync(process.argv[2]));
    const ids=new Set(bodies.map(b=>b.volume.id));
    for(const b of mall.buildings)assert(ids.has(b.id),b.id);
    const retired=mall.retire.map(r=>JSON.stringify(r.rings));
    assert(!bodies.some(({volume})=>retired.includes(JSON.stringify(volume.rings))));
  }
  console.log({sites:choices.size,triangles:totals,registered:count(),surveyedHost:mall.buildings.length});
}finally{
  await vite.close();
}
