import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {setImmediate as drain} from 'node:timers/promises';
import {Group,MeshBasicMaterial,PerspectiveCamera} from 'three';
import {flightDetails,entryShade,parcelTexture,parcelsInReach} from '../src/streaming/flight-details.js';
import {streamStreetFloors} from '../src/streaming/island-street-floors.js';
import shade from '../src/streaming/entry-shade.json' with {type:'json'};

// The HUD handoff is a real barrier. Abort an in-flight request, and let
// its stale callback arrive only after a fresh request has started.
const pool=flightDetails(), installed=[], reads=[];
const one=Promise.withResolvers();
pool.add('one',async signal=>{
  reads.push(signal);
  if(reads.length===1)await one.promise;
  return ()=>installed.push(signal);
});
pool.add('two',async signal=>{reads.push(signal);return ()=>installed.push(signal);});
pool.advance();
await drain();
assert.equal(reads.length,0);
pool.resume();
pool.resume();
await drain();
assert.equal(reads.length,1);
pool.suspend();
pool.resume();
one.resolve();
await drain();
assert.equal(reads.length,3);
assert(reads[0].aborted);
assert.equal(installed.length,0);
pool.advance();
assert.deepEqual(installed,[reads[1]]);
pool.suspend();
pool.advance();
assert.equal(installed.length,1);
pool.resume();
pool.advance();
assert.deepEqual(installed,reads.slice(1));
assert.deepEqual(pool.stats().finished,['one','two']);

// A slow or failed detail may not block the other layers. Retry at the
// back of the queue, at most once, then keep the working base layer.
const wait=flightDetails(20), order=[], resumed=Promise.withResolvers();
let firstSignal, attempts=0;
wait.add('slow',async signal=>{
  order.push('slow');
  if(!attempts++){
    firstSignal=signal;
    await new Promise(()=>{});
  }
  resumed.resolve();
  return ()=>{};
});
wait.add('fast',async()=>{order.push('fast');return ()=>{};});
wait.resume();
await resumed.promise;
await drain();
assert(firstSignal.aborted);
assert.deepEqual(order,['slow','fast','slow']);
wait.advance();wait.advance();
assert.deepEqual(wait.stats().finished,['fast','slow']);

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const packed=readFileSync('public'+shade.url), raw=gunzipSync(packed);
assert.equal(hash(readFileSync('public'+shade.source)),shade.sha256);
assert(shade.url.includes(hash(packed).slice(0,12)));
assert.equal(raw.length,3*shade.size**2);
assert(packed.length<1000000);
const images=flightDetails(), requests=[];
globalThis.ImageData=class {
  constructor(width,height){
    this.width=width;this.height=height;this.data=new Uint8ClampedArray(width*height*4);
  }
};
globalThis.Image=class {
  async decode(){assert(this.src.startsWith('blob:'));this.decoded=true;}
};
const read=async path=>{
  requests.push(path);
  return new Response(path===shade.url ? packed : new Uint8Array([1]));
};
globalThis.fetch=read;
const camera=new PerspectiveCamera(55,16/9);
camera.position.y=5200;
const wantPlots=()=>parcelsInReach(camera,320);
assert(!wantPlots());
assert(parcelsInReach(camera,1440));
camera.zoom=4;
assert(wantPlots());
camera.zoom=1;
const plots=parcelTexture(images,'plots',wantPlots), shadow=await entryShade(images);
assert.deepEqual(requests,[shade.url]);
assert.equal(plots.image.width,1);
assert.equal(shadow.image.width,shade.size);
for(let i=0;i<shade.size**2;i+=67) {
  for(let c=0;c<3;c++)assert.equal(shadow.image.data[4*i+c],raw[i+c*shade.size**2]);
  assert.equal(shadow.image.data[4*i+3],255);
}
const releases=[];
for(const t of [shadow,plots])t.addEventListener('dispose',()=>releases.push(t));
images.resume();
for(let i=0;i<100&&images.stats().ready.length<1;i++)await drain();
assert.deepEqual(requests,[shade.url,shade.source]);
assert.deepEqual(images.stats().waiting,['parcels']);
camera.position.y=800;
assert(wantPlots());
assert.equal(releases.length,0);
images.advance();
await drain();
assert.deepEqual(requests,[shade.url,shade.source,'plots']);
assert(shadow.image.decoded && !plots.image.decoded);
images.advance();
assert(plots.image.decoded);
assert.deepEqual(releases,[shadow,plots]);
assert.deepEqual(images.stats().finished,['shade','parcels']);

// A street may attach, be replaced or return to far before its fallback
// arrives. Check the states both before and between incremental uploads.
const base='public/geo/street-stream/', manifest=JSON.parse(readFileSync(base+'manifest.json'));
const file=readFileSync('src/streaming/streets.js','utf8').match(/lanes-[a-f0-9]{12}\.gz/)[0];
const lanes=flightDetails(),group=new Group(),material=new MeshBasicMaterial();
const setLevel=streamStreetFloors(lanes,async()=>gunzipSync(readFileSync(base+file)),manifest,group,material);
for(const tile of manifest.tiles)setLevel(tile,'near');
assert(!group.children.length);
lanes.resume();
await drain();
lanes.advance();
assert(group.children.length>0 && group.children.length<=12 && group.children.every(m=>!m.visible));
for(const tile of manifest.tiles)setLevel(tile,'mid');
let slices=1;
while(!lanes.stats().finished.length){
  const count=group.children.length;
  lanes.advance();
  assert(group.children.length>count && group.children.length<=count+12);
  assert(++slices<=156);
}
assert.equal(group.children.length,156);
const faces=()=>group.children.reduce((sum,m)=>sum+(m.visible?m.geometry.drawRange.count/3:0),0);
assert.equal(faces(),47960);
for(const tile of manifest.tiles)setLevel(tile,'far');
assert.equal(faces(),153598);
for(const child of group.children)child.geometry.dispose();
material.dispose();
console.log({requests,order,slices,tiles:group.children.length,triangles:faces(),stepMs:lanes.stats().maxStepMs});
