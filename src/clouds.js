import { directionalWarp, cloudViewGLSL } from './cloud-view.js';
import { aerialGLSL } from './daylight.js';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

import { manualWeather } from './weather-patterns.js';
export { cloudPresets } from './weather-patterns.js';

// A column of the same advected weather field drives the cloud volume, its shadow on
// the island, and the light that enters the air between the observer and the sea.
const weatherField = `
  uniform sampler2D airWeather;
  uniform vec2 airWind, airFlow;
  uniform vec3 airSun;
  uniform float airBase, airHeight, airCover;
  uniform float bankRelief;
  uniform vec2 upperCover; // Middle-level cloud amount and high ice-cloud amount.
  float middleBase(){return max(2700.,airBase+airHeight*mix(1.91,2.12,bankRelief)+180.);}
  float middleDepth(){return 240.+490.*upperCover.x;}
  vec2 middleUV(vec2 xz){return (xz-airWind*1.35)/18400.+vec2(.63,.24);}
  float middleAmount(float field){return smoothstep(.83-.63*upperCover.x,.99-.55*upperCover.x,field)*upperCover.x;}
  vec2 weatherUV(vec2 xz){return (xz-airWind)/28500.+vec2(.30,.41);}
  vec2 bankUV(vec2 uv,vec2 weather){return uv*4.+vec2(.19,-.21)+(weather.gr-.5)*.13;}
  float overcast(){return smoothstep(.66,.94,airCover);}
  float cloudMass(float chart){
    float m=smoothstep(.63-.52*airCover,.94-.46*airCover,chart);
    return mix(m,.70+.30*m,overcast())*smoothstep(0.,.15,airCover);
  }
  float bankBias(float mass){return mix(-225.,48.,mass);}
  // Normalized height of each column. Tall growing cells and low broken banks
  // share the same base; rain fills the spaces between them with a lower shelf.
  float columnScale(float mass,float uplift){
    return mix(.40,1.30,mass)*mix(.68,1.18,uplift);
  }
  float baseOffset(vec2 field){
    return mix((field.g-.5)*.14,dot(field,vec2(.20,.38))-.12,bankRelief);
  }
  float shelfCoverage(float chart){
    return mix(1.,smoothstep(.29,.50,chart),bankRelief);
  }
  vec2 bankLean(float h){return -airFlow*(.0018*h*h);}
  float directSunAt(vec3 world){
    if((airCover<=0. && upperCover.x<=0.) || airSun.y<=-.026 || world.y>=middleBase()+middleDepth()) return 1.;
    float height=max(0.,airBase+.36*airHeight-world.y);
    vec2 uv=weatherUV(world.xz+airSun.xz*height/max(.065,airSun.y));
    vec2 field=texture2D(airWeather,uv).rg;
    if(bankRelief>.99){
      height=max(0.,airBase+airHeight*(baseOffset(field)+.32*columnScale(cloudMass(field.r),field.g))-world.y);
      uv=weatherUV(world.xz+airSun.xz*height/max(.065,airSun.y));
      field=texture2D(airWeather,uv).rg;
    }
    float mass=cloudMass(field.r);
    float column=(texture2D(airWeather,bankUV(uv,field)+bankLean(.4)).a*(255./127.)-128./127.-.5)*840.+bankBias(mass);
    // Broader penumbrae under a high deck and at grazing solar angles.
    float penumbra=clamp(height*.036/max(.25,airSun.y),22.,155.);
    float shade=max(.93*overcast()*shelfCoverage(field.r),smoothstep(-44.-penumbra,143.+penumbra,column)*smoothstep(.0,.21,mass));
    float base=airBase+airHeight*baseOffset(field);
    shade*=1.-smoothstep(base,base+airHeight*(.18+columnScale(mass,field.g)),world.y);
    float sunlight=smoothstep(-.026,.066,airSun.y);
    float upper=0.;
    if(upperCover.x>.02){
      float delta=middleBase()+.5*middleDepth()-world.y;
      vec2 at=middleUV(world.xz+airSun.xz*max(0.,delta)/max(.065,airSun.y));
      upper=.46*middleAmount(texture2D(airWeather,at).r)*smoothstep(-.5*middleDepth(),.5*middleDepth(),delta);
    }
    return (1.-shade*sunlight)*(1.-upper*sunlight);
  }`;

export { weatherField as cloudShadowGLSL };

const nearRanges = 'const vec4 nearMetres=vec4(25.,95.,270.,720.);';
const cloudLookup = `
  uniform mat3 lastFrame;
  uniform vec3 eyeTravel, lastTravel, lastFocus;
  uniform sampler2D lastLight, lastDepth;
  uniform float historyMix;
  vec4 sampleRadiance(sampler2D atlas,vec2 uv){
    // atan wraps at one turn. A raw derivative there selects the coarsest mip.
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=round(dx.x); dy.x-=round(dy.x);
    return textureGrad(atlas,uv,dx,dy);
  }
  vec2 previousUV(vec3 ray){
    vec2 uv=directionUV(warpAround(ray,lastFocus,focusWarp),lastFrame);
    float mean=max(65.,exp2(texture2D(lastDepth,uv).b*16.)-1.);
    return directionUV(warpAround(normalize(ray+lastTravel/mean),lastFocus,focusWarp),lastFrame);
  }
  vec2 cloudUV(vec3 ray){
    vec2 uv=airUV(ray);
    float mean=max(65.,exp2(texture2D(cloudDepth,uv).b*16.)-1.);
    return airUV(normalize(ray+eyeTravel/mean));
  }`;

