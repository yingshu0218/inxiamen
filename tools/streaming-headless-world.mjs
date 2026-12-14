import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
export async function openWorld(root, buildScenery = true, terrainOptions) {
  process.chdir(root);
  const esm = name => import(pathToFileURL(resolve(root,'node_modules',name)));
  const [{createServer},three] = await Promise.all([esm('vite/dist/node/index.js'),esm('three/build/three.module.js')]);
  const read = path => readFileSync(resolve(root,path));
  const coastData=execFileSync('python3',['-c','import sys,struct; from PIL import Image; im=Image.open(sys.argv[1]).convert("L"); sys.stdout.buffer.write(struct.pack("<II",*im.size)+im.tobytes())',resolve(root,'public/geo/coast-distance.png')],{maxBuffer:24*1024*1024});
  const restoreTexture=three.TextureLoader.prototype.loadAsync;
  const oldFetch=globalThis.fetch, oldDocument=globalThis.document;
  three.TextureLoader.prototype.loadAsync=async url=>new three.Texture(url==='/geo/coast-distance.png' ? {width:coastData.readUInt32LE(0),height:coastData.readUInt32LE(4),data:coastData.subarray(8)} : {width:1,height:1});
  globalThis.fetch=async url=>new Response(read(`public${url}`));
  const noop=()=>{};
  const gradient={addColorStop:noop};
  globalThis.document={createElement(name){
    if(name!=='canvas')throw Error('No DOM element '+name);
    return {width:1,height:1,getContext(){let source;
      return new Proxy({drawImage(image){source=image;},getImageData(x,y,w,h){
        if(!source?.data)throw Error('Unexpected pixel read');
        const data=new Uint8ClampedArray(w*h*4);
        for(let row=0;row<h;row++)for(let col=0;col<w;col++){
          const off=(Math.min(source.height-1,Math.floor((row+.5)*source.height/h))*source.width+Math.min(source.width-1,Math.floor((col+.5)*source.width/w)));
          data[(row*w+col)*4]=source.data[off];
        }
        return {data};
      },measureText(text){return {width:Array.from(text).length*12};},createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get:(obj,key)=>obj[key]??noop});
    }};
  }};
  const vite=await createServer({root,configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
  const load=path=>vite.ssrLoadModule('/'+path);
  const close=async()=>{three.TextureLoader.prototype.loadAsync=restoreTexture;globalThis.fetch=oldFetch;globalThis.document=oldDocument;await vite.close();};
  try {
    const [{runway},{loadGeography},{createScenery}] = await Promise.all([load('src/route.js'),load('src/geography.js'),load('src/scenery.js')]);
    const scene=new three.Scene(), geo=await loadGeography({capabilities:{getMaxAnisotropy:()=>1}},runway,terrainOptions);
    const scenery=buildScenery ? await createScenery({scene,geo,runway}) : null;
    return {scene,geo,scenery,three,runway,load,close,read};
  } catch (error) { await close();throw error;}
}
