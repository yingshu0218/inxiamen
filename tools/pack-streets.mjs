import {openWorld} from './streaming-headless-world.mjs';
import {writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const {load,close,geo,runway,scene,three}=await openWorld(process.cwd(),false);
try{
  const {createScenery,prepareScenery}=await load('src/scenery.js');
  const {unpackStreetBase}=await load('src/streaming/street-base.js');
  const {pavementHeightAt}=await load('src/road-pavement.js');
  const {LampBatch}=await load('src/scenery-mesh.js');
  function bake({meshes,lamps,lightStart,corners,barriers,manifest,geo,material}){
    let size=0;
    const blocks=[];
    function append(array){
      const offset=size;
      blocks.push(Buffer.from(array.buffer,array.byteOffset,array.byteLength));
      const padding=(-array.byteLength)&7;
      if(padding)blocks.push(Buffer.alloc(padding));
      size+=array.byteLength+padding;
      return [array.constructor.name,offset,array.length];
    }
    const header={version:1,core:manifest.core,barriers,corners:append(Float64Array.from(corners)),lamps:{},
      meshes:meshes.map(mesh=>{
        assert(mesh.isMesh && mesh.material===material && mesh.matrix.equals(new three.Matrix4()));
        const {geometry:g,name,castShadow,receiveShadow,userData,renderOrder}=mesh;
        return {properties:{name,castShadow,receiveShadow,userData,renderOrder},
          attributes:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,[append(a.array),a.itemSize,a.normalized]])),
          index:append(g.index.array),sphere:[...g.boundingSphere.center.toArray(),g.boundingSphere.radius]};
      })};
    for(const key of ['positions','strength','colors','profiles']){
      const values=lamps[key].slice(lightStart*(key==='strength'?1:3));
      header.lamps[key]=append(key==='profiles'?Uint8Array.from(values):Float32Array.from(values));
    }
    let json=Buffer.from(JSON.stringify({...header,size}));
    const prefix=Buffer.alloc((json.length+11)&~7,32);
    prefix.writeUInt32LE(prefix.length-4);
    json.copy(prefix,4);
    const bytes=Buffer.concat([prefix,...blocks]);
    const loaded=new three.Group(),lights=new LampBatch(),deck={};
    let quads=0,sections=0;
    unpackStreetBase(bytes,manifest.core,{group:loaded,material,lamps:lights,geo:deck,
      vegetation:{seedCore(data){for(const n of data)assert.equal(n,corners[quads++]);}},
      furniture({id},a,b){assert.deepEqual([id,a,b],JSON.parse(JSON.stringify(barriers[sections++])));}});
    assert.equal(quads,corners.length);assert.equal(sections,barriers.length);
    assert.equal(loaded.children.length,meshes.length);
    for(const key of Object.keys(header.lamps))
      assert.deepEqual(lights[key],lamps[key].slice(lightStart*(key==='strength'?1:3)).map(Math.fround));
    let samples=0;
    for(const [i,m] of meshes.entries()){
      const g=loaded.children[i].geometry;
      for(const [name,attr] of Object.entries(m.geometry.attributes))assert.deepEqual(g.attributes[name].array,attr.array);
      assert.deepEqual(g.index.array,m.geometry.index.array);
      if(!m.userData.drivable)continue;
      const pos=g.attributes.position;
      for(let j=0;j<pos.count;j+=43){
        const x=pos.getX(j),z=pos.getZ(j),y=pos.getY(j);
        const h=pavementHeightAt(deck,x,z,y);
        if(h!==null){assert(Math.abs(h-pavementHeightAt(geo,x,z,y))<.001);samples++;}
      }
    }
    assert(samples>1000);
    const packed=gzipSync(bytes,{level:5});
    const hash=createHash('sha256').update(packed).digest('hex');
    const file='roads-'+hash.slice(0,12)+'.gz';
    write('public/geo/street-stream/'+file,packed);
    write('src/streaming/street-base.json',JSON.stringify({core:manifest.core,mask:manifest.mask,file})+'\n');
    console.log(JSON.stringify({meshes:meshes.length,lamps:lights.strength.length,quads:quads/8,sections,samples,bytes:bytes.length,gzip:packed.length,hash},null,2));
  }
  await createScenery({scene,geo,runway,assets:prepareScenery(bake)});
}finally{await close();}
