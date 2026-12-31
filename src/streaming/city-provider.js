import {shadeLoadingHomes} from '../residential/roof-shader.js';
import {trackTransfer} from '../launch-progress.js';
import {decodePlanes} from './byte-planes.js';
import {setSkylineRanges} from './skyline-ranges.js';
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshStandardMaterial,Sphere,Vector3} from 'three';
import {readCityBlock} from '../city-blocks.js';
import {addResidentialFrontage} from '../residential-frontage.js';
import groundBounds from '../residential/grounds-index.extents.json';
import {drawCityVolume} from '../city-volume-mesh.js';
import {MeshBatch} from '../scenery-mesh.js';

import {readVolume} from './volume-packet.js';
import {packedHeights} from './packed-heights.js';
import packet from './skyline.json' with {type:'json'};
const noCollision={add(){}};
export async function readCityBase(onProgress) {
  const response=await fetch('/geo/city-stream/manifest.json',{cache:'no-store'});
  if(!response.ok)throw Error('城市远景目录读取失败');
  const manifest=await response.json();
  if (manifest.url!==packet.source) throw Error('请运行 node tools/pack-skyline.mjs 更新天际线');
  const file=await fetch(packet.url);
  if(!file.ok)throw Error('城市远景轮廓读取失败');
  let bytes=new Uint8Array(await trackTransfer(file,onProgress).arrayBuffer());
  onProgress?.(1);
  if(bytes[0]===31 && bytes[1]===139){
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return {manifest,bytes:decodePlanes(bytes)};
}

function makeSkyline(context,base) {
  const {manifest,bytes}=base;
  const headerSize=new DataView(bytes.buffer).getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+headerSize)));
  if(info.version!==1 || manifest.url!==info.source || info.size!==bytes.length-4-headerSize)
    throw Error('城市几何与地块版本不符');
  const view=(Type,[offset,length])=>new Type(bytes.buffer,4+headerSize+offset,length);
  const {farBodies,collisionShapes,farTriangles}=info;
  const regions=new Map(),ranges=new Map();
  const material=new MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.76,metalness:.08});
  material.name='街区远景屋顶与墙面';
  if(context.roofRelief)shadeLoadingHomes(material,context.roofRelief.texture);
  const materials=[material];
  for(const {id,positions,colors,indices,short,sphere} of info.regions) {
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new BufferAttribute(view(Float32Array,positions),3));
    const rgb=view(Uint8Array,colors);
    geometry.setAttribute('color',new BufferAttribute(context.roofRelief ? rgb.slice() : rgb,3,true));
    if(context.roofRelief){
      geometry.setAttribute('homeUV',new BufferAttribute(new Uint16Array(positions[1]/3*2),2,true));
    }
    const original=view(short?Uint16Array:Uint32Array,indices);
    geometry.setIndex(new BufferAttribute(original,1));
    geometry.boundingSphere=new Sphere(new Vector3(...sphere),sphere[3]);
    const mesh=new Mesh(geometry,material);
    mesh.name='厦门街区天际线 '+id;
    context.group.add(mesh);
    regions.set(id,{mesh,tiles:[]});
  }
  for(const [i,tile] of manifest.tiles.entries()){
    const [region,from,end,bodies,levels]=info.tiles[i];
    const batch=regions.get(region);
    if(bodies)context.roofRelief?.shadeSkyline(tile.id,batch.mesh.geometry,from,end);
    const item={batch,from,end,bodies,visible:true};
    tile.floorAndRoof=view(Float32Array,levels);
    batch.tiles.push(item);
    ranges.set(tile.id,item);
  }
  context.obstacles.baseHeightAt=packedHeights(view(Int32Array,info.cells),view(Int32Array,info.shapes));
  const dirty=new Set();
  return {
    baseStats(){
      let visibleFarBodies=0,visibleFarTriangles=0;
      for(const r of ranges.values())if(r.visible){
        visibleFarBodies+=r.bodies;visibleFarTriangles+=(r.end-r.from)/3;
      }
      return {farBodies,visibleFarBodies,collisionShapes,farTriangles,visibleFarTriangles,drawRegions:regions.size};
    },
    setLevel(tile,level){
      const item=ranges.get(tile.id),visible=level==='far';
      if(item.visible!==visible){item.visible=visible;dirty.add(item.batch);}
    },
    flush(){
      for(const batch of dirty)setSkylineRanges(batch,materials);
      dirty.clear();
    }
  };
}

export async function createCityProvider(context,base){
  const skyline=makeSkyline(context,base);
  // An entrance can be well outside the last building in a sparse tile.
  // Expand only the scheduler bounds. Keep the skyline and collision data intact.
  const tiles=base.manifest.tiles.map(tile=>{
    const ground=groundBounds[tile.id];
    if(!ground)return tile;
    const [w,n,e,s]=tile.bounds;
    return {...tile,bounds:[Math.min(w,ground[0]),Math.min(n,ground[1]),
      Math.max(e,ground[2]),Math.max(s,ground[3])]};
  });
  return {id:'ordinary',tiles,...skyline,
    async load(tile,level,{signal,checkpoint}){
      signal.throwIfAborted();
      const group=new Group();
      const dispose=()=>group.traverse(o=>o.geometry?.dispose());
      try{
        const meshes=context.bakeVolumes ? null : await readVolume(tile,level,context.material,signal);
        if(meshes){
          await checkpoint();
          for(const mesh of meshes)group.add(mesh);
        }else{
          const records=await readCityBlock(tile,level,signal);
          signal.throwIfAborted();
          let batch=new MeshBatch();
          function finish(){
            const mesh=batch.finish(group,context.material,'厦门普通街区 · '+level);
            if(mesh)mesh.castShadow=mesh.receiveShadow=true;
            batch=new MeshBatch();
          }
          await checkpoint();
          let begin=performance.now();
          for(const [i,b] of records.entries()){
            // Reuse the normal-game datum sampled on the original corners, even
            // when simplifying a middle-tier polygon removed its median vertex.
            if(level==='mid' && tile.floorAndRoof.length===records.length*2)
              b.ground=[tile.floorAndRoof[i*2]+.65,tile.floorAndRoof[i*2+1]-b.height];
            drawCityVolume(batch,b,context.geo,noCollision,level);
            if(batch.indices.length>=12000)finish();
            if(performance.now()-begin>=1.7){await checkpoint();begin=performance.now();}
          }
          finish();signal.throwIfAborted();
        }
        if(context.bakeVolumes)return {group,dispose};
        if(context.roofRelief){
          const shade=context.roofRelief.forTile(tile.id,level);
          let start=performance.now();
          for(const mesh of group.children){
            shade(mesh.geometry);
            if(performance.now()-start>1.7){await checkpoint();start=performance.now();}
          }
        }
        checkpoint.suspend?.();
        await addResidentialFrontage(tile,level,group,context,{signal,checkpoint});
        signal.throwIfAborted();
        return {group,dispose};
      }catch(error){dispose();throw error;}
    }
  };
}
