import {readFileSync} from 'node:fs';
import {frameSamples,phaseSamples} from '../src/render-budget.js';
import assert from 'node:assert/strict';

// Exercise the exact production callback. The third column is elapsed time
// after entry into the callback but before renderer submission returns.
const source=readFileSync('src/game.js','utf8');
const body=source.slice(source.indexOf('  function frame(now)'),source.indexOf('  function savePrimaryView'));
const makeFrame=new Function('renderer','render','budget','performance','samples','callbackFrames','stampFrames','phases',`
  let lastTime=0,lastEntry=0,lastSubmit=0,tick=0,paused=false;
  const running=true,diagnostics=true,cabinOnly=false,orbiting=false,rig={free:{active:false}},
    flight=null,inFlyby=()=>false,away=()=>true,onFrame=()=>{};
  ${body}
  return {frame,pause:p=>{paused=p;lastTime=0;}};
`);
function replay(rows){
  let wall=0,cost=0;
  const samples=frameSamples(),callbacks=frameSamples(),stamps=frameSamples();
  const reads=[],phases=phaseSamples(),old=globalThis.performance;
  try{
    globalThis.performance={now:()=>wall};
    const renderer={getPixelRatio:()=>1,info:{render:{calls:1,triangles:2}}};
    const draw=()=>{phases.begin();wall+=cost;phases.mark('submit');phases.end(renderer);};
    const budget={sample:(interval,r)=>{reads.push(interval*1000);return r;}};
    const {frame,pause}=makeFrame(renderer,draw,budget,performance,samples,callbacks,stamps,phases);
    for(const [stamp,entry,ms=0] of rows){
      wall=entry+100;cost=ms;frame(stamp+100);
    }
    const before=samples.read();
    pause(true);pause(false);wall+=3600000;frame(wall);
    assert.deepEqual(samples.read(),before);
    return {frames:before,callbackFrames:callbacks.read(),stampFrames:stamps.read(),
      maxBudgetInterval:Math.max(...reads),longest:phases.read().events.sort((a,b)=>b.delta-a.delta)[0]};
  }finally{globalThis.performance=old;}
}
const probe=replay([[4800,4920,12.9],[4917,8662.5,3903.8]]);
assert.equal(probe.stampFrames.max,117);
assert.equal(probe.longest.callbackLag,3745.5);
assert.ok(Math.abs(probe.frames.max-7633.4)<.001);
assert.equal(probe.maxBudgetInterval,3742.5);
assert.equal(probe.frames.over100,1);
const result={probe};
if(process.argv[2]){
  const rows=JSON.parse(readFileSync(process.argv[2])).ts;
  const reference=replay(rows);
  const elapsed=rows.at(-1)[1]-rows[0][1];
  assert.ok(Math.abs(reference.frames.fps-(rows.length-1)*1000/elapsed)<.001);
  assert.equal(reference.frames.over100,rows.slice(1).filter((r,i)=>r[1]-rows[i][1]>100).length);
  result.reference=reference;
}
console.log(JSON.stringify(result,null,2));
