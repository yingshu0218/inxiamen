import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {pageRenderer} from '../src/page-renderer.js';
const cases=[];
function run(order){
  const canvas=new EventTarget();
  const context={lost:false,losses:0,restores:0,released:0};
  let active=true,release=0,restore=0;
  const lifecycle=pageRenderer(canvas,context,{
    release(){assert(active);active=false;release++;return 212;},
    restore(){assert(!active && !context.lost && !context.cached);active=true;restore++;},
  });
  const loss=()=>assert(!canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  const recovery=()=>canvas.dispatchEvent(new Event('webglcontextrestored'));
  for(const key of order){
    ({L:loss,R:recovery,F:lifecycle.freeze,T:lifecycle.thaw})[key]();
    assert.equal(active,!(context.cached||context.lost));
  }
  lifecycle.dispose();lifecycle.dispose();
  assert(canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  recovery();lifecycle.thaw();
  assert(!active);
  assert.equal(restore,release-1);
  assert.equal(context.released,212);
  cases.push({order,release,restore,...context});
}
for(const order of ['FT','LR','FLRT','FLTR','LFRT','LFTR','LFLFTRTR','FFTT','FL','L','F','RLRT','FTLRFT'])run(order);
const code=read('src/main.js','utf8');
const listeners=code.slice(code.indexOf("window.addEventListener('pagehide'"),code.indexOf('const viewKey ='));
const wire=new Function('window','game','starting','inFlight','syncPause','stopSceneWeather',`
  let loadingGame=Promise.resolve(game),mapWeatherService;
  ${listeners}
  return ()=>[game,loadingGame];
`);
const routes=[];
for(const [persisted,starting,active] of [[true,false,true],[true,true,false],[true,false,false],[false,false,false],[false,false,true]]){
  const win=new EventTarget(),calls=[];
  const game={dispose:()=>calls.push('dispose'),freezePage:()=>calls.push('freeze'),thawPage:()=>calls.push('thaw')};
  const get=wire(win,game,starting,active,()=>calls.push('pause'),()=>calls.push('weather'));
  for(const key of ['pagehide','pageshow'])win.dispatchEvent(Object.assign(new Event(key),{persisted}));
  if(persisted && (active||starting)){
    assert(get().every(Boolean));
    assert.deepEqual(calls,active?['freeze','thaw','pause']:['freeze','thaw']);
  }else{
    assert.deepEqual(get(),[null,null]);
    assert.deepEqual(calls,persisted?['dispose']:['dispose','weather']);
  }
  routes.push({persisted,starting,active,calls});
}
console.log(JSON.stringify({cases,routes},null,2));
