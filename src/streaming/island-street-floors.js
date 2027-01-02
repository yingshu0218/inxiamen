import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { decodePlanes } from './byte-planes.js';

// One visible owner per face. Retain the actual dry, terrain-following
// triangles (including their surveyed widths and UVs) while a more detailed
// street tile is absent, outside the streaming radius, or loading.
export function islandStreetFloors(packet, manifest, group, material) {
  const bytes=decodePlanes(packet);
  const data=new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start=4+data.getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(bytes.subarray(4,start)));
  if(info.version!==1 || info.mask!==manifest.mask || start+info.size!==bytes.length)
    throw Error('支巷铺面与街区版本不符');
  const view=(Type,[at,n])=>new Type(bytes.buffer,bytes.byteOffset+start+at,n);
  const active=new Map();
  for(const t of info.tiles){
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new BufferAttribute(view(Float32Array,t.xyz),3));
    geometry.setAttribute('uv',new BufferAttribute(view(Float32Array,t.uv),2));
    geometry.setAttribute('color',new BufferAttribute(view(Uint8Array,t.color),3,true));
    geometry.setAttribute('surfaceData',new BufferAttribute(view(Uint8Array,t.style),2));
    geometry.setIndex(new BufferAttribute(view(Uint16Array,t.index),1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh=new Mesh(geometry,material);
    mesh.name='岛内支巷铺面 '+t.id;
    mesh.receiveShadow=true;
    group.add(mesh);
    active.set(t.id,{mesh,midCount:t.midCount});
  }
  // Called by the scheduler on actual attachment, never on a request.
  return (tile,level)=>{
    const item=active.get(tile.id);
    if(!item)return;
    const {mesh,midCount}=item;
    const count=level==='near'?0:level==='mid'?midCount:mesh.geometry.index.count;
    mesh.geometry.setDrawRange(0,count);
    mesh.visible=count>0;
  };
}