const iceDepthM = 360;
const volumeFragment = `
precision highp float;
precision highp sampler3D;
in vec2 at;
layout(location=0) out vec4 lightLayer;
layout(location=1) out vec4 depthLayer;
layout(location=2) out vec4 nearLayer;
#define texture2D texture
${weatherField}
${directionalWarp}
${nearRanges}
uniform sampler3D airShape, airBanks;
uniform vec3 eye, lunar;
uniform float lunarIllumination;
uniform float airMist, airRain, airNight, clockSeconds;
const float PI=3.14159265;
// R is a signed distance in metres to the bank's lobes. The vertical bounds
// also make light probes outside the altitude band sample clear air.
float hullAt(vec3 q,float bias,float sheetTop,float lod){
  float bank=(textureLod(airBanks,q,lod).r-.5)*840.+bias;
  float h=(q.y*1440.-140.)/1100.;
  float stratus=min(h+.02,sheetTop-h)*950.;
  return min(max(bank,stratus),min(q.y,1.-q.y)*1440.);
}
float lightDensity(vec3 q,float bias,float sheetTop,float lod){
  return smoothstep(-36.,88.,hullAt(q,bias,sheetTop,lod));
}
// An elevated cloud sees the sun a little longer than the sea. Local
// horizon dip is approximately sqrt(2h/R). Fade over the last part of
// the optical path so low banks enter twilight before the high veil.
float solarVisibility(float height){
  return smoothstep(-.004,.029,airSun.y+sqrt(max(height,0.)*(2./6371000.)));
}
float surfaceDetail(vec3 p,float lod,float crown){
  vec2 curl=textureLod(airShape,p,lod).rg;
  float fine=textureLod(airShape,p*3.81+vec3(.39,clockSeconds*.00011,.62),lod+.35).g;
  return (curl.r-.5)*mix(130.,174.,crown)+(curl.g-.5)*87.+(fine-.5)*mix(48.,64.,crown);
}
void main(){
  float az=(at.x-.5)*2.*PI, el=(at.y-.5)*PI;
  vec3 ray=warpDirection(cloudFrame*vec3(cos(el)*sin(az),sin(el),-cos(el)*cos(az)),-focusWarp);
  float dy=abs(ray.y)>.0001?ray.y:(ray.y<0.?-.0001:.0001);
  float lowTop=airBase+mix(1.91,2.12,bankRelief)*airHeight;
  float r0=(airBase-mix(.29,.50,bankRelief)*airHeight-eye.y)/dy, r1=(lowTop-eye.y)/dy;
  float start=max(0.,min(r0,r1)), end=airCover>0.?min(34000.,max(r0,r1)):0.;
  float toward=max(0.,dot(ray,airSun)), day=smoothstep(-.19,-.003,airSun.y);
  float gold=(1.-smoothstep(.025,.375,airSun.y))*(1.-airNight);
  vec3 solar=mix(vec3(1.65,1.51,1.33),vec3(2.05,.8,.245),gold)*day*(1.-.73*airRain);
  vec3 ambient=mix(vec3(.227,.35,.579),vec3(.261,.215,.345),gold);
  ambient=mix(ambient,vec3(.024,.036,.068),airNight);
  vec3 key=normalize(mix(airSun,lunar,smoothstep(.35,.95,airNight)));
  vec3 moonColor=vec3(.085,.113,.165)*lunarIllumination*airNight*smoothstep(-.03,.30,lunar.y);
  float twilight=day*(1.-smoothstep(-.037,.041,airSun.y));
  ambient=mix(ambient,vec3(.145,.167,.268),twilight);
  vec3 sunColor=solar*solarVisibility(airBase+.45*airHeight)+moonColor;
  vec3 midSun=solar*solarVisibility(middleBase()+.5*middleDepth())+moonColor;
  float rim=.83*pow(max(0.,dot(ray,key)),12.);
  vec3 airColor=mix(mix(vec3(.534,.695,.867),vec3(.752,.442,.31),gold),vec3(.038,.048,.074),airNight);
  airColor=mix(airColor,vec3(.254,.194,.287),twilight);
  float wet=overcast(), trans=1., front=60000., opacity=0., weightedDist=0.;
  vec4 nearTau=vec4(0.);
  vec3 sum=vec3(0.);
  // Anchor samples on concentric shells. Steps grow geometrically with
  // range. Crossing a gap cannot change the phase on the next sunlit face.
  float stepM=24.*STEP_SCALE, growth=.018*STEP_SCALE;
  float increment=log(1.+growth);
  float shell=floor(log(1.+growth*start/stepM)/increment);
  float t=stepM*(exp(increment*shell)-1.)/growth;
  for(int i=0;i<VIEW_STEPS;i++){
    if(t>=end || trans<.004)break;
    float spacing=stepM+growth*t;
    // Deriving stride from the ray's far intersection would move samples
    // between adjacent elevations, producing stripes along the horizon.
    float stride=min(spacing,end-t);
    float dist=t+.5*stride;
    vec3 p=eye+ray*dist;
    vec2 uv=weatherUV(p.xz);
    vec2 weather=textureLod(airWeather,uv,max(0.,log2(stride/110.))).rg;
    float mass=cloudMass(weather.r);
    if(mass<.003){
      float skip=floor(log(1.+270.*growth/spacing)/increment);
      t+=max(stride,spacing*(exp(skip*increment)-1.)/growth);
      continue;
    }
    float thickness=airHeight*columnScale(mass,weather.g)*mix(1.,.80,bankRelief);
    float h=(p.y-airBase-airHeight*baseOffset(weather))/thickness;
    vec2 bank=bankUV(uv,weather)+bankLean(clamp(h,0.,1.25));
    vec3 q=vec3(bank.x,(h*1100.+140.)/1440.,bank.y);
    float bias=bankBias(mass), sheetTop=.38+.19*weather.g-1.65*(1.-wet);
    sheetTop-=.92*(1.-shelfCoverage(weather.r));
    float lod=max(0.,log2(max(1.,stride/76.)));
    float hull=hullAt(q,bias,sheetTop,lod);
    if(hull< -179.){
      float empty=.78*(-hull-124.)*clamp(thickness/1100.,.54,1.);
      float skip=floor(log(1.+empty*growth/spacing)/increment);
      t+=max(stride,spacing*(exp(skip*increment)-1.)/growth);
      continue;
    }
    // Rising condensate advects through the bank, including its vertical density gradient.
    vec3 turbulence=(p-vec3(airWind.x,airBase+clockSeconds*.65,airWind.y))*.00061;
    float crown=smoothstep(.08,.85,h)*(1.-.6*wet);
    float detail=surfaceDetail(turbulence,lod,crown);
    float edge=hull+detail;
    // A long grazing step covers a wider piece of a distant cloud boundary.
    float edgeWidth=clamp((stride-64.)*.33,0.,101.);
    float d=smoothstep(-27.-edgeWidth,69.+edgeWidth,edge)*smoothstep(0.,.18,mass);
    if(d>.001){
      vec3 lightStep=key*vec3(1./7125.,1100./(1440.*thickness),1./7125.);
      // Probe the advected billows as well as their large-scale hull.
      // A sample on the bright side of a small lobe sees a different
      // thickness than one on the other side, even deep inside a bank.
      vec2 sunCurl=textureLod(airShape,turbulence+key*.03355,lod).rg-.5;
      float sunDetail=dot(sunCurl,vec2(mix(130.,174.,crown),87.));
      float sunEdge=hullAt(q+lightStep*55.,bias,sheetTop,lod)
                   +mix(detail,sunDetail,.77);
      float s1=smoothstep(-26.,73.,sunEdge);
      float s2=lightDensity(q+lightStep*165.,bias,sheetTop,lod);
      float s3=lightDensity(q+lightStep*390.,bias,sheetTop,lod+.45);
      float s4=lightDensity(q+lightStep*810.,bias,sheetTop,lod+1.);
      float tau=(23.*d+83.*s1+167.*s2+321.*s3+210.*s4)*.0106;
      float facing=smoothstep(-.39,.89,(edge-sunEdge)/55.);
      float direct=exp(-tau)*(.20+1.13*facing), bounce=exp(-.315*tau);
      float heightLight=smoothstep(-.04,.91,h);
      // Forward-scattered light is strongest along optically thin, sun-facing margins.
      float fringe=rim*(1.-d)*(.62+.43*facing);
      // The vertical optical path controls the diffuse light that reaches
      // the underside. The denser central shelf receives less blue sky
      // than its broken margins, even with no direct solar illumination.
      vec3 skyStep=vec3(0.,175.*1100./(1440.*thickness),0.);
      float ceiling=lightDensity(q+skyStep,bias,sheetTop,lod+.42);
      float underlight=(1.-heightLight)*clamp(.52+detail*.008,.0,1.);
      float skyFill=mix(.48,1.04,heightLight)*(.95+.17*bounce-.31*ceiling)+.16*underlight;
      vec3 lit=ambient*skyFill+sunColor*(direct*(1.11+rim)+(.13+.165*heightLight+fringe)*bounce);
      float path=1.-exp(-dist*(.000034+.000073*airMist));
      lit=mix(lit,airColor,min(.88,path+.14*smoothstep(7400.,25000.,dist)));
      float extinction=d*(.0075+.007*mass+.004*airRain)*(1.-smoothstep(15500.,32000.,dist));
      extinction*=mix(1.,.32+.68*mass,smoothstep(5000.,19000.,dist));
      extinction*=1.-smoothstep(.90,1.,float(i)/float(VIEW_STEPS));
      float scatter=1.-exp(-extinction*stride);
      if(front>59000. && trans*(1.-scatter)<.97)
        front=t+clamp(log(trans/.97)/max(extinction,.000001),0.,stride);
      float weight=trans*scatter*(1.-.44*smoothstep(15500.,34000.,dist));
      if(t<nearMetres.w)nearTau+=extinction*clamp(nearMetres-t,0.,stride);
      sum+=weight*lit;
      weightedDist+=weight*dist;
      opacity+=weight;
      trans*=1.-scatter;
    }
    t+=stride;
  }
  // A separate broken mid-level deck. Integrate its bounded 3-D density
  // from the near face; reverse the layer order when descending from above.
  float mb=middleBase(), mh=middleDepth();
  float ma=(mb-eye.y)/dy, mz=(mb+mh-eye.y)/dy;
  float m0=max(0.,min(ma,mz)), m1=min(30000.,max(ma,mz));
  bool midFirst=eye.y>=mb;
  if(upperCover.x>.02 && m1>m0 && (midFirst || trans>.01)){
    float mt=1., md=0.; vec3 ml=vec3(0.);
    for(int j=0;j<7;j++){
      float left=mix(m0,m1,float(j)/7.), right=mix(m0,m1,float(j+1)/7.), along=.5*(left+right);
      vec3 point=eye+ray*along;
      vec2 muv=middleUV(point.xz);
      vec2 chart=textureLod(airWeather,muv,1.).rg;
      float level=(point.y-mb)/mh;
      level=mix(level,(level-.23*chart.g)/(.43+.33*chart.r),bankRelief);
      float lod=clamp(log2(max(1.,(right-left)/105.)),.5,2.6);
      float amount=middleAmount(chart.r);
      if(amount<=.001 || level<=0. || level>=1.)continue;
      // Advect the billows with the middle deck. A second scale erodes the
      // fringe in world space, fading out as the ray steps get longer.
      vec3 cell=vec3(muv.x*3.,level,muv.y*3.);
      float bank=textureLod(airBanks,cell,lod).r;
      vec3 eddy=vec3(muv.x*15.,point.y*.0012-clockSeconds*.00036,muv.y*15.);
      vec2 curl=textureLod(airShape,eddy,lod).rg-.5;
      float detail=dot(curl,vec2(.47,.22))*(1.-smoothstep(1.,2.6,lod));
      float height=level+detail*.46;
      float profile=smoothstep(0.,.18,level)*(1.-smoothstep(.78,1.,level));
      float body=smoothstep(.32,.64,bank+.12*chart.g+detail);
      float sigma=.0040*amount*profile*body*(1.-smoothstep(15000.,30000.,along));
      if(sigma<.000001)continue;
      // Probe toward the active light. A thin rim can see the sun while
      // the lower face under an adjacent lobe receives mostly sky light.
      vec3 probe=cell+key*vec3(135.*3./18400.,135./mh,135.*3./18400.);
      float cover=textureLod(airBanks,probe,lod+.35).r;
      float shade=smoothstep(.27,.63,cover+.12*chart.g)*smoothstep(0.,.22,probe.y)
                *(1.-smoothstep(.74,1.,probe.y));
      float w=mt*(1.-exp(-sigma*(right-left)));
      float direct=(.39+.32*height+.21*rim)*exp(-1.7*shade);
      ml+=w*(ambient*(.51+.43*height)+midSun*direct);
      md+=w*along; mt-=w;
      if(w>.015)front=min(front,along);
      nearTau+=sigma*clamp(nearMetres-left,0.,right-left);
    }
    float before=midFirst?1.:trans, behind=midFirst?mt:1.;
    sum=sum*behind+ml*before;
    weightedDist=weightedDist*behind+md*before;
    opacity=opacity*behind+(1.-mt)*before;trans*=mt;
  }
  // The high cloud is a shallow volume, not a sheet at one elevation.
  // Wind shear stretches the filaments, and a camera can enter or exit
  // either side of the band without a sudden change in opacity.
  float iceBase=max(4600.,mb+mh+800.);
  const float iceDepth=${iceDepthM}.;
  float ia=(iceBase-eye.y)/dy, iz=(iceBase+iceDepth-eye.y)/dy;
  float i0=max(0.,min(ia,iz)), i1=min(52000.,max(ia,iz));
  bool iceFirst=eye.y>=iceBase;
  if(upperCover.y>0. && i1>i0 && (trans>.012 || iceFirst)){
    float it=1., id=0.;
    const vec2 axis=vec2(.93633,-.35112);
    float stepIce=(i1-i0)*.25;
    for(int j=0;j<4;j++){
      float left=i0+stepIce*float(j), along=left+.5*stepIce;
      vec3 p=eye+ray*along;
      float h=(p.y-iceBase)/iceDepth;
      vec2 world=p.xz-airWind*1.6;
      vec2 local=vec2(dot(world,axis),dot(world,vec2(-axis.y,axis.x)));
      vec2 chart=textureLod(airWeather,world/24700.+vec2(.38,.17),1.).rg;
      vec2 warp=chart-.5;
      vec3 q=vec3(local.x/10900.+warp.y*.22-.05*h,.34+warp.x*.32+.07*h,local.y/3400.+warp.x*.46);
      float lod=clamp(log2(max(1.,stepIce/160.)),0.,3.5);
      vec2 filament=textureLod(airShape,q,lod).rg;
      // Thin, wind-stretched streaks interrupt the broad veil overhead.
      vec3 strand=q*vec3(1.85,1.35,3.6)+vec3(.13,0.,filament.g*.18);
      float fine=textureLod(airShape,strand,lod+.4).g-.5;
      float fibre=smoothstep(.30,.70,filament.r+.25*(filament.g-.5)+.35*fine);
      float veil=smoothstep(.27,.68,chart.r)*smoothstep(0.,.3,h)*(1.-smoothstep(.7,1.,h));
      float sigma=.00068*upperCover.y*veil*fibre*(1.-smoothstep(18000.,52000.,along));
      float w=it*(1.-exp(-sigma*stepIce));
      id+=w*along; it-=w;
      if(w>.008)front=min(front,along);
      nearTau+=sigma*clamp(nearMetres-left,0.,stepIce);
    }
    vec3 iceLight=mix(mix(vec3(.68,.79,.91),vec3(1.05,.68,.50),gold),vec3(.041,.058,.091),airNight);
    iceLight=mix(iceLight,vec3(.241,.194,.281),twilight*(1.-solarVisibility(iceBase)));
    float before=iceFirst?1.:trans, behind=iceFirst?it:1.;
    sum=sum*behind+iceLight*(1.-it)*before;
    opacity=opacity*behind+(1.-it)*before;
    weightedDist=weightedDist*behind+id*before;
  }
  // Integrate sunlit marine haze underneath gaps. Sun direction and cloud shadows
  // are evaluated in metres, so rays stay anchored as the pilot turns their head.
  float shafts=0.;
  if(day>.01 && airSun.y>-.024 && airCover>.10 && eye.y<airBase+100.){
    float limit=ray.y>.01?min(19000.,max(0.,(airBase-eye.y)/dy)):19000.;
    if(ray.y<-.001)limit=min(limit,max(0.,-eye.y/dy));
    for(int i=0;i<12;i++){
      float along=(float(i)+.5)/12.;
      shafts+=directSunAt(eye+ray*along*limit)*(.82+.36*(1.-along));
    }
    float patches=max(0.,shafts/12.-.29);
    shafts=patches*(1.-exp(-limit*.000136))*(.17+.83*pow(toward,6.))
          *smoothstep(.09,.31,airCover)*(1.-smoothstep(.74,.97,airCover))
          *smoothstep(-.024,.075,airSun.y)*(1.-.60*airMist)*(.22+.30*gold);
  }
  float depth=opacity>.001?weightedDist/opacity:60000.;
  if(front>59000.)front=depth;
  lightLayer=vec4(sum/3.,opacity);
  depthLayer=vec4(log2(1.+front)/16.,shafts,log2(1.+depth)/16.,1.);
  nearLayer=min(nearTau/8.,1.);
}`;

