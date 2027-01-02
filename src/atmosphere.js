import { coastalDaylight } from './daylight.js';
import { waterSlopes, seaBandsGLSL } from './sea-surface.js';
import {updateSeaWeather} from './sea-weather.js';
import * as THREE from 'three';
import { snapShadowTarget } from './shadow-placement.js';
import { createShadowRefresh } from './shadow-refresh.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { captureSea, mirrorFootprint } from './mirror-detail.js';
import { clamp, damp } from './flight.js';
import { createClouds, cloudShadowGLSL } from './clouds.js';
import { cloudViewGLSL } from './cloud-view.js';
import { astronomyDay, advanceCelestialClock, sampleCelestialTime } from './celestial-clock.js';
import { clearAirGLSL, skyFillTexture } from './sky-radiance.js';
import { celestialDiscsGLSL } from './celestial-discs.js';
import { lakeGeometry } from './inland-water.js';

import { manualWeather, precipitationAt } from './weather-patterns.js';
import { weatherModes } from './weather-presets.js';
import { createLocalPrecipitation } from './local-precipitation.js';

const weatherRenderFields = ['lowCloud', 'midCloud', 'highCloud',
  'cloudBaseM', 'cloudThicknessM', 'cloudWindX', 'cloudWindZ'];
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export {clockText, lightPresetMinute} from './view-clock.js';
// Keep the existing solar-only query available to scene tools.
export function solarDay(date = new Date()) {
  const day = astronomyDay(date);
  return { ...day, direction(minute, out) {
    return out.copy(sampleCelestialTime(day, minute).sun.direction);
  } };
}

const skyModel = clearAirGLSL + `
uniform vec3 sunDir; uniform vec3 moonDir; uniform float skyTime; uniform float cloudiness; uniform float mist; uniform float night;
uniform float dusk; uniform vec3 mistColor;
const float PI=3.14159265;
float hash21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float cityDome(vec3 d,vec2 center,float radius){
  vec2 offset=center-cameraPosition.xz;float dist=length(offset);
  float toward=dot(d.xz,offset/max(dist,1.));
  float facing=mix(.24,1.,smoothstep(-.36,.91,toward));
  return facing*exp(-dist/(radius*3.))*exp(-max(d.y,0.)*(8.+dist/radius));
}
// Small isotropic cells in direction space keep the stars round straight up.
float starField(vec3 d){
  vec3 p=d*96., cell=floor(p);
  vec3 h=fract(cell*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yxz+33.33);
  vec3 center=.19+.62*fract((h.xxy+h.yzz)*h.zyx);
  float brightness=fract((h.x+h.z)*h.x);
  float radius=mix(.053,.115,smoothstep(.966,1.,brightness));
  vec3 delta=fract(p)-center;
  float pixel=min(.34,length(fwidth(p))*.58);
  float area=radius*radius+pixel*pixel*.20;
  return smoothstep(.88,.998,brightness)*exp(-dot(delta,delta)/area)*(radius*radius/area);
}
vec3 skyRadiance(vec3 d,bool showStars){
  vec3 sky=clearAir(d,sunDir,cloudiness,mist,dusk,night,mistColor);
  if(night>.001){
    float city=min(1.3,cityDome(d,vec2(-3500.,1900.),3900.)+.65*cityDome(d,vec2(-10900.,-3200.),3600.));
    float mask=clamp(.52*cloudiness+mist*.40,0.,1.);
    mask=mix(mask,.985,smoothstep(.65,.94,cloudiness));
    sky+=vec3(.10,.039,.020)*night*city*(.57+cloudiness);
    if(showStars)sky+=vec3(.72,.84,1.)*night*starField(d)*smoothstep(.035,.39,d.y)
                       *pow(1.-mask,2.)*(1.-.47*min(1.,city));
  }
  return sky;
}`;

// Keep the fragment-depth shader off open water so hardware depth rejection
// still works there. The two indexed meshes tile the same flat water surface.
function splitWaterPlane(geo) {
  const buffers = Array.from({length:2}, () => ({position:[],index:[]}));
  const size=126000, step=size/40, cell=step/8;
  const {xmin,xmax,zmin,zmax}=geo.bounds;
  const coastal=geo.touchesCoast ?? (() => true);
  function quad(x,z,width,edge){
    const {position,index}=buffers[edge ? 1 : 0], n=position.length/3;
    position.push(x,-z,0, x+width,-z,0, x,-z-width,0, x+width,-z-width,0);
    index.push(n,n+2,n+1,n+1,n+2,n+3);
  }
  for(let z=-size/2;z<size/2;z+=step)for(let x=-size/2;x<size/2;x+=step){
    if(x+step<xmin || x>xmax || z+step<zmin || z>zmax || !coastal(x,z,x+step,z+step)){
      quad(x,z,step,false);
      continue;
    }
    for(let j=0;j<8;j++)for(let i=0;i<8;i++){
      const left=x+i*cell, top=z+j*cell;
      quad(left,top,cell,coastal(left,top,left+cell,top+cell));
    }
  }
  return buffers.map(({position,index})=>{
    const mesh=new THREE.BufferGeometry();
    mesh.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
    mesh.setIndex(index);
    return mesh;
  });
}

