import {BufferGeometry,BufferAttribute} from 'three';
import {compactIndexed} from '../src/render-memory.js';
import {phaseSamples} from '../src/render-budget.js';
import assert from 'node:assert/strict';
const frames=phaseSamples();
const renderer={info:{render:{calls:10,triangles:32000}}};
for(let i=0;i<701;i++){
  frames.begin();
  for(const name of ['atmosphere','traffic','stream','lights','submit'])frames.mark(name);
  frames.end(renderer);
}
const stats=frames.read();
assert.equal(stats.n,600);
assert.equal(stats.draw.triangles,32000);
for(const [k,v] of Object.entries(stats.p95))assert(v>=0 && stats.max[k]>=v);
frames.reset();
assert.equal(frames.read().n,0);
let checks=0;
for(let n=0;n<50;n++){
  const g=new BufferGeometry();
  for(const [key,stride] of [['position',3],['nativeShore',1],['normal',3]]){
    const data=Float32Array.from({length:stride*160},(_,i)=>Math.sin(i*.35+n));
    g.setAttribute(key,new BufferAttribute(data,stride));
  }
  g.setIndex([n+9,n+35,n+3,n+1,n+3,n+9]);
  function flattened(){
    return Object.entries(g.attributes).map(([k,a])=>[k,...Array.from(g.index.array,i=>Array.from(a.array.subarray(i*a.itemSize,(i+1)*a.itemSize)))]);
  }
  const before=flattened();
  compactIndexed(g);
  assert.equal(g.attributes.position.count,4);
  assert.deepEqual(flattened(),before);
  checks++;
}
console.log(JSON.stringify({checks,stats},null,2));
