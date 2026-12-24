import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createServer } from 'vite';
import { weatherModes } from '../src/weather-presets.js';
import { manualWeather } from '../src/weather-patterns.js';

const server = await createServer({ configFile:false, logLevel:'error', optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true, ws:false, hmr:false, watch:null} });
const originals = {fetch:globalThis.fetch, matchMedia:globalThis.matchMedia, load:THREE.TextureLoader.prototype.loadAsync};
try {
  THREE.TextureLoader.prototype.loadAsync = async url => {
    const bytes=readFileSync(new URL('../public'+url,import.meta.url));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    return new THREE.Texture({width:256,height:128});
  };
  globalThis.fetch = async path => new Response(readFileSync(new URL('../public' + path, import.meta.url)));
  globalThis.matchMedia = () => ({matches:false});
  const {createAtmosphere} = await server.ssrLoadModule('/src/atmosphere.js');
  const geo = {bounds:{xmin:-19000,xmax:19000,zmin:-16000,zmax:16000}, urbanBounds:new THREE.Vector4(),
    setNight(value){this.uniforms.night.value=value;}, coastTexture:new THREE.Texture(), urbanSurface:new THREE.Texture(), heightAt:()=>0, lakes:[], uniforms:{night:{value:0}}};
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16/9, 1, 82000);
  camera.position.set(-3550, 245, 4550);
  let draws = 0, target = null;
  const renderer = {extensions:{has:()=>true}, shadowMap:{enabled:false}, domElement:{height:540},
    coordinateSystem:THREE.WebGLCoordinateSystem, xr:{enabled:false},
    getActiveCubeFace:()=>0, getActiveMipmapLevel:()=>0,
    getRenderTarget:()=>target, setRenderTarget:value=>{target=value;}, render:()=>{draws++;}};
  const atmosphere = await createAtmosphere(scene, geo, renderer);
  assert(scene.environment?.isPMREMTexture);
  const { state, clouds } = atmosphere;
  const rain = scene.getObjectByName('近场降雨'), bolt = scene.getObjectByName('雷雨放电');
  const rows = [];
  function sample(mode, seconds = 0, aircraft = null) {
    state.mode = mode;
    const before = draws;
    atmosphere.update(seconds, camera, aircraft, camera.position, true);
    const row = {mode, label:state.weather, time:state.time, y:camera.position.y, layers:[clouds.field.airCover.value,...clouds.field.upperCover.value.toArray()],
      baseM:clouds.field.airBase.value, rain:state.rain, drops:rain.geometry.drawRange.count/2,
      rainOpacity:rain.visible ? rain.material.opacity : 0, flash:clouds.view.stormStrike.value.w, bolt:bolt.visible,
      fogDensity:scene.fog.density, visible:clouds.screen.visible, empty:!!clouds.view.cloudLight.value.isDataTexture,
      historyMix:clouds.screen.material.uniforms.historyMix.value, marchSubmissions:draws-before };
    rows.push(row);
    return row;
  }
  for (const mode of Object.keys(weatherModes).filter(id=>id !== 'live' && id !== 'natural')) {
    assert(Object.hasOwn(manualWeather, mode), mode);
    assert.equal(sample(mode).label, weatherModes[mode]);
  }
  const lookup = id => rows.find(row=>row.mode === id);
  const rates = ['light-rain','moderate-rain','heavy-rain'].map(lookup);
  for (const key of ['rain','drops','rainOpacity','fogDensity'])
    assert(rates[0][key] < rates[1][key] && rates[1][key] < rates[2][key], key);
  assert(lookup('mist').fogDensity > lookup('moderate-rain').fogDensity);
  assert.equal(lookup('mist').drops, 0);
  sample('heavy-rain');
  const firstDrop = () => rain.position.x + rain.geometry.attributes.position.getX(0);
  const oldX = firstDrop();
  camera.position.x += .25;
  sample('heavy-rain');
  assert(Math.abs(firstDrop() - oldX) < 1e-4);
  camera.position.x -= .25;
  sample('rain');
  assert.equal(sample('rain',20).drops, 0);
  assert(sample('rain',15).drops > 0);
  sample('thunderstorm');
  const lightning = sample('thunderstorm',1.90);
  assert(lightning.flash > .9 && lightning.bolt);
  const held = clouds.view.stormStrike.value.clone();
  camera.position.x += 120;
  assert.equal(sample('thunderstorm').flash,lightning.flash);
  assert(held.equals(clouds.view.stormStrike.value));
  assert.equal(sample('thunderstorm',1).flash,0);
  camera.position.y = 5200;
  assert.equal(sample('heavy-rain').drops,0);
  sample('overcast',.1);
  const clear = sample('cloudless');
  assert.deepEqual(clear.layers,[0,0,0]);
  assert(clear.empty && !clear.visible && !clear.bolt && clear.drops === 0 && clear.marchSubmissions === 0);
  const next = sample('scattered');
  assert(next.visible && !next.empty && next.historyMix === 1 && next.marchSubmissions === 1);
  function forecast(weather) {
    atmosphere.setWeatherSnapshot(weather ? {status:'live',weather} : {status:'loading'});
    return sample('live');
  }
  assert.deepEqual(forecast({cloud:0}).layers,[0,0,0]);
  assert.deepEqual(forecast({cloud:.6}).layers,[.6,.6*.42,.6*.55]);
  assert.deepEqual(forecast({cloud:.68,lowCloud:0,midCloud:.4,highCloud:.63}).layers,[0,.4,.63]);
  assert(forecast({cloud:0}).empty);
  forecast({cloud:0,lowCloud:0,midCloud:0,highCloud:0});
  assert.deepEqual(forecast({cloud:.16,lowCloud:.12,midCloud:.07,highCloud:.03}).layers,[.12,.07,.03]);
  assert(forecast(null).visible);
  camera.position.y = 245;
  sample('cloudless');
  forecast({cloud:.9,rain:.82, symbol:'heavyrainshowersandthunder'});
  assert(sample('live',1.9).bolt);
  assert.equal(sample('live',19).drops,0);
  sample('natural',1);
  assert(sample('cumulus',1,{airliner:true}).baseM > 1600);
  console.log(JSON.stringify(rows,null,2));
} finally {
  THREE.TextureLoader.prototype.loadAsync = originals.load;
  Object.assign(globalThis, {fetch:originals.fetch, matchMedia:originals.matchMedia});
  await server.close();
}
