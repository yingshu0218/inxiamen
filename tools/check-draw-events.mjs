import assert from 'node:assert/strict';
import {phaseSamples} from '../src/render-budget.js';
const samples=phaseSamples(),old=globalThis.performance;
let now=10;
const renderer={info:{render:{calls:10,triangles:1000}}};
try{
  globalThis.performance={now:()=>now};
  function frame(dt,delay,resize,cpu){
    now+=dt;
    samples.frame(now-delay,dt/1000,1.25,resize?1.13:1.25);
    if(resize){now+=resize;samples.resized();}
    now+=.5;
    samples.begin();
    for(const n of ['atmosphere','traffic','stream','lights'])samples.mark(n);
    now+=cpu;
    samples.mark('submit');samples.end(renderer);
  }
  frame(16,1,0,33);
  frame(448,7,0,8);
  frame(17,1,275,2);
  frame(16,1,0,111);
  const a=samples.read();
  assert.equal(a.events.length,3);
  assert.equal(a.events[0].previous.submit,33);
  assert.equal(a.events[0].afterDraw,448);
  assert.equal(a.events[0].callbackLag,7);
  assert.equal(a.events[1].resize,275);
  assert.equal(a.events[1].beforeRender,.5);
  assert.equal(a.events[2].submit,111);
  for(let i=0;i<720;i++)frame(128,2,0,11);
  const b=samples.read();
  assert.equal(b.events.length,24);
  assert.equal(b.n,600);
  samples.reset();assert.equal(samples.read().events.length,0);
  assert.equal(a.events.length,3);
  samples.frame(now,.13,1,1);
  samples.begin();samples.mark('atmosphere');
  const parts=['air','signs','water','commute','road','emergency','walk','rail','follow'];
  for(const [i,name] of parts.entries()){now+=i+1;samples.trafficPart(name);}
  for(const key of ['traffic','stream','lights','submit'])samples.mark(key);
  samples.end(renderer);
  const c=samples.read();
  assert.equal(c.p95.traffic,45);
  assert.equal(c.events[0].trafficParts.road,5);
  for(const [i,key] of parts.entries())assert.equal(c.longest.trafficParts[key],i+1);
  console.log(JSON.stringify({events:a,traffic:c},null,2));
}finally{globalThis.performance=old;}
