import {BufferAttribute,BufferGeometry,Mesh,Vector3,Sphere} from 'three';
import packet from './terrain-base.json' with {type:'json'};
import {trackTransfer} from '../launch-progress.js';

const types={Float32Array,Int16Array,Uint16Array,Uint32Array,Uint8Array};
export async function readTerrainBase(url=packet.url, onProgress){
  const response=await fetch(url);
  if(!response.ok)throw Error('地形网格读取失败');
  let stream=trackTransfer(response,onProgress).body;
  if(!response.headers.get('Content-Encoding'))stream=stream.pipeThrough(new DecompressionStream('gzip'));
  const buffer=await new Response(stream).arrayBuffer();
  onProgress?.(1);
  return unpackTerrain(buffer);
}

export function unpackTerrain(buffer){
  const n=new DataView(buffer).getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,n)));
  if(info.version!==1 || info.size+n+4!==buffer.byteLength)throw Error('主图地形数据不匹配');
  // One scratch buffer for de-interleaving all attributes. Restore the exact
  // bits in place, including the floats and normalised integer attributes.
  let scratch=new Uint8Array(0);
  const view=([type,start,count,step])=>{
    const a=new types[type](buffer,n+4+start,count);
    if(step>1){
      const bytes=new Uint8Array(buffer,a.byteOffset,a.byteLength);
      if(bytes.length>scratch.length)scratch=new Uint8Array(bytes.length);
      scratch.set(bytes);
      let at=0;
      for(let i=0;i<step;i++){
        let last=0;
        for(let j=i;j<bytes.length;j+=step)bytes[j]=(last+=scratch[at++]);
      }
    }
    return a;
  };
  const {width,height}=info;
  const coast=view(info.coast),outer=view(info.outer);
  if(coast.length!==width*height)throw Error('海岸网格不匹配');
  const ranges=[];
  let distant=false;
  function selectTerrain(camera,height,enabled=true){
    if(!ranges.length)return;
    // The highest changed tile stays below 700 m. Restore the original
    // grid on descent or zoom before the 12 cm error could span 0.15 px
    // at the camera centre. Hysteresis avoids repeatedly crossing a seam.
    const clearance=camera.position.y-700;
    const pixelError=.12*height/(2*Math.tan(camera.getEffectiveFOV()*Math.PI/360)*Math.max(1,clearance));
    const next=enabled && clearance>(distant?1250:1600) && pixelError<(distant ? .15 : .11);
    if(next===distant)return;
    distant=next;
    for(const {geometry,near} of ranges){
      geometry.setDrawRange(next?near:0,next?geometry.index.count-near:near);
    }
  }
  return {coast,width,height,outer,selectTerrain,terrainStats:()=>({...info.high,distant}),add(group,materials){
    for(const {attributes,index,near,sphere,order,name,surface} of info.meshes){
      const geometry=new BufferGeometry();
      for(const [key,[data,length,normalized]] of Object.entries(attributes)){
        geometry.setAttribute(key,new BufferAttribute(view(data),length,normalized));
      }
      geometry.setIndex(new BufferAttribute(view(index),1));
      if(near!==undefined){
        if(!Number.isInteger(near)||near%3||near<=0||near>=geometry.index.count)
          throw Error('地表远近索引范围无效');
        geometry.setDrawRange(0,near);
        ranges.push({geometry,near});
      }
      geometry.boundingSphere=new Sphere(new Vector3(...sphere),sphere[3]);
      const mesh=new Mesh(geometry,materials[surface]);
      mesh.name=name;mesh.renderOrder=order;mesh.receiveShadow=true;
      group.add(mesh);
    }
  }};
}
