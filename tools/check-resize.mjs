import {readFileSync} from 'node:fs';
import {resolutionBudget} from '../src/render-budget.js';
import assert from 'node:assert/strict';
// Exercise the production frame function with a backing store erased on resize.
const source=readFileSync('src/game.js','utf8');
const body=source.slice(source.indexOf('  function frame(now)'),source.indexOf('  function savePrimaryView'));
const makeFrame=new Function('renderer','render','budget','rig','performance',`
  let lastTime=0,lastEntry=0,tick=0;
  const running=true,paused=false,diagnostics=false,cabinOnly=false,orbiting=false,
    flight=null,inFlyby=()=>false,away=()=>true,onFrame=()=>{};
  ${body}
  return frame;
`);
const budget=resolutionBudget(1.65);
let ratio=1.65,visible=false,now=1,frames=0;
const renderer={getPixelRatio:()=>ratio,setPixelRatio:r=>{visible=false;ratio=r;}};
const frame=makeFrame(renderer,()=>{visible=true;},budget,{free:{active:false}},{now:()=>now});
for(const [n,dt] of [[15,560],[120,92],[3500,16.66667]]){
  for(let i=0;i<n;i++){
    frame(now+=dt);frames++;
    assert(visible,'Canvas cleared after draw at frame '+frames);
  }
}
assert(budget.read().rises>0 && budget.read().drops>0);
console.log(JSON.stringify({frames,ratio,...budget.read()},null,2));
