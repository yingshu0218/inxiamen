// Run from the repository root. Each check has a fresh process and its own log.
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {spawn} from 'node:child_process';
import {closeSync, mkdtempSync, openSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build, preview} from 'vite';

const core = ['full-descent','air-observers','page-renderer','launch-progress','flight-details','launch-base','budget','celestial-clock',
  'city-blocks','island-road-network','huandao'];
const http = ['city-block-abort','city-block-http','city-provider-http'];
const regression = [...core,'island-crossings','air-traffic','air-traffic-clearance','airport-flight-motion',
  'aircraft-lights','helicopter','twin-towers','island-highrises','shapowei','xiagang','minzu','dreamliner','public-transport','scene-weather','coastal-light','orbit-cloud-history','gulangyu-neicuoao',
  'jinyuan-street','nanhu-neighborhood','yunhai-trail','xiangan-approach','street-transects',
  'spatial-stream','island-links','residential-roofs','venue-signs','streamed-approach',...http].map(name=>'check-'+name+'.mjs');
regression.push('check-island-residential-profiles.py','check-residential-alleys.py');
const surveys = ['check-gaoqi-approach-buildings.py','check-ordinary-building-surveys.py',
  'check-exhibition-underpass-mesh.mjs'];
const helpers = ['check-huandao-north.mjs','check-wuyuan-paving.mjs'];
// See docs/acceptance/README.md for the paired inputs these checks require.
const external = [
  'check-5484.mjs','check-787-cabin-mix.mjs','check-lane-compatibility.py',
  'check-residential-access.py','check-residential-revision.py',
  'check-residential-road-surfaces.py',
];
const suite=process.argv[2] ?? 'core';
if(!['core','regression','surveys','all'].includes(suite))throw Error('Expected core, regression, surveys or all');
const workers=Number(process.env.CHECK_WORKERS ?? 1);
if(![1,2].includes(workers))throw Error('Set CHECK_WORKERS to 1 or 2');
const files=suite==='core'?core.map(name=>'check-'+name+'.mjs'):suite==='regression'?regression:suite==='surveys'?surveys:
  readdirSync('tools').filter(f=>/^check-.*\.(mjs|py)$/.test(f) && !helpers.includes(f) && !external.includes(f)).sort();
