// Export the resident stems. The shade baker also reads the streamed
// courtyard packets, so it needs no camera sweep or network connection.
import {writeFileSync} from 'node:fs';
import {endianness} from 'node:os';
import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';

const output=process.argv[2];
assert(output && endianness()==='LE');
const world=await openWorld(process.cwd(),true,{packed:true});
try {
  const data=[];
  world.scene.traverse(mesh=>{
    const positions=mesh.geometry?.attributes.treeCenter;
    if(!positions)return;
    const forms=mesh.geometry.attributes.form;
    for(let i=0;i<positions.count;i++)data.push(
      positions.getX(i),positions.getY(i),positions.getZ(i),forms.getX(i),forms.getY(i),forms.getZ(i));
  });
  assert(data.length>0);
  writeFileSync(output,new Float32Array(data));
  console.log(data.length/6,'resident tree samples');
} finally {await world.close();}