async function cloudBytes(file, size) {
  const response = await fetch('/art/' + file);
  if (!response.ok) throw new Error('云层纹理加载失败');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length !== size) throw new Error('云层纹理大小有误');
  return bytes;
}

async function cloudNoise() {
  const width = 160, levels = 48;
  const [weather, bytes, bankData] = await Promise.all([
    new THREE.TextureLoader().loadAsync('/art/cloud-weather.webp'),
    cloudBytes('cloud-shape.rg8', 64 ** 3 * 2),
    cloudBytes('cloud-banks.r8', width * width * levels),
  ]);
  const shape = new THREE.Data3DTexture(bytes, 64, 64, 64);
  shape.format = THREE.RGFormat;
  shape.wrapT = THREE.RepeatWrapping;
  const banks = new THREE.Data3DTexture(bankData, width, levels, width);
  banks.format = THREE.RedFormat;
  for (const texture of [shape, banks]) {
    texture.wrapS = texture.wrapR = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
  }
  weather.wrapS = weather.wrapT = THREE.RepeatWrapping;
  return { shape, banks, weather };
}

export async function createClouds(scene, renderer, signal) {
  const { shape, banks, weather } = await cloudNoise();
  signal?.throwIfAborted();
  const compact = matchMedia('(pointer:coarse)').matches || navigator.hardwareConcurrency <= 4;
  const field = {
    airWeather: { value: weather },
    airWind: { value: new THREE.Vector2() },
    airFlow: { value: new THREE.Vector2() },
    upperCover: { value: new THREE.Vector2() },
    airSun: { value: new THREE.Vector3() },
    airBase: { value: 840 },
    airHeight: { value: 1250 },
    airCover: { value: 0.37 },
    airMist: { value: 0 },
    bankRelief: { value: .30 },
  };
  const panorama = new THREE.WebGLRenderTarget(compact ? 576 : 832, compact ? 224 : 320, {
    count: 3,
    type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  // Waves can project many cloud texels into a single water pixel at grazing angles.
  panorama.textures[0].generateMipmaps = true;
  panorama.textures[0].minFilter = THREE.LinearMipmapLinearFilter;
  // Readers retain two completed captures while the third receives staggered strips.
  const makeCapture = target => ({
    target, frame: new THREE.Matrix3(), eye: new THREE.Vector3(), focus: new THREE.Vector3(), wind: new THREE.Vector2(), time: -Infinity,
  });
  const captures = [panorama, panorama.clone(), panorama.clone()].map(makeCapture);
  let [current, history, next] = captures;
  const strips = compact ? 3 : 4;
  // Refresh all directions on a move, with extra angular density around the gaze.
  const motionTarget = panorama.clone();
  motionTarget.setSize(compact ? 320 : 480, compact ? 132 : 192);
  const motion = makeCapture(motionTarget);
  // Spend more of the existing atlas on the centre of the field of view.
  // The reconstruction and mirror both use the same angular transform.
  const stillWarp = .704, motionWarp = .758;
  let previousWarp=motionWarp;
  const previousEye = new THREE.Vector3(), previousDirection = new THREE.Vector3();
  let recovering = false;
  const view = {
    eyeRotation: { value: new THREE.Matrix3() },
    inverseProjection: { value: new THREE.Matrix4() },
    cloudFrame: { value: new THREE.Matrix3() },
    stormStrike: { value: new THREE.Vector4(0,0,0,0) },
    cloudLight: { value: panorama.textures[0] },
    cloudDepth: { value: panorama.textures[1] },
    cloudEye: { value: new THREE.Vector3() },
    cloudFocus: { value: new THREE.Vector3(0, 0, -1) }, focusWarp: { value: stillWarp },
  };
  const uniforms = {
    airWeather: field.airWeather,
    upperCover: { value: new THREE.Vector2() },
    airWind: {value:new THREE.Vector2()}, airFlow: {value:new THREE.Vector2()}, airSun: {value:new THREE.Vector3()},
    airCover: {value:0}, airBase: {value:0}, airHeight: {value:0},
    bankRelief: {value:.30},
    eye: {value:new THREE.Vector3()},
    cloudFrame: { value: new THREE.Matrix3() },
    cloudFocus: {value:new THREE.Vector3()}, focusWarp: {value:stillWarp},
    airShape: { value: shape },
    airBanks: { value: banks },
    lunar: { value: new THREE.Vector3() },
    lunarIllumination: { value: 1 },
    airMist: { value: 0 },
    airRain: { value: 0 },
    airNight: { value: 0 },
    clockSeconds: { value: 0 },
  };
  const cameraUniforms = {
    lastFrame: { value: new THREE.Matrix3() },
    eyeTravel: { value: new THREE.Vector3() },
    lastTravel: { value: new THREE.Vector3() }, lastFocus: { value: new THREE.Vector3() },
    lastLight: {value:panorama.textures[0]}, lastDepth: {value:panorama.textures[1]},
    historyMix: {value:1},
  };
  const march = new FullScreenQuad(
    new THREE.RawShaderMaterial({
      name: '海上云层体积采样',
      glslVersion: THREE.GLSL3,
      uniforms,
      defines: { VIEW_STEPS: compact ? 76 : 110, STEP_SCALE: compact ? '1.45' : '1.0' },
      vertexShader:
        'precision highp float;in vec3 position;in vec2 uv;out vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: volumeFragment,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    })
  );
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      name: '海上层云与积云',
      transparent: true,
      depthTest: true,
      depthWrite: false,
      uniforms: { ...view, ...cameraUniforms },
      vertexShader: `uniform mat4 inverseProjection;varying vec3 localRay;
      void main(){localRay=(inverseProjection*vec4(position.xy,1.,1.)).xyz;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:
        cloudViewGLSL + cloudLookup +
        `
      uniform mat3 eyeRotation;uniform mat4 projectionMatrix;varying vec3 localRay;
      void main(){
        vec3 v=normalize(localRay),d=eyeRotation*v;vec2 uv=cloudUV(d);
        vec4 cloud=sampleRadiance(cloudLight,uv);
        float front=max(42.,exp2(texture2D(cloudDepth,uv).r*16.)-1.-dot(eyeTravel,d));
        float invDistance=cloud.a/front;
        if(historyMix<1.){
          vec2 old=previousUV(d);
          vec4 first=sampleRadiance(lastLight,old);
          float oldFront=max(42.,exp2(texture2D(lastDepth,old).r*16.)-1.-dot(lastTravel,d));
          invDistance=mix(first.a/oldFront,invDistance,historyMix);
          cloud=mix(first,cloud,historyMix);
        }
        if(cloud.a<.002)discard;
        vec4 clip=projectionMatrix*vec4(v*(cloud.a/max(1e-9,invDistance)),1.);
        gl_FragDepth=clamp(.5+.5*clip.z/clip.w,0.,.9999998);
        gl_FragColor=vec4(3.*cloud.rgb/max(cloud.a,.002)+stormGlow(cameraPosition,d),cloud.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
  );
  screen.frustumCulled = false;
  screen.renderOrder = -900;
  scene.add(screen);
  // When flying through cloud, a wingtip and a distant hill on adjacent pixels
  // see different lengths of cloud. Integrate only up to the scene depth there.
  const composite = new FullScreenQuad(new THREE.ShaderMaterial({
    name: '穿云能见度',
    uniforms: {
      ...view, ...cameraUniforms,
      nearOptical: { value: panorama.textures[2] }, lastOptical: {value:panorama.textures[2]},
      sceneColor: { value: null }, sceneDepth: { value: null },
    },
    depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: cloudViewGLSL + cloudLookup + nearRanges + `
      uniform sampler2D nearOptical,lastOptical,sceneColor,sceneDepth;
      uniform mat3 eyeRotation;uniform mat4 inverseProjection;varying vec2 at;
      float opticalTo(vec4 tau,float distanceM){
        vec4 starts=vec4(0.,nearMetres.xyz);
        return dot(tau-vec4(0.,tau.xyz),clamp((distanceM-starts)/(nearMetres-starts),0.,1.));
      }
      vec4 cloudAlong(sampler2D lightMap,sampler2D depthMap,sampler2D nearMap,vec2 uv,float shift,float dist,bool sky){
        vec4 cloud=sampleRadiance(lightMap,uv);
        if(sky || cloud.a<.002)return cloud;
        vec4 tau=texture2D(nearMap,uv)*8.;
        vec2 depths=exp2(texture2D(depthMap,uv).rb*16.)-1.;
        float optical=max(0.,opticalTo(tau,dist+shift)-opticalTo(tau,shift));
        float beyond=max(nearMetres.w,depths.x);
        float farPart=smoothstep(beyond,beyond+max(30.,2.*(depths.y-depths.x)),dist+shift);
        float alpha=mix(min(cloud.a,1.-exp(-optical)),cloud.a,farPart);
        return cloud*(alpha/cloud.a);
      }
      void main(){
        float z=texture2D(sceneDepth,at).r;
        vec4 hit=inverseProjection*vec4(at*2.-1.,z*2.-1.,1.);
        vec3 ray=eyeRotation*normalize(hit.xyz);
        float dist=length(hit.xyz)/max(.000001,hit.w);
        vec4 cloud=cloudAlong(cloudLight,cloudDepth,nearOptical,cloudUV(ray),dot(eyeTravel,ray),dist,z>=1.);
        if(historyMix<1.) cloud=mix(cloudAlong(lastLight,lastDepth,lastOptical,previousUV(ray),dot(lastTravel,ray),dist,z>=1.),cloud,historyMix);
        vec3 color=texture2D(sceneColor,at).rgb*(1.-cloud.a)+3.*cloud.rgb+cloud.a*stormGlow(cloudEye+eyeTravel,ray);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  function compositeScene(frame) {
    composite.material.uniforms.sceneColor.value = frame.texture;
    composite.material.uniforms.sceneDepth.value = frame.depthTexture;
    composite.render(renderer);
  }
  const direction = new THREE.Vector3();
  // Both the sky and its water reflections can read this texture immediately,
  // even when a selection changes during a partially written capture.
  const clearAtlas = new THREE.DataTexture(new Uint8Array(4),1,1);
  clearAtlas.needsUpdate=true;
  let previousSource, previouslyEmpty=false;
  let inLayer = false, strip = 0, hasHistory = false, previousTime = -1;
  function update(dt, camera, state, sun, moon, night, airliner) {
    camera.updateMatrixWorld();
    view.eyeRotation.value.setFromMatrix4(camera.matrixWorld);
    view.inverseProjection.value.copy(camera.projectionMatrixInverse);
    camera.getWorldDirection(direction);
    if (state.time < previousTime) field.airWind.value.set(0, 0);
    const flow=field.airFlow.value;
    flow.set(Number.isFinite(state.cloudWindX) ? state.cloudWindX : 6.5+2*state.wind.x,
      Number.isFinite(state.cloudWindZ) ? state.cloudWindZ : -2.2+2.1*state.wind.z);
    field.airWind.value.addScaledVector(flow,dt);
    const preset=manualWeather[state.mode];
    const forecast=state.mode==='live' && state.weatherSnapshot?.weather;
    // Both natural and live lack a manual preset. The forecast object is
    // immutable and can change with no elapsed simulation time.
    const source = forecast || state.mode;
    const sourceChanged = source !== previousSource;
    previousSource = source;
    const relief=field.bankRelief.value=preset?.lowCloud != null || forecast ? 1 : .30;
    field.airMist.value=state.mist;
    field.airCover.value = state.lowCloud ?? state.cloud;
    field.upperCover.value.set(state.midCloud ?? (forecast ? .42*state.cloud : .09+.33*state.cloud),
      state.highCloud ?? (forecast ? .55*state.cloud : .23+.49*state.cloud));
    if(forecast?.cloud===0){
      field.airCover.value=0;
      field.upperCover.value.set(0,0);
    }
    // The arrival descends through this deck before the passenger windows face the city.
    const fairArrival = airliner ? 1 - THREE.MathUtils.smoothstep(Math.max(state.rain, state.mist), .22, .85) : 0;
    field.airBase.value = Number.isFinite(state.cloudBaseM) ? Math.max(0,state.cloudBaseM) :
      850 - 370 * state.rain - 105 * state.mist + 1100 * fairArrival;
    field.airHeight.value = Number.isFinite(state.cloudThicknessM) ? Math.max(30,state.cloudThicknessM) :
      1230 + 400 * state.cloud - 550 * fairArrival;
    const lowBottom=field.airBase.value-(.29+.21*relief)*field.airHeight.value;
    const lowTop=field.airBase.value+(1.91+.21*relief)*field.airHeight.value;
    inLayer = field.airCover.value>0 && camera.position.y > lowBottom - 80 && camera.position.y < lowTop + 80;
    const middleBase = Math.max(2700, lowTop + 180);
    const middleTop = middleBase + 240 + 490 * field.upperCover.value.x;
    inLayer ||= field.upperCover.value.x > .02 && camera.position.y > middleBase - 80 && camera.position.y < middleTop + 80;
    const iceBase = Math.max(4600, middleTop + 800);
    inLayer ||= field.upperCover.value.y > 0 && camera.position.y > iceBase - 80 && camera.position.y < iceBase + iceDepthM + 80;
    field.airSun.value.copy(sun);
    screen.visible=field.airCover.value>0 || field.upperCover.value.x>0 || field.upperCover.value.y>0;
    if(!screen.visible){
      previouslyEmpty=true; inLayer=false;
      view.cloudLight.value=view.cloudDepth.value=clearAtlas;
      cameraUniforms.historyMix.value=1;
      cameraUniforms.lastLight.value=cameraUniforms.lastDepth.value=clearAtlas;
      composite.material.uniforms.nearOptical.value=composite.material.uniforms.lastOptical.value=clearAtlas;
      strip=0; recovering=hasHistory=false; previousTime=state.time;
      previousEye.copy(camera.position); previousDirection.copy(direction);
      return;
    }
    const clearance = Math.max(0, field.airBase.value - camera.position.y,
      camera.position.y - lowTop);
    // Test parallax accumulated over both atlas generations. Far clouds can
    // tolerate more world travel than a nearby marine bank.
    const depthScale = Math.max(650, clearance + 350);
    const focalPixels = .5 * (renderer.domElement?.height || 450) * camera.projectionMatrix.elements[5];
    const projectedTravel = camera.position.distanceTo(previousEye) * (2 * strips) * focalPixels / depthScale;
    // The poles of a focused capture lie acos(warp) from the gaze.
    // Reserve three degrees above and below the projected viewport, also
    // for portrait zooms. Changing warp invalidates both atlas histories.
    const projection=camera.projectionMatrix.elements;
    const halfAngle=Math.atan2(1+Math.abs(projection[9]),projection[5]);
    const warp=Math.min(motionWarp, Math.max(0,Math.cos(halfAngle+Math.PI/60)));
    const reframed=warp!==previousWarp;
    previousWarp=warp;
    const moving = previousTime >= 0 && (reframed || projectedTravel > 8 || previousDirection.dot(direction) < .95106);
    previousEye.copy(camera.position);
    previousDirection.copy(direction);
    const cut = reframed || previouslyEmpty || sourceChanged || !Number.isFinite(current.time) || state.time < previousTime ||
      Math.abs(state.minute - (current.minute ?? state.minute)) > 3 ||
      Math.abs(state.cloud - (current.cover ?? state.cloud)) > .14 ||
      Math.abs(field.airBase.value - (current.base ?? field.airBase.value)) > 200 ||
      (!recovering && (camera.position.distanceToSquared(current.eye) > 420 ** 2 || current.focus.dot(direction) < .45));
    previouslyEmpty=false;
    previousTime = state.time;
    const changed = camera.position.distanceToSquared(current.eye) > 1 || current.focus.dot(direction) < .999;
    if (moving || recovering || cut || strip || state.time > current.time || changed) {
      const capture = moving ? motion : next;
      if (moving || cut || strip === 0) {
        capture.eye.copy(camera.position); capture.focus.copy(direction); capture.wind.copy(field.airWind.value);
        capture.time=state.time; capture.minute=state.minute; capture.cover=state.cloud; capture.base=field.airBase.value;
        capture.frame.copy(view.eyeRotation.value);
        uniforms.cloudFrame.value.copy(capture.frame);
        uniforms.focusWarp.value = moving ? warp : Math.min(warp,stillWarp);
        uniforms.eye.value.copy(capture.eye); uniforms.cloudFocus.value.copy(direction);
        uniforms.airFlow.value.copy(flow); uniforms.airWind.value.copy(capture.wind); uniforms.airSun.value.copy(sun);
        uniforms.upperCover.value.copy(field.upperCover.value);
        uniforms.bankRelief.value=relief;
        uniforms.airCover.value=field.airCover.value; uniforms.airBase.value=capture.base;
        uniforms.airHeight.value=field.airHeight.value; uniforms.airNight.value=night;
        uniforms.airRain.value=state.rain; uniforms.airMist.value=state.mist;
        uniforms.clockSeconds.value=state.time; uniforms.lunar.value.copy(moon);
        uniforms.lunarIllumination.value=state.celestial?.moon.illuminatedFraction ?? 1;
      }
      const target=capture.target, saved=renderer.getRenderTarget();
      const full = moving || cut;
      const start=full ? 0 : strip, end=full ? strips : strip+1;
      const width=target.width/strips;
      target.scissor.set(start*width,0,(end-start)*width,target.height);
      target.scissorTest=!full;
      target.textures[0].generateMipmaps=end===strips;
      renderer.setRenderTarget(target);
      march.render(renderer);
      renderer.setRenderTarget(saved);
      strip=end%strips;
      if (moving) {
        recovering = true;
      } else if (!strip) {
        [history,current,next]=[current,next,history];
        hasHistory = !cut && !recovering;
        recovering = false;
      }
    }
    // While rebuilding the first sharp atlas, the last moving view is still
    // newer than both old full-resolution captures.
    const shown = recovering ? motion : current;
    const blend = !recovering && hasHistory;
    const old = blend ? history : shown;
    view.focusWarp.value = recovering ? warp : Math.min(warp,stillWarp);
    view.cloudFrame.value.copy(shown.frame);
    cameraUniforms.lastFrame.value.copy(old.frame);
    view.cloudFocus.value.copy(shown.focus);
    view.cloudLight.value=shown.target.textures[0]; view.cloudDepth.value=shown.target.textures[1];
    composite.material.uniforms.nearOptical.value=shown.target.textures[2];
    cameraUniforms.historyMix.value = blend ? strip / strips : 1;
    cameraUniforms.lastLight.value=old.target.textures[0]; cameraUniforms.lastDepth.value=old.target.textures[1];
    composite.material.uniforms.lastOptical.value=old.target.textures[2]; cameraUniforms.lastFocus.value.copy(old.focus);
    view.cloudEye.value.copy(shown.eye);
    view.cloudEye.value.x+=field.airWind.value.x-shown.wind.x;
    view.cloudEye.value.z+=field.airWind.value.y-shown.wind.y;
    cameraUniforms.eyeTravel.value.subVectors(camera.position,view.cloudEye.value);
    const lastTravel=cameraUniforms.lastTravel.value.subVectors(camera.position,old.eye);
    lastTravel.x-=field.airWind.value.x-old.wind.x; lastTravel.z-=field.airWind.value.y-old.wind.y;
  }
  const shaded=new WeakSet();
  function shadeSurfaces(root) {
    const materials = new Set();
    root.traverse((object) => {
      const mat = object.material;
      if(Array.isArray(mat)){
        for(const m of mat)if(m?.isMeshStandardMaterial || m?.isMeshLambertMaterial)materials.add(m);
      }else if(mat?.isMeshStandardMaterial || mat?.isMeshLambertMaterial)materials.add(mat);
      if (mat?.userData?.cloudFoliage) Object.assign(mat.uniforms, field);
    });
    for (const mat of materials) {
      if(shaded.has(mat))continue;
      shaded.add(mat);
      const compile = mat.onBeforeCompile,
        key = mat.customProgramCacheKey();
      mat.onBeforeCompile = function (shader, r) {
        compile.call(this, shader, r);
        Object.assign(shader.uniforms, field);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 airWorld;')
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
          vec4 atmosphericPoint=vec4(transformed,1.);
          #ifdef USE_INSTANCING
          atmosphericPoint=instanceMatrix*atmosphericPoint;
          #endif
          airWorld=(modelMatrix*atmosphericPoint).xyz;`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 airWorld;\n' + weatherField + aerialGLSL + '\nuniform float airMist;')
          .replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
            float cloudSun=directSunAt(airWorld);
            reflectedLight.directDiffuse*=mix(.16,1.,cloudSun);
            reflectedLight.directSpecular*=mix(.07,1.,cloudSun);`
          )
          .replace('#include <opaque_fragment>', `
            #ifdef USE_FOG
              vec4 layer=coastalAir(airWorld-cameraPosition,airSun,airMist);
              outgoingLight=outgoingLight*layer.a+layer.rgb;
            #endif
            #include <opaque_fragment>`);
      };
      mat.customProgramCacheKey = () => key + '-marine-sun-2';
      mat.needsUpdate = true;
    }
  }
  function invalidate(){
    for(const capture of [...captures,motion]){
      capture.target.dispose();
      capture.time=-Infinity;
    }
    march.material.dispose();
    composite.material.dispose();
    march.dispose();
    composite.dispose();
    recovering=hasHistory=false;
    strip=0;
    previousTime=-1;
  }
  return { field, view, screen, update, shadeSurfaces, compositeScene, invalidate, get inLayer() { return inLayer; } };
}
