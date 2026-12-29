import assert from 'node:assert/strict';
import {DirectionalLight, HemisphereLight, Scene, Vector3, LinearMipmapLinearFilter, RepeatWrapping} from 'three';
import {coastalDaylight} from '../src/daylight.js';
import {waterSlopes} from '../src/sea-surface.js';
import {manualWeather} from '../src/weather-patterns.js';
import {updateSeaWeather} from '../src/sea-weather.js';
import {shadeStreetLevel} from '../src/city-relief.js';

const scene=new Scene(), sun=new DirectionalLight(), sky=new HemisphereLight();
function at(mode,y,night=0,moon=0,flash=0) {
  coastalDaylight(scene,sun,sky,manualWeather[mode],y,night,moon,flash);
  const rgb=light=>light.color.toArray().map(c=>c*light.intensity);
  const values=[...rgb(sun),...rgb(sky),...sky.groundColor.toArray(),scene.environmentIntensity];
  assert(values.every(v=>Number.isFinite(v)&&v>=0&&v<5));
  return {sun:sun.intensity,sky:sky.intensity,env:scene.environmentIntensity,values};
}
const noon=at('cloudless',.79);
assert(sky.color.b>sky.color.r && sky.groundColor.r>sky.groundColor.b);
assert(noon.sun>noon.sky*2);
const low=at('cloudless',.07);
assert(sun.color.r>sun.color.b*2);
assert(low.sun<noon.sun);
const dull=at('overcast',.79);
assert(dull.sun<noon.sun*.6 && dull.sky>noon.sky*1.3);
const dark=at('cloudless',-.35,1);
assert.equal(dark.sun,0);
assert(dark.env<noon.env*.25 && dark.sky<noon.sky*.2);
assert(at('cloudless',-.35,1,.88).sun>.4);
assert(at('thunderstorm',-.35,1,0,1).sky>dark.sky);
assert.deepEqual(at('cloudless',.79),noon);

// Sweep solar elevation through sunrise and sunset. The key, fill and
// environment must stay continuous when the simulation crosses a threshold.
for(const mode of Object.keys(manualWeather)){
  let last;
  for(let i=-1000;i<=1000;i++){
    const y=i/1000,t=Math.max(0,Math.min(1,(y+.19)/.184));
    const {values}=at(mode,y,1-t*t*(3-2*t));
    if(last)for(let k=0;k<values.length;k++)assert(Math.abs(values[k]-last[k])<.04,mode);
    last=values;
  }
}

const waves=waterSlopes();
assert(waves.generateMipmaps && waves.minFilter===LinearMipmapLinearFilter);
assert.equal(waves.wrapS,RepeatWrapping);
assert.equal(waves.wrapT,RepeatWrapping);
const {width,height,data}=waves.image;
assert.equal(data.length,width*height*4);
assert.deepEqual(data,waterSlopes().image.data);
let x=0,z=0,y=0,peak=0,trough=0,energy=0;
for(let k=0;k<data.length;k+=4){
  const a=data[k]/127.5-1,b=data[k+1]/127.5-1,h=data[k+3]/127.5-1;
  x+=a;z+=b;y+=h;energy+=a*a+b*b;
  assert(Math.abs(data[k+2]/127.5-a*a-b*b)<.004);
  if(h>.65)peak++;
  if(h<-.65)trough++;
}
const cells=width*height;
for(const value of [x,z,y])assert(Math.abs(value/cells)<.005);
assert(peak>cells*.012&&trough>cells*.012&&energy/cells>.085);
const wind={wind:new Vector3(),time:12,cloud:.33,rain:0};
const drift={x:0,y:0};
updateSeaWeather(wind,drift,.5);
const position={...drift},calm=wind.seaState;
Object.assign(wind,{cloudWindX:25,cloudWindZ:-12,cloud:.84,rain:.65});
updateSeaWeather(wind,drift,0);
assert.deepEqual(drift,position);
assert(wind.seaState>calm);
wind.time=0;
updateSeaWeather(wind,drift,0);
assert.equal(drift.x,0);
assert.equal(drift.y,0);

// PCF terrain already occupies 16 samplers. The new diffuse wall probes
// belong only to the city shader and share its existing roof texture.
for(const terrain of [true,false]){
  const shader={uniforms:{},fragmentShader:'#include <common>\n#include <lights_fragment_end>'};
  shadeStreetLevel(shader,{},terrain);
  assert.equal(shader.fragmentShader.includes('streetEnclosure('),!terrain);
  assert.equal(shader.fragmentShader.match(/sampler2D cityHeights/g).length,1);
  if(terrain)assert.match(shader.fragmentShader,/#ifndef USE_SHADOWMAP[^#]*sampler2D cityHeights/);
}
console.log({weather:Object.keys(manualWeather).length,cells,peak,trough,energy:energy/cells});
