import {distanceIndex} from './terrain-distance-index.mjs';
import {openWorld} from './streaming-headless-world.mjs';
import {writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {unpackTerrain} from '../src/streaming/terrain-base.js';
import {Group} from 'three';

let size=0,triangles=0,geometryBytes=0;
const high={meshes:0,triangles:0,bytes:0,maxDelta:0,maxY:0};
const blocks=[];
function append(a,stride=1){
  const offset=size;
  // Split deltas into byte planes so regular x/z steps and grid indices
  // compress even if the interleaved heights and normals vary.
  const bytes=Buffer.from(a.buffer,a.byteOffset,a.byteLength);
  const step=stride*a.BYTES_PER_ELEMENT;
  if(step===1)blocks.push(bytes);
  else{
    const encoded=Buffer.allocUnsafe(bytes.length);
    let at=0;
    for(let i=0;i<step;i++){
      let last=0;
      for(let j=i;j<bytes.length;j+=step){
        encoded[at++]=bytes[j]-last;last=bytes[j];
      }
    }
    blocks.push(encoded);
  }
  const pad=(-a.byteLength)&3;
  if(pad)blocks.push(Buffer.alloc(pad));
  size+=a.byteLength+pad;
  return [a.constructor.name,offset,a.length,step];
}
function bake({group,materials,coast,width,height,outer}){
  const info={version:1,width,height,coast:append(coast),outer:append(outer)};
  const start=size;
  info.meshes=group.children.map(({geometry:g,name,renderOrder:order,material})=>{
    const surface=materials.indexOf(material);
    assert(surface>=0);
    triangles+=g.index.count/3;
    const far=distanceIndex(g);
    let indices=g.index.array;
    high.triangles+=(far?.index.length??indices.length)/3;
    if(far){
      high.meshes++;high.bytes+=far.index.byteLength;
      high.maxDelta=Math.max(high.maxDelta,far.bound);
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++)high.maxY=Math.max(high.maxY,p.getY(i));
      indices=new indices.constructor(indices.length+far.index.length);
      indices.set(g.index.array);
      indices.set(far.index,g.index.count);
    }
    return {name,order,surface,near:far?g.index.count:undefined,sphere:[...g.boundingSphere.center.toArray(),g.boundingSphere.radius],
      index:append(indices,3),attributes:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>
        [k,[append(a.array,a.itemSize),a.itemSize,a.normalized]]))};
  });
  geometryBytes=size-start;
  assert(high.maxDelta<=.12 && high.maxY<=700);
  info.high=high;
  const json=Buffer.from(JSON.stringify({...info,size}));
  const prefix=Buffer.alloc((json.length+7)&~3,32);
  prefix.writeUInt32LE(prefix.length-4);json.copy(prefix,4);
  const bytes=Buffer.concat([prefix,...blocks]);
  const loaded=unpackTerrain(bytes.buffer.slice(0));
  assert.deepEqual(loaded.coast,coast);assert.deepEqual(loaded.outer,outer);
  const result=new Group();
  loaded.add(result,materials);
  assert.equal(result.children.length,group.children.length);
  group.children.forEach((mesh,i)=>{
    const m=result.children[i];
    for(const key of ['material','renderOrder','name','receiveShadow'])assert.equal(m[key],mesh[key]);
    assert.deepEqual(m.geometry.boundingSphere,mesh.geometry.boundingSphere);
    for(const [key,a] of Object.entries({...mesh.geometry.attributes,index:mesh.geometry.index})){
      const b=key==='index'?m.geometry.index:m.geometry.attributes[key];
      if(key==='index' && b.count!==a.count){
        assert.equal(m.geometry.drawRange.count,a.count);
        assert.equal(m.geometry.drawRange.start,0);
        assert.deepEqual(b.array.subarray(0,a.count),a.array);
      }else assert.deepEqual(b.array,a.array);
      assert.equal(b.itemSize,a.itemSize);assert.equal(b.normalized,a.normalized);
    }
  });
  const compressed=gzipSync(bytes,{level:5}),sha=createHash('sha256').update(compressed).digest('hex');
  const url='/geo/terrain-'+sha.slice(0,12)+'.gz';
  write('public'+url,compressed);
  write('src/streaming/terrain-base.json',JSON.stringify({url})+'\n');
  console.log(JSON.stringify({meshes:group.children.length,triangles,high,geometryBytes,coast:coast.length,outer:outer.length,
    bytes:bytes.length,gzip:compressed.length,sha},null,2));
}
const world=await openWorld(process.cwd(),false,{bake});
await world.close();
