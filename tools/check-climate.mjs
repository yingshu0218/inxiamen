import {updateSeaWeather} from '../src/sea-weather.js';
import {updateStreetClimate} from '../src/city-night-lighting.js';
import {archMaterial} from '../src/architecture-material.js';
import {Vector4,ShaderLib} from 'three';
import assert from 'node:assert/strict';
function at(minute,rain=0){
  const v=new Vector4();
  updateStreetClimate(v,minute,rain,0,true);
  return v;
}
const times=[0,30,300,390,1100,1230,1320,1380,1439,1440];
assert.deepEqual(at(1440),at(0));
assert.deepEqual(at(1439.999),at(.001));
assert(at(1230).x>at(1320).x && at(1320).x>at(1380).x);
assert(at(30).z>at(30).y && at(30).z>.7);
const road=at(1230);
updateStreetClimate(road,1230,.8,4);
const wet=road.w;
updateStreetClimate(road,1230,0,10);
const drying=road.w;
updateStreetClimate(road,1230,0,200);
assert(wet>drying && drying>.3 && road.w<.01);
const wind={x:0,z:0}, drift={x:0,y:0};
const state={wind,cloudWindX:9,cloudWindZ:12,rain:.91,time:12,cloud:1};
updateSeaWeather(state,drift,1);
assert(Math.abs(Math.hypot(wind.x,wind.z)-6)<1e-5);
const before={...drift};
state.cloudWindX=-9;
updateSeaWeather(state,drift,0);
assert.deepEqual(before,drift);
assert(state.seaState<=1.65 && wind.x<0);
for(const facade of [undefined,{}]){
  const shader={...ShaderLib.standard,uniforms:{}};
  archMaterial({value:.95},{value:1230},facade).onBeforeCompile(shader);
  for(const name of ['streetClimate','wetPaving=streetClimate','openBay','float wetPaving'])
    assert(shader.fragmentShader.includes(name),name);
  assert(shader.uniforms.streetClimate);
}
console.log(JSON.stringify({times:times.map(t=>[t,...at(t).toArray()]),wet,drying,dry:road.w,state,drift},null,2));
