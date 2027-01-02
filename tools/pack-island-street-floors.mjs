// The streaming layer drops footpaths at mid and all local streets at far.
// Store their real, clipped vertices once. Compare the two LODs by face,
// so the fallback never doubles paving already supplied by another layer.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {encodeCityPacket} from './encode-city-packet.mjs';

export function floorWriter() {
  const blocks=[], tiles=[];
  let size=0;
  function save(array){
    const bytes=Buffer.from(array.buffer);
    const at=size;
    blocks.push(bytes);
    size+=bytes.length;
    const pad=(-size)&3;
    if(pad){blocks.push(Buffer.alloc(pad));size+=pad;}
    return [at,array.length];
  }
  function add(id, layers){
    const near=layers.near??[], mid=layers.mid??[];
    const available=new Map();
    const signature=face=>face.map(v=>v.slice(0,3)).join(',');
    for(const face of mid){
      const key=signature(face);
      available.set(key,(available.get(key)??0)+1);
    }
    const always=[], far=[];
    for(const face of near){
      const key=signature(face), count=available.get(key)??0;
      if(count>0){available.set(key,count-1);far.push(face);}
      else always.push(face);
    }
    assert([...available.values()].every(n=>!n),id+' mid mismatches');
    if(!near.length)return;
    const xyz=[], uv=[], type=[], rgb=[], indices=[], vertices=new Map();
    for(const face of [...always,...far])for(const v of face){
      const key=v.join(',');
      if(!vertices.has(key)){
        vertices.set(key,vertices.size);
        xyz.push(...v.slice(0,3));uv.push(...v.slice(3,5));
        type.push(...v.slice(5,7));rgb.push(...v.slice(7,10));
      }
      indices.push(vertices.get(key));
    }
    assert(vertices.size<65536);
    tiles.push({id,midCount:3*always.length,xyz:save(new Float32Array(xyz)),
      uv:save(new Float32Array(uv)),style:save(new Uint8Array(type)),
      color:save(new Uint8Array(rgb)),index:save(new Uint16Array(indices))});
  }
  return {
    add,
    capture(g,kind,layer){
      const {position:p,uv,surfaceData:s,color:c}=g.attributes;
      const ix=g.index.array;
      for(let i=0;i<ix.length;i+=3){
        if(s.getX(ix[i])!==kind)continue;
        const face=[];
        for(let j=i;j<i+3;j++){
          const k=ix[j];
          face.push([p.getX(k),p.getY(k),p.getZ(k),uv.getX(k),uv.getY(k),kind,
            s.getY(k),...c.array.subarray(3*k,3*k+3)]);
        }
        layer.push(face);
      }
    },
    finish(file,manifest){
      const header=Buffer.from(JSON.stringify({version:1,mask:manifest.mask,size,tiles}));
      const prefix=Buffer.alloc(4+((header.length+3)&~3),32);
      prefix.writeUInt32LE(prefix.length-4);
      header.copy(prefix,4);
      const data=gzipSync(encodeCityPacket(Buffer.concat([prefix,...blocks])),{level:9});
      writeFileSync(file,data,{flag:'wx'});
      const report=tiles.map(({id,index,midCount})=>[id,index[1]/3,midCount/3]);
      const sum=i=>report.reduce((n,r)=>n+r[i],0);
      console.log('Island streets',tiles.length,sum(1),sum(2),size,data.length,createHash('sha256').update(data).digest('hex'));
    }
  };
}
