import {Texture} from 'three';
import {projectedPixels} from './distance.js';
import shade from './entry-shade.json' with {type:'json'};

// Serialize reads, but don't make a slow frame block the next download.
// Only the live flight loop may install a new layer, one slice per frame.
export function flightDetails(timeoutMs=45000) {
  const jobs=[], ready=[], finished=[], failed=[];
  let current, live=false, firstRequest, maxStepMs=0;
  function fail(job,error) {
    if (++job.failures<2 && !job.install) jobs.push(job);
    else {
      failed.push(job.name);
      console.warn('已保留基础图层',job.name,error);
    }
  }
  function read() {
    if(!live || current || !jobs.length)return;
    const index=jobs.findIndex(job=>!job.wanted || job.wanted());
    if(index<0)return;
    const [job]=jobs.splice(index,1);
    const controller=new AbortController();
    function finish(error,install) {
      if(current?.controller!==controller)return;
      clearInterval(current.timer);
      current=undefined;
      if(error)fail(job,error);
      else {
        job.install=install;
        ready.push(job);
      }
      read();
    }
    // Count opportunities to service I/O. A long GPU stall can hold a
    // completed response behind the main thread for the entire deadline.
    const period=Math.min(1000,timeoutMs);
    let remaining=timeoutMs;
    const timer=setInterval(()=>{
      remaining-=period;
      if(remaining>0)return;
      controller.abort();
      finish(Error('图层读取超时'));
    },period);
    current={job,controller,timer};
    firstRequest??=performance.now();
    Promise.resolve().then(()=>{
      controller.signal.throwIfAborted();
      return job.load(controller.signal);
    }).then(install=>finish(null,install),error=>finish(error));
  }
  return {
    add(name,load,wanted) { jobs.push({name,load,wanted,failures:0}); },
    resume() { live=true; read(); },
    suspend() {
      live=false;
      if (current) {
        clearInterval(current.timer);
        current.controller.abort();
        jobs.unshift(current.job);
        current=undefined;
      }
    },
    advance() {
      if (!live) return;
      read();
      if (!ready.length) return;
      const job=ready[0];
      const start=performance.now();
      try {
        if (job.install() !== false) {
          finished.push(job.name);
          ready.shift();
        }
      } catch(error) { ready.shift(); fail(job,error); }
      maxStepMs=Math.max(maxStepMs,performance.now()-start);
    },
    stats:()=>({firstRequest, maxStepMs, active:current?.job.name, waiting:jobs.map(j=>j.name),
      ready:ready.map(j=>j.name),finished:[...finished],failed:[...failed]}),
  };
}

// Preserve the texture object shared by all compiled materials, including
// the high-altitude city, across a change of dimensions. Decode off the
// drawing path. Only replace a valid fallback once the new image is ready.
function refine(details,name,url,texture,wanted) {
  details.add(name,async signal=>{
    const response=await fetch(url,{signal,priority:'low'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const blob=await response.blob();
    signal.throwIfAborted();
    const objectURL=URL.createObjectURL(blob);
    const image=new Image();
    try {
      image.src=objectURL;
      await image.decode();
    } finally { URL.revokeObjectURL(objectURL); }
    signal.throwIfAborted();
    return ()=>{
      texture.dispose();
      texture.image=image;
      texture.needsUpdate=true;
    };
  },wanted);
  texture.needsUpdate=true;
  return texture;
}

// A one-pixel parcel table selects the shader's existing coarse paving.
// Parcel codes are bit-packed labels, never averaged like contact shade.
export function parcelTexture(details,url,wanted) {
  return refine(details,'parcels',url,new Texture(new ImageData(1,1)),wanted);
}

// The ground shader fades out parcel codes beyond 4.6 m per pixel. Begin
// the read at twice that span, allowing for the island's highest terrain.
export function parcelsInReach(camera,height) {
  return projectedPixels(4.6,camera.position.y-600,camera.getEffectiveFOV(),height)>=.5;
}

export async function entryShade(details) {
  const {size}=shade;
  let image;
  try {
    const response=await fetch(shade.url);
    if(!response.ok)throw Error('HTTP '+response.status);
    let bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes[0]===31 && bytes[1]===139){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    }
    const n=size*size;
    if(bytes.length!==3*n)throw Error('阴影尺寸不符');
    image=new ImageData(size,size);
    const rgba=image.data;
    for(let i=0,k=0;i<n;i++,k+=4){
      rgba[k]=bytes[i];rgba[k+1]=bytes[i+n];rgba[k+2]=bytes[i+2*n];rgba[k+3]=255;
    }
  } catch(error) {
    console.warn('暂用无阴影地面',error);
    image=new ImageData(new Uint8ClampedArray([255,0,0,255]),1,1);
  }
  return refine(details,'shade',shade.source,new Texture(image));
}
