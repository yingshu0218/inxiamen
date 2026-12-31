import {BufferAttribute,BufferGeometry,Mesh,Sphere,Vector3} from 'three';
import {registerPavement} from '../road-pavement.js';
import {registerStreetSurface} from '../scenery-streets.js';
import {decodePlanes} from './byte-planes.js';

const types={Float32Array,Float64Array,Uint16Array,Uint32Array,Int16Array,Uint8Array};
export function unpackStreetBase(packet,core,{group,geo,material,lamps,vegetation,furniture}){
  const bytes=decodePlanes(packet);
  const n=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+n)));
  if(info.version!==1 || info.core!==core || info.size+n+4!==bytes.length)
    throw Error('道路基底与目录不符');
  const view=([type,start,count])=>new types[type](bytes.buffer,bytes.byteOffset+n+4+start,count);
  for(const item of info.meshes){
    const geometry=new BufferGeometry();
    for(const [name,[data,length,normalized]] of Object.entries(item.attributes)){
      geometry.setAttribute(name,new BufferAttribute(view(data),length,normalized));
    }
    geometry.setIndex(new BufferAttribute(view(item.index),1));
    geometry.boundingSphere=new Sphere(new Vector3(...item.sphere),item.sphere[3]);
    const mesh=new Mesh(geometry,material);
    Object.assign(mesh,item.properties);
    group.add(mesh);
    if(mesh.userData.drivable==='street')registerStreetSurface(geo,mesh);
    if(mesh.userData.drivable==='all')
      registerPavement(geo,geometry.attributes.position.array,geometry.index.array,()=>true);
  }
  for(const [name,data] of Object.entries(info.lamps))for(const v of view(data))lamps[name].push(v);
  for(const [id,a,b] of info.barriers)furniture({id},a,b);
  const corners=view(info.corners);
  vegetation.seedCore(corners);
  return info;
}
