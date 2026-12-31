// Exercise the lighting grid against the independent point-in-polygon lookup
// used by the aircraft, including a courtyard and a higher overlapping wing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {LinearFilter,RedFormat} from 'three';
import {residentialFacades} from '../src/residential-facades.js';
import {litSurface} from '../src/scenery-mesh.js';
import * as terminal from '../src/coast/terminal-surfaces.js';
import {packedHeights} from '../src/streaming/packed-heights.js';
import catalog from '../src/streaming/skyline.json' with {type:'json'};
import {decodePlanes} from '../src/streaming/byte-planes.js';
import {cityRelief,rasterizeHeights,reliefExtent} from '../src/city-relief.js';
import {apron,garden,courtFinish,packetFinish} from '../src/residential/court-finish.js';

// A shared style number also runs the wrong GLSL branch on every face.
const surfaceIds=[...Object.values(litSurface),...Object.values(residentialFacades),apron,garden,
  ...Object.values(terminal).filter(v=>typeof v==='number')];
assert.equal(new Set(surfaceIds).size,surfaceIds.length);
assert(surfaceIds.every(code=>Number.isInteger(code) && code>0 && code<=255));
const {west,north,span,step}=reliefExtent;
const block=(height,...rings)=>{
  const points=rings.flat(), xs=points.map(v=>v[0]), zs=points.map(v=>v[1]);
  return [height*10000,Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs),rings.length,
    ...rings.flatMap(r=>[r.length,...r.flat()])];
};
const square=(x,z,u,v)=>[[x,z],[u,z],[u,v],[x,v]].map(([a,b])=>[(west+6*a)*1000,(north+6*b)*1000]);
const first=block(30,square(-1,-1,10,10),square(2,2,7,7));
const wing=block(60,square(6,6,12,8));
for(const shapes of [[...first,...wing],[...wing,...first]]){
  const f=await rasterizeHeights(shapes,3072);
  for(let z=0;z<14;z++)for(let x=0;x<14;x++){
    const inside=x<10&&z<10&&!(x>=2&&x<7&&z>=2&&z<7);
    const high=x>=6&&x<12&&z>=6&&z<8;
    assert.equal(f[z*3072+x]*step,high?60:inside?30:0);
  }
}

const bytes=Buffer.from(decodePlanes(gunzipSync(readFileSync('public'+catalog.url))));
const saved=Buffer.from(bytes);
const n=bytes.readUInt32LE(0);
const info=JSON.parse(bytes.subarray(4,4+n));
const view=([at,count])=>new Int32Array(bytes.buffer,bytes.byteOffset+n+4+at,count);
const lookup=packedHeights(view(info.cells),view(info.shapes));
const results=[];
for(const mobile of [false,true]){
  const {cityHeights,citySun}=await cityRelief({bytes},mobile);
  const texture=cityHeights.value, {width,height,data}=texture.image;
  assert.equal(width,mobile?2048:3072);assert.equal(height,width);
  assert.equal(texture.flipY,false);assert.equal(texture.format,RedFormat);
  assert.equal(texture.minFilter,LinearFilter);assert.equal(texture.magFilter,LinearFilter);
  assert.equal(citySun.value.y,-1);
  let covered=0,samples=0;
  // Check every texel, including pixel centres exactly on a wall.
  for(let i=0;i<data.length;i++){
    const x=west+(i%width+.5)*span/width;
    const z=north+(Math.floor(i/width)+.5)*span/width;
    const top=lookup(x,z);
    const level=top>0?Math.min(255,Math.max(1,Math.round(top/step))):0;
    assert.equal(data[i],level,x+','+z);
    if(level)covered++;
    samples++;
  }
  assert(covered>samples*.03);
  results.push({mobile,width,metres:span/width,bytes:data.length,samples,covered});
  texture.dispose();
}
assert(bytes.equals(saved));
for(const code of [0,17,22,49])assert.equal(packetFinish(courtFinish(code)),code);
assert.equal(courtFinish(0),garden);assert.equal(courtFinish(22),apron);
console.log(JSON.stringify({distinctSurfaces:surfaceIds.length,collisionShapes:info.collisionShapes,results},null,2));
