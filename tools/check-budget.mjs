import {resolutionBudget,frameSamples} from '../src/render-budget.js';
import assert from 'node:assert/strict';
const frames=frameSamples(), budget=resolutionBudget(1.65);
let ratio=1.65;
const result=[];
for(const [raw,n] of [[.85,1],[1/60,120],[.8,6],[1/32,250],[1/15,230],[1/60,1200],[1/60,5700]]){
  frames.reset();
  for(let i=0;i<n;i++){ratio=budget.sample(raw,ratio);frames.add(raw);}
  result.push({raw,n,ratio,...frames.read(),...budget.read()});
}
assert.equal(result[1].ratio,1.65);
assert.ok(result[2].ratio<1.65);
assert.equal(result[2].over100,6);
assert.equal(result[3].ratio,1);
assert.equal(result[4].ratio,.85);
assert.ok(result[5].ratio>.85);
assert.equal(result[6].ratio,1.65);
const stalled=resolutionBudget(1.65);
ratio=1.65;
for(let i=0;i<12;i++)ratio=stalled.sample(1.8,ratio);
assert.equal(ratio,.85);
assert.equal(stalled.read().drops,3);
for(let i=0;i<540;i++)ratio=stalled.sample(1/60,ratio);
assert.equal(stalled.read().rises,1);
assert.ok(ratio>.85 && ratio<.92);
const highDpi=[];
for(const pattern of [[.025],[1/60,1/30],[1/30],[.05,1/60,1/60,1/60],[1/60,1/60,1/60,1/30],[1/60]]){
  const b=resolutionBudget(1.65);
  let r=1.245285,elapsed=0;
  const steps=[];
  for(let i=0;elapsed<6;i++){
    const dt=pattern[i%pattern.length];elapsed+=dt;
    const target=b.sample(dt,r);
    if(target!==r)steps.push([elapsed,target]);
    r=target;
  }
  if(pattern.reduce((a,t)=>a+t,0)/pattern.length>.022){
    assert.equal(r,1);
    assert.ok(steps.length<=3 && steps[0][0]<1.11);
  }else assert.equal(b.read().drops,0);
  const low=r;
  for(let i=0;i<3200;i++)r=b.sample(1/60,r);
  assert.equal(r,1.65);
  highDpi.push({pattern,steps,low,recovered:r,...b.read()});
}
const compact=resolutionBudget(1.65),steps=[];
let r=Math.sqrt(2900000/(1920*974));
for(let i=0;i<180;i++){
  const next=compact.sample(1/40,r);
  if(next!==r)steps.push(next);
  r=next;
}
assert.equal(steps.length,2);
assert.equal(r,1);
for(let i=0;i<3600;i++)r=compact.sample(1/60,r);
assert.equal(r,1.65);
console.log(JSON.stringify({result,highDpi,steps,continuous:{ratio,...stalled.read()}},null,2));
