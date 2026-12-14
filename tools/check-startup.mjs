import {openWorld} from './streaming-headless-world.mjs';
import {writeFileSync as write} from 'node:fs';
const world=await openWorld(process.cwd(),false);
try{
  const {scene,geo,runway,load}=world;
  const {createScenery}=await load('src/scenery.js');
  const times={},start=performance.now();
  const scenery=await createScenery({scene,geo,runway,stage:name=>{times[name]=performance.now()-start;}});
  const geometries=new Set(),sizes={},attributes={},objects=[];
  for(const root of [geo.group,scenery.group])root.traverse(o=>{
    const g=o.geometry;
    if(!g||geometries.has(g))return;
    geometries.add(g);
    let bytes=0;
    for(const [name,attr] of Object.entries({...g.attributes,index:g.index})){
      if(!attr)continue;
      const n=(attr.data??attr).array.byteLength;
      attributes[name]=(attributes[name]??0)+n;bytes+=n;
    }
    const category=root===geo.group?'terrain':o.name.split(/[, ·]/)[0];
    sizes[category]=(sizes[category]??0)+bytes;
    objects.push([o.name,bytes]);
  });
  const result={times,geometries:geometries.size,attributes,largest:objects.sort((a,b)=>b[1]-a[1]).slice(0,20),
    groups:Object.entries(sizes).sort((a,b)=>b[1]-a[1]).slice(0,15),base:scenery.streaming.stats().byProvider.ordinary.base};
  write(process.argv[2],JSON.stringify(result,null,2));
  console.log(times,attributes,result.groups.slice(0,8));
} finally { await world.close(); }
