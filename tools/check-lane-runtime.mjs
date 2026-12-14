import {openWorld} from './streaming-headless-world.mjs';
import assert from 'node:assert/strict';
import files from '../src/residential/grounds-index.json' with {type:'json'};
const world=await openWorld(process.cwd(),false,{packed:true});
const {load,geo,three}=world;
try {
  const {createCityProvider,readCityBase}=await load('src/streaming/city-provider.js');
  const {venueViews}=await load('src/route.js');
  const context={material:new three.MeshStandardMaterial(),group:new three.Group(),obstacles:{},geo};
  const base=await readCityBase();
  const provider=await createCityProvider(context,base);
  const report={revision:base.manifest.revision,...provider.baseStats(),tiles:0,expanded:0,triangles:0,bytes:0,views:[]};
  const seen=new Set(),checkpoint=async()=>{};
  for(const [i,tile] of provider.tiles.entries()){
    if(!files[tile.id])continue;
    const source=base.manifest.tiles[i];
    assert.equal(tile.floorAndRoof,source.floorAndRoof);
    if(tile!==source)report.expanded++;
    const {group,dispose}=await provider.load(tile,'near',{signal:new AbortController().signal,checkpoint});
    const ground=group.children.filter(c=>c.name.startsWith('住宅院落'));
    assert.equal(ground.length,1,tile.id);
    const g=ground[0].geometry;
    assert.equal(g.attributes.surfaceData.count,g.attributes.position.count);
    assert(Number.isFinite(g.boundingSphere.radius));
    const [x0,z0,x1,z1]=tile.bounds;
    for(let i=0;i<g.attributes.position.count;i++){
      const p=g.attributes.position;
      assert(Number.isFinite(p.getY(i)));
      // Garden rims protrude by 13.5 cm on each side.
      assert(p.getX(i)>=x0-.14 && p.getX(i)<=x1+.14 && p.getZ(i)>=z0-.14 && p.getZ(i)<=z1+.14,tile.id);
    }
    report.triangles+=g.index.count/3;
    report.bytes+=g.index.array.byteLength+Object.values(g.attributes).reduce((a,v)=>a+v.array.byteLength,0);
    seen.add(tile.id);
    dispose();
  }
  report.tiles=seen.size;
  assert.equal(report.tiles,Object.keys(files).length);
  for(const id of ['ordinary-hongwen-lanes','ordinary-luling-lanes']){
    const {x,z,view}=venueViews.find(v=>v.id===id);
    const tile=Math.floor(x/1080)+'_'+Math.floor(z/1080);
    assert(seen.has(tile));
    const clearance=view.y-Math.max(geo.heightAt(view.x,view.z),context.obstacles.baseHeightAt(view.x,view.z));
    assert(clearance>5);
    report.views.push({id,tile,clearance});
  }
  console.log(JSON.stringify(report,null,2));
}finally{await world.close();}
