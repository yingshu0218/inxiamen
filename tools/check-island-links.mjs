// Optional output is the actual permanent link footprint for the parcel audit.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {Group, MeshBasicMaterial} from 'three';
import {islandStreetFloors} from '../src/streaming/island-street-floors.js';
import {decodePlanes} from '../src/streaming/byte-planes.js';
import {encodeCityPacket} from './encode-city-packet.mjs';
import links from '../src/streaming/island-links.json' with {type:'json'};
import {islandLinkFaces} from '../src/streaming/island-links.js';
import {airportBend,buildGaoqiRoad} from '../src/gaoqi-portals.js';
import {LampBatch,ObstacleIndex} from '../src/scenery-mesh.js';
import {pavementHeightAt} from '../src/road-pavement.js';
import {roadVegetationMask} from '../src/mainland-street-surface.js';

const manifest=JSON.parse(readFileSync('public/geo/street-stream/manifest.json'));
const src=readFileSync('src/streaming/streets.js','utf8');
const file=src.match(/lanes-[a-f0-9]{12}\.gz/)[0];
const packed=readFileSync('public/geo/street-stream/'+file);
assert(file.includes(createHash('sha256').update(packed).digest('hex').slice(0,12)));
const raw=gunzipSync(packed), group=new Group();
const unpacked=Buffer.from(decodePlanes(raw));
assert.equal(decodePlanes(unpacked),unpacked);
assert.deepEqual(encodeCityPacket(unpacked),raw);
assert.deepEqual(decodePlanes(Buffer.concat([Buffer.alloc(1),raw]).subarray(1)),new Uint8Array(unpacked));
const material=new MeshBasicMaterial();
assert.throws(()=>islandStreetFloors(raw,{...manifest,mask:null},group,material));
const setLevel=islandStreetFloors(raw,manifest,group,material);
const tiles=new Map(manifest.tiles.map(t=>[t.id,t]));
const seen=new Set();
let total=0,partial=0;
for(const m of group.children){
  const id=m.name.split(' ').at(-1);
  assert(!seen.has(id) && tiles.has(id));
  seen.add(id);
  const tile=tiles.get(id),g=m.geometry, n=g.index.count;
  assert(n>0 && n%3===0 && m.visible);
  assert.equal(g.attributes.position.count,g.attributes.surfaceData.count);
  assert(Math.max(...g.index.array)<g.attributes.position.count);
  setLevel(tile,'mid');
  const missing=g.drawRange.count;
  assert(missing<=n && missing%3===0);
  for(const [level,count] of [['near',0],['far',n],['mid',missing],['near',0],['mid',missing],['far',n]]){
    setLevel(tile,level);
    assert.equal(m.visible,count!==0);
    assert.equal(g.drawRange.count,count);
  }
  total+=n/3;
  partial+=missing/3;
  g.dispose();
}
material.dispose();
// Easing the dockyard grade in Shapowei removes 198 near triangles
// (24 also present at mid) from over-subdivided sloping street faces.
assert.deepEqual([seen.size,total,partial],[156,153598,47960]);

// Exercise static and added quad offsets together. Packed arrays are fixed
// size, including when only one of the two seed arrays is non-empty.
const testGeo={onMainland:()=>true,coastDistance:()=>10,waterAt:()=>undefined,roadTerrainAt:()=>0};
const square=x=>[x,0,x,2,x+2,2,x+2,0];
const mask=roadVegetationMask(testGeo,new Float64Array(square(0)));
mask.seed(0,8);
mask.seedCore(new Float64Array(square(10)));
const faces=[], ids=new Set(),centres=[];
let stairFaces=0;
islandLinkFaces(testGeo,(id,corners,kind,uv,rise)=>{
  assert(corners.flat().every(Number.isFinite) && uv.flat().every(Number.isFinite));
  assert([-1,0,1].includes(kind));
  mask.add(corners);
  const points=corners.map(([x,,z])=>[x,z]);
  const center=[0,1].map(j=>points.reduce((a,p)=>a+p[j],0)/4);
  centres.push(center);
  ids.add(id);
  if(rise)stairFaces++;
  faces.push(points);
});
assert(mask.blocks(1,1,0) && mask.blocks(11,1,0) && !mask.blocks(6,1,0));
assert(centres.every(([x,z])=>mask.blocks(x,z,.01)));
assert.equal(ids.size,links.length);
for(const id of ['-4,-1/25/30','5,-6/0/13','-4,4/100/1','4,-2/4/1','-5,0/4/0'])assert(ids.has(id));
// Include the airport loop in the same ground coverage audit. It is part
// of the fixed driving surface, outside the streamed street inventory.
const road=new Group(), barriers=new ObstacleIndex(), paint=new MeshBasicMaterial();
buildGaoqiRoad(road,testGeo,paint,new LampBatch(),barriers);
const bend=[],marks=[],start=faces.length;
airportBend(testGeo,(quad,asphalt,uv)=>{
  const xz=quad.map(([x,,z])=>[x,z]);
  faces.push(xz);
  if(!asphalt)return;
  for(const [x,z] of xz)assert(Math.abs((pavementHeightAt(testGeo,x,z,0)??0)-.39)<.001);
  bend.push(xz);
  marks.push(uv);
});
assert.equal(bend.length,48);
assert.deepEqual(marks[0][0],[1,809.85022]);
assert.equal(marks.at(-1)[2][0],-1);
assert(Math.abs(marks.at(-1)[2][1]-848.40363)<.00001);
assert.equal(faces.length-start,96);
assert.deepEqual(bend[0][1],[1997,-7897]);
assert.deepEqual(bend.at(-1)[3],[2007.375,-7860.625]);
for(let i=2;i<bend.length;i++)assert.deepEqual(bend[i].slice(0,2),bend[i-2].slice(2).reverse());
assert(barriers.heightAt(2024,-7909)>17 && barriers.heightAt(2049,-7917)>14);
assert(barriers.heightAt(2036,-7905)>17); // The covered service lane.
assert.equal(barriers.heightAt(2080,-7776),0);
assert.equal(road.children.length,1);
assert(road.children[0].geometry.attributes.position.array.every(Number.isFinite));
road.children[0].geometry.dispose();
paint.dispose();
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(faces));
console.log({tiles:seen.size,total,partial,links:ids.size,quads:start,airportQuads:faces.length-start,stairFaces});
