// Run from the project root. Supply the path to node-web-audio-api/index.js,
// the output directory, and optionally "production" (5365) or "current".
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { join } from 'node:path';

const [, , library, output, revision='baseline'] = process.argv;
const { OfflineAudioContext } = await import(library);
const baselineBundle={port:5324,index:'index-_8jtpk5K.js',game:'game-DDaqnOHx.js',
  hash:'2029011f3b561625e86e1833944f7293b85416bc25fdb8e3e65eb56117d2a705',
  start:'},hm={', end:',jm=[{id:', sound:'Am'};
const productionBundle={port:5365,index:'index-BZXQFV_Z.js',game:'game-gxYXJHGG.js',
  hash:'ab71a4a71dced7cbff8a2c5af200fdafd17671a5a9523d0b1b8eaf9c9c5765f7',
  start:'},gm={', end:',Bm=[{id:', sound:'zm'};
const bundle=revision==='baseline' ? baselineBundle : revision==='production' ? productionBundle : null;
const origin=bundle && 'http://127.0.0.1:'+bundle.port;
const http=globalThis.fetch;
const sha=x=>createHash('sha256').update(x).digest('hex');
async function fetchResource(url){
  const response=await http(url);
  if(!response.ok)throw new Error('Failed to fetch '+url+' ('+response.status+')');
  return response;
}
const vite=await createServer({configFile:false,logLevel:'error',server:{middlewareMode:true,ws:false,watch:null,hmr:false}});
await mkdir(output,{recursive:true});
try {
  const {AirlinerArrival,arrivalStops}=await vite.ssrLoadModule('/src/airliner-arrival.js');
  let FlightSound;
  const builds={};
  if(bundle){
    const index=await (await fetchResource(origin+'/assets/'+bundle.index)).text();
    if(sha(index)!==bundle.hash)throw new Error(origin+' index does not match the frozen bundle');
    const start=index.indexOf(bundle.start), end=index.indexOf(bundle.end,start);
    if(start<0||end<0)throw new Error('Could not locate production audio graph');
    FlightSound=Function('var '+index.slice(start+2,end)+';return '+bundle.sound)();
    const game=await (await fetchResource(origin+'/assets/'+bundle.game)).arrayBuffer();
    builds[bundle.index]=bundle.hash;
    builds[bundle.game]=sha(Buffer.from(game));
  } else {
    ({FlightSound}=await vite.ssrLoadModule('/src/sound.js'));
  }
  const commonAudio=['pa-descent','pa-city','pa-landing','pa-welcome','pa-welcome-neutral','gulangyu-waves',
    'dimanche-et-fetes','blue-sky-egret','kitto-mata-itsuka'];
  const candidateAudio=[...commonAudio,'pa-landing-short','pa-taxi','xiamenair-boarding','xiamenair-deplaning'];
  const audio = bundle ?
    (revision==='baseline' ? commonAudio : candidateAudio).map(file=>'/audio/'+file+'.mp3') :
    (await readdir('public/audio')).filter(file=>file.endsWith('.mp3')).map(file=>'/audio/'+file);
  const aircraft=['roll','rumble','touchdown','turbine','whine','jet','reverser'].map(file=>'/aircraft/787/sounds/'+file+'.wav');
  const sources=new Map(await Promise.all([...audio,...aircraft].map(async url=>{
    const bytes=bundle ? await (await fetchResource(origin+url)).arrayBuffer() : await readFile('public'+url);
    return [url,Buffer.from(bytes)];
  })));
  const hashes=Object.fromEntries([...sources].map(([url,bytes])=>[url,sha(bytes)]));
  const scenarios=[
    {name:'default',id:'787',rate:1,airline:'xiamenair',seconds:206},
    {name:'final',id:'787-final',rate:1,airline:'xiamenair',seconds:34},
    {name:'default-4x',id:'787',rate:4,airline:'xiamenair',seconds:72},
    {name:'final-4x',id:'787-final',rate:4,airline:'xiamenair',seconds:58},
    {name:'late-audio',id:'787-taxi',rate:4,airline:'xiamenair',seconds:111,late:true},
    {name:'non-xiamen',id:'787-taxi',rate:4,airline:'china-southern',seconds:47},
    {name:'manual-short',id:'787-final',rate:1,airline:'xiamenair',seconds:52,music:'gulangyu-waves'},
    ...(revision==='baseline' ? [] : [
      {name:'boarding-option',id:'787',rate:1,airline:'xiamenair',seconds:52,music:'xiamenair-boarding'},
      {name:'long-landing',id:'787-harbor',rate:1,airline:'xiamenair',seconds:91},
      {name:'observe-return',id:'787',rate:4,airline:'xiamenair',seconds:68,observe:true},
    ]),
    {name:'full-4x',id:'787-full',rate:4,airline:'xiamenair',seconds:221},
    {name:'controls',id:'787',rate:1,airline:'xiamenair',seconds:35,controls:true},
  ];
  const sampleRate=24000;
  for(const spec of scenarios){
    const events=[], running=[], report=[];
    const offline=new OfflineAudioContext(2,sampleRate*spec.seconds,sampleRate);
    const buffers=new Map(await Promise.all([...sources].map(async ([url,b])=>[url,await offline.decodeAudioData(Uint8Array.from(b).buffer)])));
    const ids=new Map([...buffers].map(([url,b])=>[b,url]));
    const tagged=new WeakMap();
    globalThis.fetch=async (url,options)=>{
      const buffer=buffers.get(url);
      if(!buffer)throw new Error('Unknown asset '+url);
      const token=new ArrayBuffer(0);tagged.set(token,buffer);
      return {ok:!options?.signal?.aborted,arrayBuffer:async()=>token};
    };
    let t=0;
    function context(){
      return new Proxy(offline,{get(target,key){
        if(key==='currentTime')return t;
        if(key==='state')return 'running';
        if(key==='resume')return async()=>{};
        if(key==='decodeAudioData')return async token=>tagged.get(token);
        if(key==='createGain')return ()=>{const gain=target.createGain();gain.disconnect=()=>{};return gain;};
        if(key==='createBufferSource')return ()=>{
          const node=target.createBufferSource(), start=node.start.bind(node), stop=node.stop.bind(node);
          const rec={node,finished:false}; running.push(rec);
          node.start=(at=0,offset=0)=>{
            rec.id=ids.get(node.buffer)??'generated';
            rec.start=at;
            rec.end=node.loop?Infinity:at+(node.buffer.duration-offset)/node.playbackRate.value;
            rec.offset=offset; rec.loop=node.loop;
            start(at,offset);
          };
          node.stop=at=>{rec.explicitStop=true;rec.end=at;return stop(at);};
          node.disconnect=()=>{};
          return node;
        };
        const value=Reflect.get(target,key,target);
        return typeof value==='function'?value.bind(target):value;
      }});
    }
    globalThis.window={ AudioContext:function(){return context();} };
    const f=new AirlinerArrival(5.36);f.spawnAt(arrivalStops.find(row=>row.id===spec.id).distance);
    f.playback=spec.rate;f.airline=spec.airline;
    const sound=new FlightSound();
    if(spec.music)sound.chooseMusic(spec.music);
    sound.resetFlight(true,f);
    if(!spec.late)sound.unlock();
    const weather={rain:0,minute:14*60+44,day:{localDate:'2026-12-01'}};
    await new Promise(resolve=>setImmediate(resolve));
    let last='';
    for(let i=0;i<spec.seconds*10;i++){
      t=i/10;
      for(const row of running){
        if(!row.finished&&row.end<=t){
          row.finished=true;row.node.onended?.();
        }
      }
      const paused=spec.controls&&i>=60&&i<100;
      if(spec.controls&&i===60)sound.quiet();
      if(spec.controls&&i===160){
        if(revision==='baseline')sound.replaySpeech(f.cabinStage,f.airline);
        else sound.replaySpeech(f);
      }
      if(spec.controls&&[210,230].includes(i))sound.toggle();
      if(spec.controls&&i===270)sound.setVolume(.25);
      if(spec.controls&&i===300)sound.setSpeech(false);
      const detached=(spec.controls&&i>=310&&i<330)||(spec.observe&&i>=30&&i<90);
      if((spec.controls&&i===310)||(spec.observe&&i===30))sound.quiet({leaveCabin:true});
      if(spec.late && f.arrived && !sound.ctx)sound.unlock();
      if(!paused&&!detached)sound.update(f,weather,'chase');
      await new Promise(resolve=>setImmediate(resolve));
      const state=[f.cabinStage,f.phase,sound.cabinCaption,sound.musicLevel].join('/');
      if(last!==state){report.push({t,stage:f.cabinStage,phase:f.phase,caption:sound.cabinCaption,duckTarget:sound.musicLevel});last=state;}
      if(!paused)for(let step=0;step<6;step++)f.update(1/60);
    }
    for(const {id,start,offset,end,loop,explicitStop} of running)if(id?.startsWith('/audio/'))
      events.push({id,start,offset,end:Number.isFinite(end)?end:null,loop,explicitStop:!!explicitStop});
    const rendered=await offline.startRendering();
    const data=new Float32Array(rendered.length*2);
    for(let c=0;c<2;c++)rendered.getChannelData(c).forEach((value,i)=>{data[i*2+c]=value;});
    const wav=join(output,spec.name+'.wav');
    execFileSync('ffmpeg',['-y','-loglevel','error','-f','f32le','-ar',String(sampleRate),'-ac','2','-i','-','-c:a','pcm_f32le',wav],
      {input:Buffer.from(data.buffer)});
    await writeFile(join(output,spec.name+'.json'),JSON.stringify({spec,events,report,hashes,builds},null,2));
  }
}finally {
  globalThis.fetch=http;
  await vite.close();
}
