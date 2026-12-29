import {courtFinish} from '../residential/court-finish.js';
import {BufferAttribute,BufferGeometry,Mesh,Sphere,Vector3} from 'three';
import {addGroveCell} from '../scenery-groves.js';
import catalog from './court-base.json' with {type:'json'};
import streets from './street-base.json' with {type:'json'};
import terrain from './terrain-base.json' with {type:'json'};
import sources from '../residential/grounds-index.json' with {type:'json'};

// Each tile retains the source digest in its lookup key and header. The prepared
// surface has implicit up normals, world xz UV and zero material seeds.
// Reconstruct those small channels once, without parsing millions of JSON
// numbers or visiting the terrain sampler and vegetation masks on the main loop.
export async function unpackCourt(buffer,source,context,group,checkpoint){
  const n=new DataView(buffer).getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,n)));
  const {count,indices,trees,sphere}=info;
  let start=n+4;
  if(info.version!==2 || info.source!==source || info.bytes!==buffer.byteLength-start)
    throw Error('住宅地面预烘焙数据与目录不符');
  function view(Type,length){
    const array=new Type(buffer,start,length);
    start+=array.byteLength;
    start+=(-start)&3;
    return array;
  }
  const position=view(Float32Array,count*3),color=view(Uint8Array,count*3),kind=view(Uint8Array,count);
  const index=view(count<65536?Uint16Array:Uint32Array,indices);
  const p=view(Float32Array,trees*3),v=view(Float32Array,trees*3);
  if(start!==buffer.byteLength)throw Error('住宅地面预烘焙长度不符');
  // Walk each byte lane independently, so each on-disk delta is
  // reversible even for negative coordinates and 32-bit triangle indices.
  const scratch=new Uint8Array(Math.max(position.byteLength,index.byteLength));
  let slice=performance.now();
  for(const [array,stride] of [[position,12],[index,index.BYTES_PER_ELEMENT]]){
    const bytes=new Uint8Array(buffer,array.byteOffset,array.byteLength);
    scratch.set(bytes);
    let at=0;
    for(let i=0;i<stride;i++){
      let last=0;
      for(let j=i;j<bytes.length;j+=stride)bytes[j]=(last+=scratch[at++]);
      if(checkpoint && performance.now()-slice>1.65){
        await checkpoint();
        slice=performance.now();
      }
    }
  }
  const normal=new Int8Array(count*3),uv=new Float32Array(count*2),surface=new Uint8Array(count*2);
  for(let i=0;i<count;i++){
    normal[i*3+1]=127;
    uv[i*2]=position[i*3];uv[i*2+1]=position[i*3+2];
    surface[i*2]=courtFinish(kind[i]);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new BufferAttribute(position,3));
  g.setAttribute('normal',new BufferAttribute(normal,3,true));
  g.setAttribute('color',new BufferAttribute(color,3,true));
  g.setAttribute('uv',new BufferAttribute(uv,2));
  g.setAttribute('surfaceData',new BufferAttribute(surface,2));
  g.setIndex(new BufferAttribute(index,1));
  g.boundingSphere=new Sphere(new Vector3(...sphere),sphere[3]);
  const mesh=new Mesh(g,context.material);
  mesh.name=info.name;
  mesh.receiveShadow=true;
  if(context.groveMaterial && trees){
    // Construct both meshes before exposing either to the group. A fallback
    // must not leave the first copy of a surface under the original packet.
    let grove;
    addGroveCell({add(m){grove=m;}},context.groveMaterial,{p,v},info.grove);
    group.add(mesh,grove);
  }else group.add(mesh);
}

export async function readCourt(tile,group,context,signal,checkpoint){
  const source=sources[tile.id],file=catalog.files?.[source];
  if(!file || catalog.terrain!==terrain.url || catalog.roads!==streets.file)return false;
  try{
    signal.throwIfAborted();
    const response=await fetch('/geo/court-mesh/'+file,{signal});
    // A cache can deliver its response after the viewer has moved on.
    signal.throwIfAborted();
    if(!response.ok)throw Error('HTTP '+response.status);
    let stream=response.body;
    if(!response.headers.get('Content-Encoding'))stream=stream.pipeThrough(new DecompressionStream('gzip'),{signal});
    const buffer=await new Response(stream).arrayBuffer();
    signal.throwIfAborted();
    await checkpoint();
    signal.throwIfAborted();
    await unpackCourt(buffer,source,context,group,checkpoint);
    return true;
  }catch(error){
    signal.throwIfAborted();
    console.warn('从原始住宅地面恢复',source,error);
    checkpoint.suspend?.();
    return false;
  }
}
