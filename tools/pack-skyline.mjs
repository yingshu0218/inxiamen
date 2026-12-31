import {readFileSync as read, writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {Group} from 'three';
import {ObstacleIndex} from '../src/scenery-mesh.js';
import {packedHeights} from '../src/streaming/packed-heights.js';
import {bakeSkyline} from './bake-skyline.mjs';
import {encodeCityPacket} from './encode-city-packet.mjs';
import assert from 'node:assert/strict';

const manifest=JSON.parse(read('public/geo/city-stream/manifest.json'));
const bytes=gunzipSync(read('public'+manifest.url));
const obstacles=new ObstacleIndex(), group=new Group();
const t=performance.now();
const {regions,ranges,farBodies,collisionShapes,farTriangles}=await bakeSkyline({obstacles,group},{manifest,bytes});
const bakeMs=performance.now()-t;
let size=0;
const buffers=[];
function append(array){
  buffers.push(Buffer.from(array.buffer,array.byteOffset,array.byteLength));
  const spec=[size,array.length];
  const padding=(-array.byteLength)&3;
  if(padding)buffers.push(Buffer.alloc(padding));
  size+=array.byteLength+padding;
  return spec;
}
const cells=[],shapes=[],seen=new Map();
for(const [cell,list] of obstacles.cells){
  cells.push(cell,list.length);
  for(const object of list){
    if(!seen.has(object)){
      seen.set(object,shapes.length);
      const {height,bounds,points,holes}=object;
      shapes.push(Math.round(height*10000),...bounds.map(v=>Math.round(v*1000)),1+holes.length);
      for(const ring of [points,...holes]){
        shapes.push(ring.length);
        for(const [x,z] of ring)shapes.push(Math.round(x*1000),Math.round(z*1000));
      }
    }
    cells.push(seen.get(object));
  }
}
assert.equal(seen.size,collisionShapes);
const lookup=packedHeights(cells,shapes);
let tested=0;
function check(x,z){
  assert.equal(lookup(x,z),obstacles.heightAt(x,z),x+','+z);
  tested++;
}
for(const {points,bounds:[x0,x1,z0,z1]} of seen.keys()){
  check(...points[0]);check((x0+x1)/2,(z0+z1)/2);
  check(x0-.001,z0);check(x1,z1+.001);
}
const header={version:1,source:manifest.url,farBodies,collisionShapes,farTriangles,
  cells:append(Int32Array.from(cells)),shapes:append(Int32Array.from(shapes)),
  regions:[...regions].map(([id,{geometry:g}])=>({
    id,positions:append(g.attributes.position.array),colors:append(g.attributes.color.array),
    indices:append(g.index.array),short:g.index.array instanceof Uint16Array,
    sphere:[...g.boundingSphere.center.toArray(),g.boundingSphere.radius],
  })),
  tiles:manifest.tiles.map(tile=>{
    const {batch,from,end,bodies}=ranges.get(tile.id);
    return [[...regions].find(([,b])=>b===batch)[0],from,end,bodies,append(tile.floorAndRoof)];
  }),size};
let json=JSON.stringify(header);
json=json.padEnd((json.length+3)&~3);
const length=Buffer.alloc(4);
length.writeUInt32LE(json.length);
const packed=gzipSync(encodeCityPacket(Buffer.concat([length,Buffer.from(json),...buffers])),{level:6});
const hash=createHash('sha256').update(packed).digest('hex');
const url='/geo/city-stream/skyline-'+hash.slice(0,12)+'.gz';
write('public'+url,packed);
write('src/streaming/skyline.json',JSON.stringify({source:manifest.url,url})+'\n');
console.log(JSON.stringify({farBodies,collisionShapes,farTriangles,regions:regions.size,tested,bakeMs,size,gzip:packed.length,hash},null,2));
