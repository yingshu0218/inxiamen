import {DataTexture, LinearFilter, RedFormat, Vector3} from 'three';

// A local, single-channel height field for lighting. The skyline already
// contains the closed outlines, including voids and unrounded elevations.
// Keep the collision data read-only and independent of tile residency.
export const reliefExtent = {west:-9984, north:-10752, span:18432, step:1.5};

export async function rasterizeHeights(shapes, size) {
  const {west,north,span,step} = reliefExtent;
  const pixels = new Uint8Array(size*size);
  const metres = span/size;
  const x0=west+.5*metres, z0=north+.5*metres;
  // Test against the actual centre after rounding. At a sloping edge
  // keep the same comparisons as packedHeights, even at a shared edge.
  function column(cut){
    const i=Math.floor((cut-x0)/metres);
    return x0+i*metres<cut ? i+1 : i;
  }
  const cuts = [];
  // Interleave conversion with the other world downloads. Yield at polygon
  // boundaries so a dense district cannot monopolise the loading screen.
  let startTime=performance.now(), count=0;
  // Scan half-open horizontal spans through texel centres. Even-odd fill
  // also covers nonconvex courtyards. Overlaps keep the tallest roof.
  for(let at=0; at<shapes.length;){
    if(++count%512===0 && performance.now()-startTime>3){
      if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
      else await new Promise(resolve=>setTimeout(resolve,0));
      startTime=performance.now();
    }
    const value=Math.min(255,Math.max(1,Math.round(shapes[at]*.0001/step)));
    const first=Math.max(0,Math.ceil((shapes[at+3]/1000-z0)/metres));
    const last=Math.min(size,Math.ceil((shapes[at+4]/1000-z0)/metres));
    const rings=shapes[at+5], start=at+6;
    at=start;
    for(let r=0;r<rings;r++)at+=1+shapes[at]*2;
    for(let y=first;y<last;y++){
      const z=z0+y*metres;
      let n=0;
      for(let i=start;i<at;){
        const end=i+1+shapes[i]*2;
        let ax=shapes[end-2]/1000,az=shapes[end-1]/1000;
        for(i++;i<end;i+=2){
          const bx=shapes[i]/1000,bz=shapes[i+1]/1000;
          if((az>z)!==(bz>z)){
            const cut=ax+(bx-ax)*(z-az)/(bz-az);
            let j=n++;
            while(j>0 && cuts[j-1]>cut){cuts[j]=cuts[j-1];j--;}
            cuts[j]=cut;
          }
          ax=bx;az=bz;
        }
      }
      for(let j=0;j<n;j+=2){
        const left=Math.max(0,column(cuts[j]));
        const right=Math.min(size,column(cuts[j+1]));
        for(let i=y*size+left;i<y*size+right;i++)pixels[i]=Math.max(pixels[i],value);
      }
    }
  }
  return pixels;
}

export async function cityRelief({bytes}, mobile, limit=Infinity) {
  const n=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
  const {shapes:[offset,length]}=JSON.parse(new TextDecoder().decode(bytes.subarray(4,n+4)));
  const shapes=new Int32Array(bytes.buffer,bytes.byteOffset+n+4+offset,length);
  const size=Math.min(limit,mobile ? 2048 : 3072);
  const texture=new DataTexture(await rasterizeHeights(shapes,size),size,size,RedFormat);
  texture.minFilter=texture.magFilter=LinearFilter;
  texture.needsUpdate=true;
  return {cityHeights:{value:texture}, citySun:{value:new Vector3(0,-1,0)}};
}

const {west,north,span,step}=reliefExtent;
export const reliefGLSL=`
  uniform sampler2D cityHeights;
  uniform vec3 citySun;
  float roofElevation(vec2 p){
    vec2 st=(p-vec2(${west}.,${north}.))/${span}.;
    vec2 rim=min(st,1.-st);
    float edge=smoothstep(.001,.009,min(rim.x,rim.y));
    return textureLod(cityHeights,st,0.).r*${step*255}*edge;
  }
  // A broad penumbra is deliberate. This field only resolves the masses
  // around a street. It is not the camera depth buffer or a PCF substitute
  // on systems with a real shadow pass.
  float blockShelter(vec3 p){
    float daylight=smoothstep(.055,.23,citySun.y);
    float strength=daylight*(1.-smoothstep(820.,1810.,distance(cameraPosition,p)));
    if(strength<.002)return 0.;
    float hit=0.;
    for(int i=0;i<9;i++){
      float r=float(i);
      float t=8.+r*(6.+1.02*r);
      vec3 q=p+citySun*t;
      float top=roofElevation(q.xz);
      float w=6.+.09*t;
      hit=max(hit,smoothstep(-1.,w,top-q.y)*(1.-smoothstep(65.,149.,t)));
      if(hit>.98)break;
    }
    return hit*strength;
  }
`;

// This sampler replaces the unused shadow sampler on non-PCF terrain.
// Keep the original light direction and only attenuate the direct beam.
export function shadeStreetLevel(shader, uniforms, terrain=false) {
  Object.assign(shader.uniforms,uniforms);
  const point=terrain ? 'vec3(gXZ.x,gElevation,gXZ.y)' : 'scenePos';
  const eligible=terrain ? 'gElevation>0.' : 'streetLevel';
  const prefix=terrain ? '#ifndef USE_SHADOWMAP\n'+reliefGLSL+'\n#endif\n' : reliefGLSL;
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\n'+prefix)
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      #ifndef USE_SHADOWMAP
      if(${eligible}){
        float shade=1.-.79*blockShelter(${point});
        reflectedLight.directDiffuse*=shade;
        reflectedLight.directSpecular*=shade;
      }
      #endif`);
}