export async function prepareAtmosphere(scene, renderer, signal) {
  const clouds = await createClouds(scene, renderer, signal);
  signal?.throwIfAborted();
  const fill = skyFillTexture();
  // Generate before any material binds samplers. Lazy PMREM would run a
  // nested draw inside the first terrain draw, leaving its three slots in use.
  let environment;
  function refreshEnvironment(){
    const generator = new THREE.PMREMGenerator(renderer);
    try {
      environment = generator.fromEquirectangular(fill);
      scene.environment = environment.texture;
    } finally { generator.dispose(); }
  }
  refreshEnvironment();
  const releaseEnvironment = () => environment?.dispose();
  signal?.addEventListener('abort', releaseEnvironment, {once:true});
  return { clouds, refreshEnvironment, releaseEnvironment };
}
export async function createAtmosphere(scene, geo, renderer, assets=prepareAtmosphere(scene,renderer)) {
  const { clouds, refreshEnvironment, releaseEnvironment } = await assets;
  const fog = new THREE.FogExp2(0xb9b4ab, 0.000042);
  scene.fog = fog;
  const uniforms = {
    ...clouds.view,
    sunDir: { value: new THREE.Vector3() },
    moonDir: { value: new THREE.Vector3() },
    discRadii: { value: new THREE.Vector2() },
    lunarLightDirection: { value: new THREE.Vector3() },
    horizonSin: { value: 0 },
    moonIllumination: { value: 1 },
    skyTime: { value: 0 },
    cloudiness: { value: 0.36 },
    mist: { value: 0.12 },
    night: { value: 0 },
    dusk: { value: 0 },
    mistColor: { value: new THREE.Color() },
  };
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      name: '海天散射',
      depthWrite: false,
      depthTest: false,
      uniforms,
      vertexShader:
        `uniform mat3 eyeRotation; uniform mat4 inverseProjection; varying vec3 d;
        void main(){
          d=eyeRotation*(inverseProjection*vec4(position.xy,1.,1.)).xyz;
          gl_Position=vec4(position.xy,1.,1.);
        }`,
      fragmentShader:
        skyModel + cloudViewGLSL + celestialDiscsGLSL +
        `varying vec3 d;void main(){
    vec3 ray=normalize(d);
    float shafts=texture2D(cloudDepth,airUV(ray)).g;
    gl_FragColor=vec4(skyRadiance(ray,true)+stormGlow(cameraPosition,ray)+celestialRadiance(ray)+airBeamColor(sunDir)*shafts,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);
  const { xmin, xmax, zmin, zmax } = geo.bounds;
  const waterUniforms = {
    ...uniforms,
    ...clouds.field,
    shoreMap: { value: geo.coastTexture },
    urbanSurface: { value: geo.urbanSurface },
    urbanBounds: { value: geo.urbanBounds },
    chartBounds: { value: new THREE.Vector4(xmin, zmin, xmax - xmin, zmax - zmin) },
    waveDrift: {value:new THREE.Vector2()},
    bridgeGain: {value:1},
    cityReflection: {value:1},
    rough: { value: 0.5 },
    fogDensity: { value: 0 },
    waves: { value: waterSlopes() },
  };
  const waterSky = `
    vec3 reflectedSky(vec3 point, vec3 ray, float slopeVariance) {
      ray.y=max(.009,ray.y);
      if(cloudiness<=0.)return skyRadiance(ray,false);
      float range=min(46000.,(airBase+airHeight*.32-point.y)/max(.012,ray.y));
      vec3 hit=point+ray*range-cloudEye, look=normalize(hit);
      vec2 uv=airUV(look);
      // Filter the premultiplied cloud radiance and coverage together. The azimuth
      // wraps at one turn, so a derivative across that seam takes the shorter arc.
      vec2 dx=dFdx(uv),dy=dFdy(uv);
      dx.x-=round(dx.x); dy.x-=round(dy.x);
      vec2 size=vec2(textureSize(cloudLight,0));
      float footprint=max(length(dx*size),length(dy*size));
      // Neighbouring pixel centres can agree even when many different wave
      // normals fall inside each pixel. Project their angular spread into the
      // focused cloud panorama, including the grazing water-to-cloud path.
      float warpScale=sqrt(1.-focusWarp*focusWarp)/(1.-focusWarp*dot(look,cloudFocus));
      float cone=min(.20,2.*sqrt(slopeVariance)*range/max(1.,length(hit))/max(.20,ray.y));
      float radius=.60*size.y/PI*warpScale*cone;
      float lod=log2(max(1.,sqrt(footprint*footprint+radius*radius+2.25)));
      vec4 clouds=textureLod(cloudLight,uv,lod);
      return skyRadiance(ray,false)*(1.-clouds.a)+3.*clouds.rgb+stormGlow(point,ray);
    }`;
  const smallScreen = matchMedia('(pointer:coarse)').matches;
  const mirrorWidth = smallScreen ? 336 : 640, mirrorHeight = smallScreen ? 240 : 390;
  waterUniforms.mirrorTexel = {value: new THREE.Vector2(1/mirrorWidth,1/mirrorHeight)};
  const [offshoreGeometry, shoreGeometry] = splitWaterPlane(geo);
  const sea = new Reflector(offshoreGeometry, {
    textureWidth: mirrorWidth,
    textureHeight: mirrorHeight,
    multisample: 0,
    clipBias: 0.00008,
    shader: {
      name: '海上天光与倒影',
      uniforms: { tDiffuse: { value: null }, color: { value: null }, textureMatrix: { value: null } },
      vertexShader: `varying vec3 wp;varying vec4 mirrorCoord;uniform mat4 textureMatrix;
    void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;mirrorCoord=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:
        skyModel + cloudViewGLSL + cloudShadowGLSL + waterSky +
        `
    varying vec3 wp; varying vec4 mirrorCoord; uniform float moonIllumination; uniform sampler2D tDiffuse; uniform sampler2D shoreMap; uniform sampler2D waves; uniform vec2 waveDrift; uniform vec4 chartBounds; uniform float rough; uniform float fogDensity;
    uniform sampler2D urbanSurface; uniform vec4 urbanBounds;
    float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);}
    uniform vec2 mirrorTexel; uniform mat4 textureMatrix; uniform float bridgeGain; uniform float cityReflection;
    // Integrate a rough reflection over its footprint. All taps share one slowly
    // advecting swell; a subpixel cable or window keeps its energy when it moves.
    vec4 harborReflection(vec2 uv,vec2 along,float radius,float lod){
      vec2 leg=along*radius;
      return .32*textureLod(tDiffuse,uv,lod)
        +.24*(textureLod(tDiffuse,uv+.42*leg,lod)+textureLod(tDiffuse,uv-.42*leg,lod))
        +.10*(textureLod(tDiffuse,uv+leg,lod+.38)+textureLod(tDiffuse,uv-leg,lod+.38));
    }
    float harborGlint(vec3 source,vec3 n,vec3 viewDir){
      vec3 light=source-wp;float range=length(light);
      vec3 h=normalize(viewDir+light/max(range,1.));
      return pow(max(dot(n,h),0.),115.)/pow(1.+range*.004,1.65);
    }
    void main(){
      vec3 viewDir=normalize(cameraPosition-wp);
      float dist=distance(cameraPosition,wp); vec2 p=wp.xz;
      vec2 cityUV=(p-urbanBounds.xy)/urbanBounds.zw;
      vec4 hydro=vec4(0.,0.,0.,1.);
      if(all(greaterThanEqual(cityUV,vec2(0.)))&&all(lessThanEqual(cityUV,vec2(1.))))
        hydro=texture2D(urbanSurface,vec2(cityUV.x,1.-cityUV.y));
      float waterClass=hydro.g;
      // Let the opaque bank hide the plane: an oblique ray under the bank
      // intersects water at a different XZ than the terrain mask above it.
      if(waterClass>.76)discard;
      vec2 regionUV=(p-chartBounds.xy)/chartBounds.zw;
      float shore=(128.-texture2D(shoreMap,clamp(vec2(regionUV.x,1.-regionUV.y),0.,1.)).r*255.)*2.;
      if(any(lessThan(regionUV,vec2(0.)))||any(greaterThan(regionUV,vec2(1.))))shore=1000.;
      #ifdef COASTAL_WATER
        float shoreFootprint=fwidth(shore);
        if(shore < -32.-min(100.,.5*shoreFootprint) && hydro.a>=.90)discard;
      #else
        if(shore < -32. && hydro.a>=.90)discard;
      #endif
      float sheltered=hydro.a<.90 ? 1. : 0.;
      // The ferry basin is behind a vertical seawall. Swell and breaking surf
      // fade towards the berths, while the exposed side of the strait stays open.
      vec2 quayStart=vec2(-5923.,2195.), quaySpan=vec2(918.,1255.);
      float alongQuay=clamp(dot(p-quayStart,quaySpan)/dot(quaySpan,quaySpan),0.,1.);
      float berthWater=1.-smoothstep(65.,222.,length(p-quayStart-alongQuay*quaySpan));
      // Waves lose energy past the tip of the container terminal. Keep
      // the strait outside the entrance exposed to the regular swell.
      vec2 basin=p-vec2(-5164.,-2173.);
      float station=dot(basin,vec2(.806,-.592));
      float inside=smoothstep(-35.,170.,station)*(1.-smoothstep(1140.,1260.,station));
      float span=abs(dot(basin,vec2(.592,.806)));
      float moorings=inside*(1.-smoothstep(122.,197.,span));
      // The Shapowei fishing basin is screened by the kink at its mouth.
      // Follow the inner fairway and ease back to sea swell before Yanwu.
      vec2 inner=p-vec2(-4400.,4160.);
      vec2 havenAxis=vec2(171.,174.);
      vec2 delta=inner-havenAxis*clamp(dot(inner,havenAxis)/dot(havenAxis,havenAxis),0.,1.);
      float haven=1.-smoothstep(56.,88.,length(delta));
      vec2 inlet=p-vec2(-4443.,4187.);
      haven=max(haven,1.-smoothstep(34.,92.,length(inlet)));
      sheltered=max(max(sheltered,haven),max(.94*berthWater,.96*moorings));
      #ifdef COASTAL_WATER
      // Resolve the shore material against colour from the water beneath it.
      // At altitude a 0.5 m sand lip and the sea can share a depth code. Only
      // the depth of this overlap is separated; wave and reflection rays
      // still use the original water plane, including inside the coastal pixel.
      float coastOverlap=(1.-smoothstep(50.,110.,abs(shore)))*(1.-sheltered);
      float depthGuard=coastOverlap*smoothstep(350.,1600.,cameraPosition.y);
      gl_FragDepth=min(1.,gl_FragCoord.z+depthGuard*(8./16777216.));
      #endif
      float t=skyTime, detail=1.-smoothstep(1300.,11000.,dist);
      float metresPerPixel=max(length(dFdx(p)),length(dFdy(p)));
      // Cover the slant footprint as the view opens out. The coarse end
      // spans 1.32 times the ordinary mip footprint; close ripples retain it.
      float waveBias=.40*smoothstep(4.,38.,metresPerPixel);
      ${seaBandsGLSL}
      vec3 reflected=reflect(-viewDir,normal); reflected.y=max(.009,reflected.y);
      float fr=.028+.745*pow(1.-clamp(dot(viewDir,normal),0.,1.),4.15);
      // The shoreline chart supplies distance, not depth. Break up the
      // shallow colour gradually before its distance field saturates.
      float shelf=shore*(.83+.40*noise2(p*.0058)+.13*w0.y);
      float shallow=1.-smoothstep(4.,236.,shelf);
      float daylight=1.-night*.93;
      float solar=smoothstep(.02,.39,sunDir.y);
      float direct=directSunAt(wp);
      float beam=direct*smoothstep(-.014,.075,sunDir.y)*(1.-.68*mist);
      // Optical water colour, independent of the navigable coastline. Keep
      // the siltier western channel and northern bays distinct from the
      // open southeast. The low-frequency streaks drift with the surface.
      vec2 channel=p*.001;
      float plume=noise2(channel*vec2(2.7,1.3)+1.15*waveGroup+vec2(.0007,-.0009)*t);
      float estuary=max(1.-smoothstep(-5.9,1.3,channel.x+.32*channel.y),
                        1.-smoothstep(-7.6,-2.9,channel.y));
      float silt=clamp(.08+.68*estuary+.54*(plume-.5),0.,1.);
      vec3 deep=mix(vec3(.009,.068,.096),vec3(.034,.092,.088),silt);
      vec3 littoral=mix(vec3(.042,.175,.157),vec3(.114,.159,.113),silt);
      vec3 base=mix(deep,littoral,shallow*(.73+.27*plume));
      base=mix(base,vec3(.029,.093,.083),sheltered*.82);
      base=mix(base,vec3(.022,.079,.059),haven*.61);
      base*=daylight*(.85+.29*waveGroup)*mix(.58,1.10,beam);
      // More light passes through the thinner crests than the troughs.
      float through=clamp(.52+elevation-2.3*dot(slope,sunDir.xz),0.,1.);
      base+=vec3(.004,.044,.049)*through*through*beam*(.44+.56*solar)*(1.-.73*sheltered);
      vec3 sky=reflectedSky(wp,reflected,componentVariance);
      vec2 proj=mirrorCoord.xy/mirrorCoord.w;
      vec2 axis=(textureMatrix[2].xy-proj*textureMatrix[2].w)/mirrorTexel;
      vec2 vertical=axis/max(.0001,length(axis)), horizontal=vec2(vertical.y,-vertical.x);
      vec2 radial=viewDir.xz/max(.001,length(viewDir.xz));
      vec2 crosswater=vec2(-radial.y,radial.x);
      vec2 mirrorSwell=(.91*w0+.63*w1+.40*w2*detail)*rough*mix(1.,.39,sheltered);
      proj+=mirrorTexel*(vertical*dot(mirrorSwell,radial)*4.8+horizontal*dot(mirrorSwell,crosswater)*1.4);
      float spread=mix(1.29,5.9,night)*(.88+.30*rough)*(1.-.32*sheltered);
      float lod=mix(.31,1.60,night)+.36*rough-.32*sheltered;
      // The sky, moving waves and sun are available before the first city
      // capture. Don't sample an uninitialised target in either water pass.
      vec4 mirror=vec4(0.);
      if(cityReflection>0.)mirror=harborReflection(proj,vertical*mirrorTexel,spread,lod)*cityReflection;
      float edge=smoothstep(0.,.032,min(min(proj.x,proj.y),min(1.-proj.x,1.-proj.y)));
      // The capture is over transparent black. Its filtered colour already contains coverage.
      sky=sky*(1.-edge*mirror.a)+mirror.rgb*edge;
      vec3 col=base*(1.-fr)+sky*fr;
      // Use filtered, visible windows and fixtures as sources for the lake,
      // ferry terminals and east coast. No second light map or screen pass.
      // Stretch reflected windows along the sight line. Sheltered waters
      // retain more coloured light, rough open water breaks into short glints.
      float grazing=pow(1.-clamp(viewDir.y,0.,1.),2.);
      float sheen=(.17+.16*sheltered+.08*grazing)*(1.-.49*mist);
      float swell=shore*.37+2.1*sin(p.x*.041+p.y*.024)+t*.72+3.4*noise2(p*.074);
      float streak=.64+.41*waveGroup+.27*dot(mirrorSwell,radial)
                  +.14*detail*sin(1.8*swell+4.2*dot(mirrorSwell,crosswater));
      col+=max(mirror.rgb-vec3(.042),vec3(0.))*edge*night*sheen*clamp(streak,.48,1.38);
      vec3 halfDir=normalize(viewDir+sunDir);
      // Convolve the solar highlight with the slope variance. Fine
      // sparkles widen into a steady path at grazing angles. The land
      // reflection masks out glints behind piers and waterfront towers.
      float gloss=mix(690.,3140.,detail);
      float concentration=1./(1.+gloss*componentVariance);
      float shiny=concentration*pow(max(dot(normal,halfDir),0.),gloss*concentration);
      float gleam=shiny*(.54+.86*waveGroup)*beam*direct*(1.-edge*mirror.a);
      col+=mix(vec3(4.25,1.68,.33),vec3(4.55,4.15,3.05),solar)*gleam;
      // Break only the sharpest crests. Fade the individual flecks as
      // their ripple spacing drops below a pixel or the wind subsides.
      float crestIndex=.63*band1.a+.37*band2.a+.24*(band0.a-.5);
      float fleck=smoothstep(.78,.98,crestIndex)*smoothstep(.74,1.45,fetch);
      float froth=fleck*(1.-smoothstep(.52,3.7,metresPerPixel))*(1.-sheltered);
      col+=vec3(.31,.425,.45)*froth*(.32+.68*beam)*daylight;
      float airPath=(1.-exp(-dist*.00021))*texture2D(cloudDepth,airUV(-viewDir)).g;
      col+=airBeamColor(sunDir)*airPath*.49;
      if(night>.001){
        vec3 glintNormal=normalize(vec3(slope.x*.56,1.,slope.y*.56));
        float harbor=0.;
        if(p.y>1550. && p.y<7400. && p.x< -2200. && p.x> -7800.)
          harbor=harborGlint(vec3(-4322.,9.,4704.),glintNormal,viewDir)
                    +harborGlint(vec3(-4105.,7.,5021.),glintNormal,viewDir)
                    +harborGlint(vec3(-3630.,10.,5030.),glintNormal,viewDir)
                    +harborGlint(vec3(-5764.,10.,2519.),glintNormal,viewDir)
                    +harborGlint(vec3(-5532.,7.,2840.),glintNormal,viewDir);
        if(p.y< -300. && p.y> -3900. && p.x> -7850. && p.x< -3600.)
          harbor+=bridgeGain*(harborGlint(vec3(-6038.,65.,-1904.),glintNormal,viewDir)
                 +harborGlint(vec3(-5390.,65.,-1889.),glintNormal,viewDir)
                 +.63*harborGlint(vec3(-5714.,57.,-1897.),glintNormal,viewDir));
        // Limit the painted harbor glints where the mirror already shows a lamp.
        float reflectedLight=max(max(mirror.r,mirror.g),mirror.b)*edge;
        col+=vec3(.91,.40,.13)*harbor*night*(.51+.37*waveGroup)
             *(1.-.82*smoothstep(.08,.70,reflectedLight))*(1.-.74*mist);
        vec3 lunarHalf=normalize(viewDir+moonDir);
        float lunar=pow(max(dot(glintNormal,lunarHalf),0.),mix(365.,565.,detail));
        col+=vec3(.67,.82,1.0)*lunar*night*moonIllumination*smoothstep(.0,.10,moonDir.y)
             *(1.-.80*cloudiness)*(1.-.83*mist)*(.69+.34*waveGroup);
        col+=vec3(.001,.0025,.005)*night*(.6+waveGroup);
      }
      #ifdef COASTAL_WATER
      // A sharp breaker repeats every 17 m along the shore normal. Retain
      // its mean radiance when several bright and dark intervals share a pixel.
      float phaseSpan=.37*shoreFootprint+2.1*fwidth(dot(p,vec2(.041,.024)));
      float peak=mix(pow(.5+.5*cos(swell),8.),.1963806,smoothstep(.6,4.,phaseSpan));
      float breaks=mix(smoothstep(.29,.71,noise2(p*.081+w0*.58)),.5,smoothstep(.45,1.6,.081*metresPerPixel));
      float wash=1.-smoothstep(0.,4.5,abs(shore-.9-1.8*elevation));
      float trail=(.5+.5*cos(swell-1.6))*(.41+.59*breeze);
      float lace=smoothstep(.41,.83,band2.a+.46*(band1.a-.5));
      float spindrift=mix(lace,.28,smoothstep(.51,2.8,metresPerPixel));
      float crest=(peak+.28*trail*spindrift)*breaks+.36*wash*(.42+breaks)*detail;
      crest*=mix(.42,1.,1.-estuary);
      col+=vec3(.22,.31,.285)*crest*(1.-smoothstep(2.5,32.,shore))*(1.-sheltered)*(.36+detail*.52)*daylight;
      #endif
      float haze=1.-exp(-pow(dist*fogDensity*.87,1.52));
      col=mix(col,mistColor,clamp(haze,0.,.94));
      float highHorizon=smoothstep(800.,2300.,cameraPosition.y)*smoothstep(28000.,50000.,dist);
      if(highHorizon>.001)col=mix(col,skyRadiance(-viewDir,false),highHorizon);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    },
  });
  Object.assign(sea.material.uniforms, waterUniforms);
  const coastalWater = new THREE.ShaderMaterial({
    name:'岸带水面', uniforms:sea.material.uniforms, defines:{COASTAL_WATER:1},
    vertexShader:sea.material.vertexShader, fragmentShader:sea.material.fragmentShader,
  });
  // Hiding the parent for the mirror pass hides both disjoint water meshes.
  // The land outside the blending strip has already filled the depth buffer.
  // Finish the water and its blended bank before submitting the city, so hills
  // and banks occlude buildings in both the main view and the mirror.
  sea.renderOrder=-3;
  const shoreWater=new THREE.Mesh(shoreGeometry,coastalWater);
  shoreWater.renderOrder=-2;
  sea.add(shoreWater);
  const mirrorTexture = sea.getRenderTarget().texture;
  mirrorTexture.generateMipmaps = true;
  mirrorTexture.minFilter = THREE.LinearMipmapLinearFilter;
  if (!renderer.extensions.has('EXT_color_buffer_float'))
    sea.getRenderTarget().texture.type = THREE.UnsignedByteType;
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0.12;
  scene.add(sea);
  const lakes = new THREE.Mesh(lakeGeometry(geo.lakes),new THREE.ShaderMaterial({
    name: '山间水库', uniforms: waterUniforms, side: THREE.DoubleSide,
    vertexShader: `varying vec3 wp;
      void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: skyModel + cloudViewGLSL + cloudShadowGLSL + waterSky + `
      varying vec3 wp;uniform sampler2D waves; uniform vec2 waveDrift;uniform float rough;uniform float fogDensity;
      void main(){
        vec2 uv=(wp.xz+waveDrift*.42)*.0033;
        vec2 ripples=texture2D(waves,uv+skyTime*vec2(.00087,-.00051)).rg*2.-1.;
        vec2 fine=texture2D(waves,uv*4.5+skyTime*vec2(-.0027,.0021)).rg*2.-1.;
        vec2 slope=(ripples*.061+fine*.029)*rough;
        vec3 n=normalize(vec3(slope.x,1.,slope.y)),viewDir=normalize(cameraPosition-wp);
        float fr=.065+.63*pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
        float sun=directSunAt(wp);
        vec3 deep=vec3(.027,.086,.071)*(1.-night*.95)*(.66+.39*sun);
        vec3 col=mix(deep,reflectedSky(wp,reflect(-viewDir,n),0.),fr);
        float shine=pow(max(0.,dot(n,normalize(viewDir+sunDir))),860.);
        col+=vec3(1.4,.83,.42)*shine*sun*smoothstep(-.01,.055,sunDir.y);
        float dist=distance(wp,cameraPosition);
        col=mix(col,mistColor,min(.94,1.-exp(-pow(dist*fogDensity*.87,1.52))));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  lakes.name='本岛内陆水库';
  scene.add(lakes);
  const captureMirror = sea.onBeforeRender,
    clearColor = new THREE.Color(),
    lastMirrorPos = new THREE.Vector3();
  const lastMirrorRotation = new THREE.Quaternion();
  let mirrorFrames=0,mirrorPasses=0,widePasses=0,reflectCity=true;
  let lastMirror = -1,
    mirrorMinute = -2000, mirrorAspect=0, mirrorFov=0, wideMirror=false;
  sea.onBeforeRender = function (r, s, c) {
    if(!reflectCity)return;
    mirrorFrames++;
    const time = uniforms.skyTime.value,
      changedTime = Math.abs(state.minute - mirrorMinute) > 1;
    // Reflections are projected in world space with the previous capture's
    // matrix. Refresh immediately on a cut, and as soon as parallax is visible.
    const altitude = THREE.MathUtils.smoothstep(c.position.y, 900, 4200);
    const dist2=lastMirrorPos.distanceToSquared(c.position);
    const rotation=lastMirrorRotation.angleTo(c.quaternion);
    const still=dist2<.0001 && rotation<.00001;
    // At 5.2 km, 65 m of lateral travel shifts the reflection of a
    // 200 m tower by under half a texel on the 640 px mirror. Refresh
    // immediately for cuts, zoom, rapid turns and low-level parallax.
    const travel = .15 + 65 * altitude;
    const interval=still ? 1/12+altitude*.07 : (smallScreen ? 1/15 : 1/24) + altitude*.107;
    // A changed frustum needs a new projection even at a stationary eye.
    const fov = c.isPerspectiveCamera ? c.getEffectiveFOV() : c.fov;
    const footprint = mirrorFootprint(c, mirrorWidth, mirrorHeight, state.darkness);
    if (!changedTime && mirrorAspect===c.aspect && mirrorFov===fov && wideMirror===!!footprint && time >= lastMirror &&
        time - lastMirror < interval && dist2 < travel*travel && rotation < .00035 + altitude*.006) return;
    mirrorPasses++;
    mirrorAspect=c.aspect; mirrorFov=fov; wideMirror=!!footprint;
    lastMirror = time;
    mirrorMinute = state.minute;
    lastMirrorPos.copy(c.position);
    lastMirrorRotation.copy(c.quaternion);
    const clearAlpha = r.getClearAlpha(), showRain = rain.visible, showClouds = clouds.screen.visible;
    const showSky = sky.visible, showLakes = lakes.visible, showSea = this.visible;
    const target = r.getRenderTarget(), xr = r.xr.enabled, autoShadow = r.shadowMap.autoUpdate;
    r.getClearColor(clearColor);
    r.setClearColor(0x000000, 0);
    sky.visible = false;
    rain.visible = false;
    clouds.screen.visible = false;
    lakes.visible = false;
    // A pending shadow refresh belongs to the unfiltered main camera.
    const shadowUpdate = r.shadowMap.needsUpdate;
    if (footprint) {
      widePasses++;
      r.shadowMap.needsUpdate = false;
    }
    try {
      captureSea(s, footprint, () => captureMirror.call(this, r, s, c));
    } catch (error) {
      // Reflector restores these only after a successful nested render.
      // Invalidate the capture so retrying the same view redraws it.
      lastMirror = -Infinity;
      this.visible = showSea;
      r.xr.enabled = xr;
      r.shadowMap.autoUpdate = autoShadow;
      r.setRenderTarget(target);
      throw error;
    } finally {
      if (footprint) r.shadowMap.needsUpdate = shadowUpdate;
      r.setClearColor(clearColor, clearAlpha);
      sky.visible = showSky;
      rain.visible = showRain;
      clouds.screen.visible = showClouds;
      lakes.visible = showLakes;
    }
  };
  const hemi = new THREE.HemisphereLight(0xffe3c5, 0x87949b, 1.28);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffddae, 2.42);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  const shadowSize = navigator.hardwareConcurrency <= 4 ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, {
    left: -1550,
    right: 1550,
    top: 1180,
    bottom: -1180,
    near: 12,
    far: 10200,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.000045;
  sun.shadow.normalBias = 0.30;
  renderer.shadowMap.autoUpdate = false;
  const shadowDue = createShadowRefresh();
  let previousShadow = -1,
    shadowMinute = -2000;
  const precipitation = createLocalPrecipitation(scene);
  const { rain } = precipitation;
  clouds.view.stormStrike.value = precipitation.strike;
  const day = astronomyDay(),
    warmFog = new THREE.Color(0xd1b8aa),
    dayFog = new THREE.Color(0xacbfc6),
    nightFog = new THREE.Color(0x313b52),
    blueFog = new THREE.Color(0x7986a8),
    fogTarget = new THREE.Color();
  const forward = new THREE.Vector3(), keyDirection = new THREE.Vector3();
  const state = {
    day,
    minute: day.sunset - 45,
    rate: 3,
    mode: 'natural',
    time: 0,
    cloud: 0.37,
    mist: 0.08,
    rain: 0,
    wind: { x: 0.88, z: -0.48 },
    darkness: 0,
    bridgeGain: waterUniforms.bridgeGain,
    weather: '晴间多云',
    weatherSnapshot: null,
    lowCloud: null, midCloud: null, highCloud: null,
    cloudBaseM: null, cloudThicknessM: null, cloudWindX: null, cloudWindZ: null,
  };
  function setWeatherSnapshot(snapshot) {
    state.weatherSnapshot = snapshot;
  }
  let lastWeatherMode, lastForecast, weatherStart = 0;
  function update(dt, camera, aircraft, viewer, overview,region=geo) {
    state.time += dt;
    if(reflectCity && waterUniforms.cityReflection.value<1)
      waterUniforms.cityReflection.value=Math.min(1,waterUniforms.cityReflection.value+Math.min(dt,.05)*3);
    const celestial = advanceCelestialClock(state, dt);
    const m = state.time;
    const weatherWave = 0.5 + 0.33 * Math.sin(m / 127 - 0.9) + 0.17 * Math.sin(m / 57 + 0.6);
    const mode = state.mode, preset = manualWeather[mode];
    const forecast = mode === 'live' ? state.weatherSnapshot?.weather : null;
    const weather = preset ?? forecast;
    const switchedMode = mode !== lastWeatherMode;
    const newForecast = forecast !== lastForecast;
    // A paused viewer must see the new choice (including an asynchronous
    // forecast) on this frame. Keep damping rolling forecasts in flight.
    const applyNow = (switchedMode && (lastWeatherMode !== undefined || mode === 'live')) ||
      (newForecast && dt === 0 && mode === 'live');
    if (switchedMode || m < weatherStart) weatherStart = m;
    if (switchedMode || newForecast) lastMirror = -1;
    lastWeatherMode = mode;
    lastForecast = forecast;
    const naturalRain = mode === 'live' ? 0 : smooth(.77, .99, weatherWave) * .8;
    const { rain:rainAmt, flash } = precipitationAt(mode, weather, m - weatherStart, naturalRain);
    const cloud = weather?.cloud ?? (mode === 'live' ? .49 : .21 + weatherWave * .69);
    let mist = weather?.mist ?? (mode === 'live' ? .12 : .052 + weatherWave ** 2 * .52);
    if (mode === 'rain' || mode === 'thunderstorm') mist += .23 * rainAmt;
    const cloudBoundary = !!forecast && (cloud === 0) !== (state.cloud === 0);
    const applyClouds = preset || applyNow || cloudBoundary;
    for (const field of weatherRenderFields) {
      const target = weather?.[field] ?? null;
      state[field] = applyClouds || target === null || state[field] === null ? target : damp(state[field], target, .35, dt);
    }
    state.cloud = applyClouds ? cloud : damp(state.cloud, cloud, 0.22, dt);
    state.mist = preset || applyNow ? mist : damp(state.mist, mist, 0.17, dt);
    state.rain = preset || forecast || applyNow ? rainAmt : damp(state.rain, rainAmt, 0.2, dt);
    state.weather = (preset ? weatherModes[mode] : weather?.label) ?? (state.mode === 'live' ? '演示 · 晴间多云' :
      state.rain > 0.25
        ? '海上阵雨'
        : state.mist > 0.44
          ? '海雾'
          : state.cloud > 0.61
            ? '多云'
            : state.cloud < 0.24
              ? '晴朗'
              : '晴间多云');
    updateSeaWeather(state,waterUniforms.waveDrift.value,dt);
    const sd = uniforms.sunDir.value.copy(celestial.sun.direction);
    const moon = celestial.moon, md = uniforms.moonDir.value.copy(moon.direction);
    const night = 1 - smooth(-.19, -.006, sd.y);
    uniforms.discRadii.value.set(celestial.sun.angularRadiusRad, moon.angularRadiusRad);
    uniforms.moonIllumination.value = moon.illuminatedFraction;
    const phaseCosine = 2 * moon.illuminatedFraction - 1;
    uniforms.lunarLightDirection.value.copy(moon.brightSideDirection)
      .multiplyScalar(Math.sqrt(Math.max(0, 1 - phaseCosine * phaseCosine)))
      .addScaledVector(md, -phaseCosine);
    const earthRadius = 6371000, height = Math.max(0, camera.position.y - sea.position.y);
    uniforms.horizonSin.value = -Math.sqrt(height * (2 * earthRadius + height)) / (earthRadius + height);
    const moonStrength = night * smooth(-.012,.12,md.y) * moon.illuminatedFraction *
      (1 - state.cloud * .64) * (1 - state.mist * .68);
    const dusk = 1 - smooth(-0.12, 0.12, sd.y),
      gold = 1 - smooth(0.09, 0.4, sd.y);
    state.darkness = 1 - smooth(-0.12, 0.045, sd.y);
    clouds.update(dt, camera, state, sd, md, night, aircraft?.airliner);
    Object.assign(uniforms.skyTime, { value: m });
    uniforms.cloudiness.value = state.cloud;
    uniforms.mist.value = state.mist;
    uniforms.night.value = night;
    uniforms.dusk.value = dusk;
    fogTarget
      .copy(dayFog)
      .lerp(warmFog, gold * 0.82)
      .lerp(blueFog, .82 * Math.exp(-(((sd.y + .085) / .072) ** 2)))
      .lerp(nightFog, night);
    fogTarget.lerp(dayFog, state.mist * 0.35 * (1 - night));
    precipitation.update(dt, state, camera, clouds.field, flash, region.heightAt);
    if (flash > 0) fogTarget.offsetHSL(0, 0, .055 * flash);
    fog.color.copy(fogTarget);
    uniforms.mistColor.value.copy(fogTarget);
    fog.density = 0.000072 + state.mist * 0.00019 + state.rain * 0.000058;
    // A marine fog bank and falling precipitation obscure nearby landmarks below
    // the layer while a drone above can still see the bank through clearer air.
    const belowDeck = 1 - smooth(clouds.field.airBase.value, clouds.field.airBase.value + 850, camera.position.y);
    fog.density += belowDeck * (.00090 * state.rain ** 1.65 + .0013 * smooth(.59,.85,state.mist));
    if (aircraft?.airliner) fog.density *= 1 - .56 * smooth(430, 2800, camera.position.y);
    if (overview) fog.density *= 1 - .74 * smooth(650, 4600, camera.position.y);
    waterUniforms.fogDensity.value = fog.density;
    waterUniforms.rough.value = state.seaState;
    const overcast = smooth(.60,.98,state.cloud);
    coastalDaylight(scene,sun,hemi,state,sd.y,night,moonStrength,flash);
    camera.getWorldDirection(forward);
    const x = viewer.x + forward.x * 500,
      z = viewer.z + forward.z * 500;
    sun.target.position.set(x, region.heightAt(x, z), z);
    keyDirection.copy(sd).lerp(md, night).normalize();
    snapShadowTarget(sun.target.position, keyDirection, sun.shadow.camera, sun.shadow.mapSize);
    sun.shadow.intensity = (.91 - .32 * state.rain - .13 * state.mist) * (1 - .58 * overcast) * smooth(-.015, .14, sd.y)
      + .28 * moonStrength;
    sun.shadow.radius = 1 + .55 * state.rain + .30 * gold;
    sun.position.copy(sun.target.position).addScaledVector(keyDirection, 4900);
    if (renderer.shadowMap.enabled && shadowDue(performance.now(), camera.position.y - sun.target.position.y,
        shadowSize <= 1024, aircraft?.playback || 1, m < previousShadow || Math.abs(state.minute - shadowMinute) > .8)) {
      renderer.shadowMap.needsUpdate = true;
      previousShadow = m;
      shadowMinute = state.minute;
    }
    geo.setNight(state.darkness);

  }
  return {
    state,
    setWeatherSnapshot,
    releaseTargets() {
      clouds.invalidate();
      sea.getRenderTarget().dispose();
      sun.shadow.dispose();
      sun.shadow.map=null;
      releaseEnvironment();
      lastMirror=-1;
      mirrorMinute=-2000;
    },
    refreshEnvironment,
    invalidateReflection() { lastMirror=-Infinity; },
    setCityReflection(enabled) {
      reflectCity=enabled;
      lastMirror=-Infinity;
      waterUniforms.cityReflection.value=0;
      sea.material.uniforms.tDiffuse.value=enabled ? mirrorTexture : null;
    },
    // Explicit capture for offline views. In flight the sea captures the
    // current eye automatically, only when it actually enters the frustum.
    prepareReflection(camera) {
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      sea.onBeforeRender(renderer, scene, camera);
    },
    mirrorStats:()=>({frames:mirrorFrames,passes:mirrorPasses,widePasses,enabled:reflectCity,
      blend:waterUniforms.cityReflection.value}),
    clouds,
    update,
    facadeSky: {
      ...clouds.view,
      facadeSun: uniforms.sunDir, facadeHaze: uniforms.mistColor,
      facadeCover: uniforms.cloudiness, facadeMist: uniforms.mist, facadeDusk: uniforms.dusk, facadeNight: uniforms.night,
    },
    shadeSurfaces: clouds.shadeSurfaces,
    reset() {
      weatherStart = 0;
      lastWeatherMode = lastForecast = undefined;
      state.day = day;
      state.minute = day.sunset - 45;
      state.time = 0;
      state.cloud = 0.37;
      state.mist = 0.08;
      state.rain = 0;
    },
    sun,
  };
}
