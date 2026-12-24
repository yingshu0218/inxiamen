import {BufferAttribute,BufferGeometry,Mesh,Sphere,Vector3} from 'three';
import catalog from './volume-index.json' with {type:'json'};
import terrain from './terrain-base.json' with {type:'json'};

const formats={Uint16Array,Uint32Array,Float32Array,Uint8Array,Int16Array};
export function unpackVolume(buffer,source,material){
  const n=new DataView(buffer).getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,n)));
  if(info.version!==1 || info.source!==source || info.bytes!==buffer.byteLength-n-4)
    throw Error('楼体网格与源地块不符');
  const attr=([type,start,count,width,normalized])=>
    new BufferAttribute(new formats[type](buffer,n+4+start,count),width,normalized);
  return info.parts.map(({attributes,index,sphere,name})=>{
    const g=new BufferGeometry();
    for(const [key,data] of Object.entries(attributes))g.setAttribute(key,attr(data));
    g.setIndex(attr(index));
    g.boundingSphere=new Sphere(new Vector3(...sphere),sphere[3]);
    const mesh=new Mesh(g,material);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.name=name;
    return mesh;
  });
}

export async function readVolume(tile,level,material,signal){
  if(catalog.terrain!==terrain.url)return null;
  const source=tile[level].url, file=catalog.files?.[source];
  if(!file)return null;
  try{
    signal.throwIfAborted();
    const response=await fetch('/geo/city-blocks/mesh/'+file,{signal});
    // A cache can deliver its response after the viewer has moved on.
    signal.throwIfAborted();
    if(!response.ok)throw Error('HTTP '+response.status);
    let stream=response.body;
    if(!response.headers.get('Content-Encoding'))stream=stream.pipeThrough(new DecompressionStream('gzip'),{signal});
    const buffer=await new Response(stream).arrayBuffer();
    signal.throwIfAborted();
    return unpackVolume(buffer,source,material);
  }catch(error){
    signal.throwIfAborted();
    console.warn('从原始楼座恢复',source,error);
    return null;
  }
}
