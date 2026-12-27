// Bake against the rendered ground, including the lower-detail mainland mesh.
// Usage: node tools/bay-grade.mjs path/to/working-directory
import {openWorld} from './streaming-headless-world.mjs';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
const {geo,scenery,close}=await openWorld(process.cwd(),true,{packed:true});
try{
  const terrain=[], reserved={}, water=[];
  const inside=(x,z)=>x>=-16300&&x<=-6400&&z>=-4800&&z<=5700;
  function collect(root,land){
    root.traverse(o=>{
      const g=o.geometry;
      if(!o.isMesh||o.isInstancedMesh||!g?.index||!g.attributes.position)return;
      if(!land&&(!g.attributes.surfaceData||o.name.startsWith('海沧大道 · ')||o.name.startsWith('海沧进近街网')||o.name.startsWith('海沧港区查验棚')||o.name.startsWith('海沧码头')||o.name.startsWith('海沧港区箱列')||o.name.startsWith('海沧滨水栈道')||o.name.startsWith('海沧沉淀池')))return;
      const pos=g.attributes.position.array,idx=g.index.array;
      const stop=Math.min(idx.length,g.drawRange.count);
      for(let i=0;i<stop;i+=3){
        const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
        if(!inside(pos[a],pos[a+2]))continue;
        if(Math.abs((pos[b]-pos[a])*(pos[c+2]-pos[a+2])-(pos[c]-pos[a])*(pos[b+2]-pos[a+2]))<.002)continue;
        const tri=[a,b,c].map(k=>[pos[k],pos[k+1],pos[k+2]]);
        if(land)terrain.push(tri);
        else {
          const layer=o.name.split(' · ')[0];
          const style=g.attributes.surfaceData.getX(idx[i]);
          const above=pos[a+1]-geo.roadTerrainAt(pos[a],pos[a+2]);
          (reserved[layer]??=[]).push([style,+above.toFixed(2),tri.map(([x,,z])=>[x,z])]);
        }
      }
    });
  }
  collect(geo.group,true);
  collect(scenery.group,false);
  for(let z=-4550;z<=5500;z+=5){
    let start=null;
    for(let x=-16100;x<=-6495;x+=5){
      const wet=x<=-6500&&(geo.waterAt(x,z)||geo.coastDistance(x,z)<5||geo.roadTerrainAt(x,z)<.3);
      if(wet&&start===null)start=x;
      if(!wet&&start!==null){water.push([start-4,z-4,x,z+4]);start=null;}
    }
  }
  console.log(terrain.length,water.length,Object.entries(reserved).map(([k,v])=>[k,v.length]));
  writeFileSync(join(process.argv[2],'grade.json'),JSON.stringify({terrain,water,reserved}));
}finally{await close();}
