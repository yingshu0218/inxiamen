import {addIslandLinks} from './island-links.js';
import {trackTransfer} from '../launch-progress.js';
import {islandStreetFloors,streamStreetFloors} from './island-street-floors.js';
import {buildOuterStreets,outerPavement} from './outer-streets.js';
import {addBayStreets} from './bay-streets.js';
import bayRoad from './bay-road.json' with {type:'json'};
import base from './street-base.json' with {type:'json'};
import {unpackStreetBase} from './street-base.js';
import { Group } from 'three';
import { MeshBatch, LampBatch } from '../scenery-mesh.js';
import { islandStreetRecords, xianyueDesign } from '../island-road-surface.js';
import { xianyueBridgeSection } from '../xianyue-viaduct.js';
import { bridgeCorridors, buildStreetBatches, addStreetsInBatches } from '../scenery-streets.js';
import { roadVegetationMask } from '../mainland-street-surface.js';
import { buildLocalLaneJoins, isPinnedStreetRecord, pinnedStreetRecords } from '../street-frontages.js';

const path = '/geo/street-stream/';
const pavingFile='lanes-bf96aeb8bb24.gz';
const text = new TextDecoder();
async function packet(file, signal, onProgress) {
  signal?.throwIfAborted();
  const response = await fetch(path + file, {signal});
  signal?.throwIfAborted();
  if (!response.ok) throw new Error('道路分块读取失败 ' + file);
  // Static hosts may serve .gz with Content-Encoding or as opaque bytes.
  let data = new Uint8Array(await trackTransfer(response,onProgress).arrayBuffer());
  onProgress?.(1);
  signal?.throwIfAborted();
  if (data[0]===31 && data[1]===139) {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    data = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  signal?.throwIfAborted();
  return data;
}

export async function readStreetManifest(bake, onProgress, details) {
  const res = await fetch(path + 'manifest.json', {cache:'no-store'});
  if(!res.ok) throw new Error('道路目录读取失败');
  const manifest=await res.json();
  if(manifest.version!==1)throw new Error('道路目录版本不兼容');
  if(!bake && base.core===manifest.core && base.mask===manifest.mask){
    const [bytes,mask,bay,paving]=await Promise.all([packet(base.file,undefined,onProgress),packet(manifest.mask),packet(bayRoad.file),details ? null : packet(pavingFile)]);
    return {manifest,bytes,mask,bay,paving,details};
  }
  const [records, mask] = await Promise.all([packet(manifest.core), packet(manifest.mask)]);
  onProgress?.(1);
  return {manifest,bake, core:JSON.parse(text.decode(records)), mask};
}

function clearanceCoordinates(data,count) {
  const values=new Float32Array(count), last=[0,0];
  let cursor=0;
  for(let i=0;i<count;i++){
    let shift=0, value=0, b;
    do{
      if(cursor>=data.length || shift>28)throw new Error('街巷净空数据损坏');
      b=data[cursor++];value|=(b&127)<<shift;shift+=7;
    }while(b&128);
    last[i%2]+=(value>>>1)^-(value&1);values[i]=last[i%2]/32;
  }
  if(cursor!==data.length)throw new Error('街巷净空数据长度不符');
  return values;
}

export async function createStreetProvider({group,geo,frame,material,lamps,roads,darkness,climate}, {manifest,core,mask,bytes,bake,bay,paving,details}) {
  const tiles=new Map(manifest.tiles.map(t=>[t.id,{...t,barriers:[]}]));
  const reserved=bridgeCorridors(roads);
  const packed=clearanceCoordinates(mask,manifest.coordinates);
  const vegetation=roadVegetationMask(geo,packed);
  const nextTask=()=>globalThis.scheduler?.yield?.()??new Promise(r=>setTimeout(r,0));
  let start=performance.now();
  for(let i=0;i<packed.length;i+=8192){
    vegetation.seed(i,Math.min(i+8192,packed.length));
    if(performance.now()-start>8){await nextTask();start=performance.now();}
  }
  function furniture(way,a,b){
    const [x,z]=b.p,ix=Math.floor(x/1024),iz=Math.floor(z/1024),id=ix+','+iz;
    let t=tiles.get(id);
    if(!t){t={id,bounds:[x,z,x,z],barriers:[],near:true,mid:true};tiles.set(id,t);}
    t.mid=true; t.barriers.push([way,a,b]);
    const v=t.bounds;
    for(const section of [a,b])for(const [px,,pz] of [section.lo,section.hi]){
      v[0]=Math.min(v[0],px);v[1]=Math.min(v[1],pz);
      v[2]=Math.max(v[2],px);v[3]=Math.max(v[3],pz);
    }
  }
  if(bytes){
    unpackStreetBase(bytes,manifest.core,{group,geo,material,lamps,vegetation,furniture});
  }else{
    const first=group.children.length,corners=[],barriers=[];
    const lightStart=lamps.strength.length;
    const section=({p,a,b,lo,hi,clearance,station})=>({p,a,b,lo,hi,clearance,station});
    const options={vegetation,reserved,groundEnds:manifest.groundEnds,furniture};
    if(bake){
      options.vegetation={add(quad){
        vegetation.add(quad);
        for(const [x,,z] of quad)corners.push(x,z);
      }};
      options.furniture=(way,a,b)=>{
        furniture(way,a,b);
        barriers.push([way.id,section(a),section(b)]);
      };
    }
    const records=[...core.filter(row=>!isPinnedStreetRecord(row)),...islandStreetRecords([]),...pinnedStreetRecords];
    await addStreetsInBatches(group,geo,records,material,frame,lamps,roads,options);
    buildLocalLaneJoins(group,geo,material);
    await buildOuterStreets(group,geo,material);
    bake?.({meshes:group.children.slice(first),lamps,lightStart,corners,barriers,manifest,geo,material});
  }
  if(!bake){
    const cells=JSON.parse(text.decode(bay ?? await packet(bayRoad.file)));
    await addBayStreets(cells,group,geo,material,nextTask);
    addIslandLinks(group,geo,material,vegetation.add);
  }
  const provider={
    setLevel:details ? streamStreetFloors(details,signal=>packet(pavingFile,signal),manifest,group,material)
      : paving ? islandStreetFloors(paving,manifest,group,material) : undefined,
    id:'streets',tiles:[...tiles.values()],
    async load(tile,level,{signal,checkpoint}){
      const rows=tile.file?JSON.parse(text.decode(await packet(tile.file,signal))).filter(row=>!isPinnedStreetRecord(row)):[];
      signal.throwIfAborted();
      const medium=level==='mid',local=new Group(),lights=new LampBatch();
      const asset={group:local,dispose(){
        local.traverse(o=>{o.geometry?.dispose();if(o.material && o.material!==material)o.material.dispose();});
      }};
      try{
        await checkpoint();
        let slice=performance.now();
        const batches=buildStreetBatches(local,geo,medium?rows.filter(r=>r[0]>=0):rows,material,frame,lights,roads,
          {reserved,medium,visualOnly:true,vegetation:{},cooperative:true});
        for(const ignored of batches){
          if(performance.now()-slice<1.8)continue;
          await checkpoint(); slice=performance.now();
        }
        if(tile.barriers.length){
          const batch=new MeshBatch();
          for(const [way,a,b] of tile.barriers) {
            xianyueBridgeSection(batch,xianyueDesign,way,a,b,'barriers');
            if(performance.now()-slice>1.8){await checkpoint();slice=performance.now();}
          }
          const mesh=batch.finish(local,material,'滨海街巷 仙岳高架防撞墙');
          if(mesh)mesh.receiveShadow=true;
        }
        lights.finish(local,darkness,climate);
        signal.throwIfAborted(); return asset;
      }catch(error){asset.dispose();throw error;}
    }
  };
  return {provider,blocks:(x,z,padding)=>outerPavement(geo,x,z,padding)||vegetation.blocks(x,z,padding)};
}
