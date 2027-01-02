import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { decodePlanes } from './byte-planes.js';

// One visible owner per face. Retain the actual dry, terrain-following
// triangles (including their surveyed widths and UVs) while a more detailed
// street tile is absent, outside the streaming radius, or loading.
function floorBuilder(packet, manifest, material) {
  const bytes=decodePlanes(packet);
  const data=new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start=4+data.getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(bytes.subarray(4,start)));
  if(info.version!==1 || info.mask!==manifest.mask || start+info.size!==bytes.length)
    throw Error('支巷铺面与街区版本不符');
  const view=(Type,[at,n])=>new Type(bytes.buffer,bytes.byteOffset+start+at,n);
  function build(t){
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
    return {mesh,midCount:t.midCount};
  }
  return {tiles:info.tiles,build};
}

function show(item,level){
  if(!item)return;
  const {mesh,midCount}=item;
  const count=level==='near'?0:level==='mid'?midCount:mesh.geometry.index.count;
  mesh.geometry.setDrawRange(0,count);
  mesh.visible=count>0;
}

export function islandStreetFloors(packet, manifest, group, material) {
  const {tiles,build}=floorBuilder(packet,manifest,material);
  const active=new Map();
  for(const tile of tiles){
    const item=build(tile);
    group.add(item.mesh);
    active.set(tile.id,item);
  }
  return (tile,level)=>show(active.get(tile.id),level);
}

// Preserve the actual attached street level through the download, a camera
// cut, and every subsequent slice. A late floor must never cover a near road.
export function streamStreetFloors(details,read,manifest,group,material) {
  const active=new Map(), levels=new Map();
  details.add('lanes',async signal=>{
    const packet=await read(signal);
    signal.throwIfAborted();
    const {tiles,build}=floorBuilder(packet,manifest,material);
    let index=0;
    return ()=>{
      const start=performance.now();
      const end=Math.min(tiles.length,index+12);
      while(index<end){
        const tile=tiles[index++];
        const item=build(tile);
        show(item,levels.get(tile.id));
        active.set(tile.id,item);
        group.add(item.mesh);
        if(performance.now()-start>=2)break;
      }
      return index===tiles.length;
    };
  });
  return (tile,level)=>{
    if(level==='far')levels.delete(tile.id);
    else levels.set(tile.id,level);
    show(active.get(tile.id),level);
  };
}
