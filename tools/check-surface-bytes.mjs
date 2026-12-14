import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';

// Compare attribute values as consumed by the shader, independent of the
// physical layout. Use the same packed geography as the browser.
const world=await openWorld(process.cwd(),true,{packed:true});
try {
  const sha=createHash('sha256'),seen=new Set();
  const result={meshes:0,vertices:0,compactMeshes:0,compactVertices:0,bytes:0,saved:0};
  for(const root of [world.geo.group, world.scenery.group])root.traverse(o=>{
    const g=o.geometry, a=g?.attributes.surfaceData;
    if(!a || seen.has(g))return;
    seen.add(g);
    assert.equal(a.itemSize,2);
    assert.equal(a.normalized,false);
    assert.equal(a.count,g.attributes.position.count);
    assert(a.array instanceof Uint8Array || a.array instanceof Float32Array);
    sha.update(JSON.stringify([o.name,a.count]));
    for(const [key,attr] of Object.entries({...g.attributes,index:g.index})){
      if(!attr)continue;
      sha.update(key);
      const data=key==='surfaceData'?Float32Array.from(attr.array):attr.array;
      sha.update(new Uint8Array(data.buffer,data.byteOffset,data.byteLength));
    }
    result.meshes++;result.vertices+=a.count;
    result.bytes+=a.array.byteLength;
    if(a.array instanceof Uint8Array){
      result.compactMeshes++;result.compactVertices+=a.count;result.saved+=6*a.count;
    }
  });
  result.sha256=sha.digest('hex');
  if(process.argv[2]){
    const before=JSON.parse(readFileSync(process.argv[2]));
    for(const field of ['sha256','meshes','vertices'])assert.equal(before[field],result[field],field);
    assert(result.saved>1e7);
    assert.equal(before.bytes-result.bytes,result.saved);
  }
  console.log(JSON.stringify(result,null,2));
}finally{await world.close();}
