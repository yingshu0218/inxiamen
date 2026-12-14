import {BufferGeometry, Group, Mesh, MeshStandardMaterial, Texture, Vector3} from 'three';
import {releaseBindings, packedNormal, redTexture, surfaceAttribute} from '../src/render-memory.js';
import assert from 'node:assert/strict';
const g=new BufferGeometry(), t=new Texture();
const material=new MeshStandardMaterial({map:t}),scene=new Group();
scene.add(new Mesh(g,material),new Mesh(g,material));
let events=0;
for(const item of [g,material,t])item.addEventListener('dispose',()=>events++);
assert.equal(releaseBindings([scene,scene]),3);
assert.equal(events,3);
assert.equal(scene.children.length,2);
let error=0;
for(let i=0;i<10000;i++){
  const n=new Vector3(Math.sin(i),Math.cos(i),Math.sin(i*.203)).normalize();
  const copy=new Vector3().fromBufferAttribute(packedNormal(n.toArray()),0);
  error=Math.max(error,n.angleTo(copy));
}
assert.ok(error < .00004);
for(const v of [-1,-0,.213,127.5,256,NaN,Infinity,-Infinity,undefined]){
  const a=surfaceAttribute([22,0,49,v]);
  assert(a.array instanceof Float32Array && Object.is(a.getY(1),Math.fround(v)));
}
for(const pending of [true,false]){
  const a=surfaceAttribute([22,0,49,255],pending);
  assert.equal(a.array.constructor,pending?Float32Array:Uint8Array);
  assert.equal(a.getX(0),22);assert.equal(a.getY(1),255);
}
const field=new Uint8Array(4);
const texture=redTexture(field,2,2);
assert.ok(texture.flipY && texture.image.data===field && texture.generateMipmaps);
console.log(JSON.stringify({sharedDisposeEvents:events,maxNormalErrorRadians:error,originalCoastField:true}));