const dir=mkdtempSync(join(tmpdir(),'inxiamen-checks-'));
console.log('Logs:',dir);
const results=[];
let server,origin;
const output=name=>join(dir,name);
async function run(file,args,log=file){
  const fd=openSync(output(log+'.log'),'w');
  try{
    const program=file.endsWith('.py')?'python3':process.execPath;
    return await new Promise((resolve,reject)=>{
      const child=spawn(program,['tools/'+file,...args],{
        stdio:['ignore',fd,fd],timeout:420000,
        env:{...process.env,OPENBLAS_NUM_THREADS:'1',PYTHONDONTWRITEBYTECODE:'1'},
      });
      child.once('error',reject);
      child.once('close',(code,signal)=>resolve({code,signal}));
    });
  } finally {closeSync(fd);}
}
let cityExport;
async function check(file){
  if(surveys.includes(file) && file.endsWith('.py')){
    const gaoqi=file==='check-gaoqi-approach-buildings.py';
    const stage=gaoqi?'gaoqi-survey':'ordinary-surveys';
    const before=output(stage+'.json'),after=output('city.json');
    const script='check-island-footprints.mjs';
    cityExport??=run(script,['--city-block-source='+after],'city-current');
    const current=await cityExport;
    if(current.code!==0)return {...current,failedExport:'city-current'};
    const baseline=await run(script,['--before-'+stage,'--city-block-source='+before],stage);
    if(baseline.code!==0)return {...baseline,failedExport:stage};
    return run(file,[before,after,...(gaoqi
      ? ['--block-manifest','public/geo/city-blocks/manifest.json'] : ['--baked'])]);
  }
  if(file==='check-island-residential-profiles.py'){
    const before=output('before.json'),after=output('after.json'),authored=output('authored.json');
    for(const [stage,args] of [
      ['before',['--before-home-profiles','--service-bodies='+before]],
      ['after',['--service-bodies='+after,'--authored-bodies='+authored]],
    ]){
      const result=await run('check-island-footprints.mjs',args,'profiles-'+stage);
      if(result.code!==0)return {...result,failedExport:stage};
    }
    return run(file,[before,after,'--authored',authored]);
  }
  const inputs={
    'check-coverage.mjs':[output('coverage.json')],
    'check-streamed-approach.mjs':['.',output('approach.json')],
    'check-startup.mjs':[output('startup.json')],
    'check-street-transects.mjs':[dir,server && new URL(origin).port],
  };
  return run(file,http.includes(file.slice(6,-4))?[origin]:inputs[file]??[]);
}
async function worker(queue){
  while(queue.length){
    const file=queue.shift(),start=Date.now();
    const result=await check(file);
    const seconds=(Date.now()-start)/1000;
    results.push({file,...result,seconds});
    console.log(...[result.code===0?'PASS':'FAIL',file,seconds+'s',result.signal,result.failedExport].filter(Boolean));
  }
}
try {
  if(suite!=='core'){
    const config={build:{outDir:output('dist'),emptyOutDir:false},logLevel:'warn'};
    const {output:assets}=await build(config);
    const chunks=new Map(assets.filter(c=>c.type==='chunk').map(c=>[c.fileName,c]));
    const initial=new Set();
    function visit(chunk){
      if(initial.has(chunk))return;
      initial.add(chunk);
      for(const dep of chunk.imports)visit(chunks.get(dep));
    }
    for(const chunk of chunks.values())if(chunk.isEntry)visit(chunk);
    for(const chunk of chunks.values()){
      const modules=Object.keys(chunk.modules).map(id=>id.replaceAll('\\','/'));
      if(initial.has(chunk))for(const id of modules){
        assert(!/\/src\/(architecture-material\.js|parks\/yb\.json)$/.test(id),
          id+' must remain outside the lobby');
      }
      if(modules.some(id=>id.endsWith('/src/straits-glass.js'))){
        assert.equal(chunk.imports.length,0,'Tower dimensions must load without a scene dependency');
      }
    }
    const sizes=[...chunks.values()].map(c=>({file:c.fileName,lobby:initial.has(c),
      bytes:Buffer.byteLength(c.code),gzip:gzipSync(c.code).length}));
    const lobby=sizes.filter(s=>s.lobby).reduce((sum,s)=>sum+s.bytes,0);
    writeFileSync(output('build.json'),JSON.stringify({lobby,sizes},null,2)+'\n');
    console.log('Lobby JS:',lobby,'bytes');
    assert(lobby>0 && lobby<=1_250_000,'lobby JS budget exceeded');
    for(const s of sizes)assert(s.bytes<=500_000,s.file+' exceeds 500 kB');
    server=await preview({...config,preview:{host:'127.0.0.1',port:0,open:false}});
    // A worker can be inside synchronous terrain/mesh construction when
    // the default 5 s idle socket expires. Keep the loopback connection
    // alive across those CPU phases. Request and scene deadlines stay put.
    server.httpServer.keepAliveTimeout=120_000;
    origin='http://127.0.0.1:'+server.httpServer.address().port;
  }
  const queue=[...files];
  await Promise.all(Array.from({length:workers},()=>worker(queue)));
  if(suite!=='core')await worker(['audit-mainland-roads.mjs']);
} finally {
  if(server)await server.close();
  writeFileSync(output('summary.json'),JSON.stringify({suite,results,
    ...(suite==='all'?{helpers,external}:{})},null,2)+'\n');
}
const failed=results.filter(r=>r.code!==0);
console.log((results.length-failed.length)+'/'+results.length,'passed');
if(suite==='all')console.log(helpers.length,'helpers via huandao,',external.length,'require separate inputs');
if(failed.length)process.exitCode=1;
else if(process.env.KEEP_CHECK_ARTIFACTS!=='1'){
  // Only remove reproducible inputs in this run's private directory. Leave
  // reports, logs and any failed or interrupted runs available for review.
  rmSync(output('dist'),{recursive:true,force:true});
  for(const name of ['city.json','gaoqi-survey.json','ordinary-surveys.json']){
    rmSync(output(name),{force:true});
  }
}
