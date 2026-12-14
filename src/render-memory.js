import {BufferAttribute,DataTexture,RedFormat,LinearFilter,LinearMipmapLinearFilter} from 'three';

// Normals are unit vectors. Keep sub-milliradian precision without 3 floats per vertex.
export function packedNormal(values) {
  const packed=new Int16Array(values.length);
  for(let i=0;i<values.length;i++) packed[i]=Math.round(32767*Math.max(-1,Math.min(1,values[i])));
  return new BufferAttribute(packed,3,true);
}

// The shader reads raw vec2(style, seed). One fractional seed requires the
// entire draw to stay Float32. Keep unmixed landmark parts merge-compatible.
export function surfaceAttribute(values, pendingMerge=false) {
  if(!pendingMerge){
    let i=0;
    for(;i<values.length;i++){
      const v=values[i];
      if((v&255)!==v || Object.is(v,-0))break;
    }
    if(i===values.length)return new BufferAttribute(new Uint8Array(values),2);
  }
  return new BufferAttribute(values instanceof Float32Array ? values : new Float32Array(values),2);
}

export function redTexture(data,width,height) {
  const texture=new DataTexture(data,width,height,RedFormat);
  texture.flipY=true;
  texture.magFilter=LinearFilter;
  texture.minFilter=LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

// Let Three unregister listeners while its original WebGL context is lost.
// The CPU geometry and source images stay resident for the next upload.
export function releaseBindings(roots) {
  const resources=new Set();
  for(const root of roots)root?.traverse(object=>{
    if(object.geometry)resources.add(object.geometry);
    if(object.isInstancedMesh)resources.add(object);
    for(const material of [object.material].flat()){
      if(!material || resources.has(material))continue;
      resources.add(material);
      for(const value of Object.values(material))if(value?.isTexture)resources.add(value);
      for(const u of Object.values(material.uniforms??{}))if(u.value?.isTexture)resources.add(u.value);
    }
  });
  for(const resource of resources)resource.dispose();
  return resources.size;
}

// A clipped shoreline chunk can still reference the entire original grid.
// Compact after computing the shared normals. Keep vertex order, triangle
// diagonals and all custom attributes. Unreferenced cells never reach WebGL.
export function compactIndexed(geometry) {
  const count=geometry.attributes.position.count,indices=geometry.index.array;
  const remap=new Uint32Array(count);
  for(let i=0;i<indices.length;i++)remap[indices[i]]=1;
  let live=0;
  for(let i=0;i<count;i++)if(remap[i])remap[i]=++live;
  if(live>count*.92)return;
  for(const [name,attr] of Object.entries(geometry.attributes)){
    const stride=attr.itemSize, src=attr.array;
    const dest=new src.constructor(live*stride);
    for(let i=0;i<count;i++){
      const target=remap[i];
      if(!target)continue;
      for(let j=0;j<stride;j++)dest[(target-1)*stride+j]=src[i*stride+j];
    }
    geometry.setAttribute(name,new BufferAttribute(dest,stride,attr.normalized));
  }
  for(let i=0;i<indices.length;i++)indices[i]=remap[indices[i]]-1;
}
