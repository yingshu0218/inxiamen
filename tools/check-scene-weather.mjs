import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createServer } from 'vite';
import { weatherModes, randomWeather, readViewWeather } from '../src/weather-presets.js';
import { manualWeather } from '../src/weather-patterns.js';
import { drawOverview, overviewAvailable, overviewMaterial } from '../src/overview-material.js';

// Every manual preset (including clear sky) must be reachable in a single
// draw. Do not repeat the current choice or enable networking implicitly.
const ids = Object.keys(manualWeather);
for (const current of Object.keys(weatherModes)) {
  const eligible = ids.filter(id => id !== current);
  const draws = eligible.map((_, i) => randomWeather(current, () => (i + .5) / eligible.length));
  assert.deepEqual(draws, eligible);
}
for (const mode of [...ids, 'natural'])
  assert.equal(readViewWeather(new URLSearchParams({ weather: mode })), mode);
assert(ids.includes(readViewWeather(new URLSearchParams('weather=random'))));
for (const query of ['', 'weather=live', 'weather=constructor', 'weather=rain&weather=cloudless'])
  assert.equal(readViewWeather(new URLSearchParams(query)), undefined);

const server = await createServer({ configFile:false, logLevel:'error', optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true, ws:false, hmr:false, watch:null} });
const originals = {fetch:globalThis.fetch, matchMedia:globalThis.matchMedia, load:THREE.TextureLoader.prototype.loadAsync};
try {
  THREE.TextureLoader.prototype.loadAsync = async url => {
    assert.doesNotMatch(url, /marine-(gold|dusk|cloud)/);
    const bytes=readFileSync(new URL('../public'+url,import.meta.url));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    return new THREE.Texture({width:256,height:128});
  };
  globalThis.fetch = async path => new Response(readFileSync(new URL('../public' + path, import.meta.url)));
  globalThis.matchMedia = () => ({matches:false});
  const {createNightBloom} = await server.ssrLoadModule('/src/night-bloom.js');
  const {createAtmosphere} = await server.ssrLoadModule('/src/atmosphere.js');
  const geo = {bounds:{xmin:-19000,xmax:19000,zmin:-16000,zmax:16000}, urbanBounds:new THREE.Vector4(),
    setNight(value){this.uniforms.night.value=value;}, coastTexture:new THREE.Texture(), urbanSurface:new THREE.Texture(), heightAt:()=>0, lakes:[], uniforms:{night:{value:0}}};
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16/9, 1, 82000);
  camera.position.set(-3550, 245, 4550);
  let draws = 0, target = null;
  const renderer = {extensions:{has:()=>true}, shadowMap:{enabled:false}, domElement:{height:540},
    capabilities:{maxSamples:4}, getSize:v=>v.set(960,540), getPixelRatio:()=>1,
    coordinateSystem:THREE.WebGLCoordinateSystem, xr:{enabled:false},
    getActiveCubeFace:()=>0, getActiveMipmapLevel:()=>0,
    getRenderTarget:()=>target, setRenderTarget:value=>{target=value;}, render:()=>{draws++;}};
  const atmosphere = await createAtmosphere(scene, geo, renderer);
  assert(scene.environment?.isPMREMTexture);
  const { state, clouds } = atmosphere;
  const sky = scene.children.find(o => o.material?.name === '海天散射');
  assert(sky.geometry.type === 'PlaneGeometry' && !sky.frustumCulled && !sky.material.depthWrite);
  assert.equal(sky.material.uniforms.cloudDepth, clouds.view.cloudDepth);
  assert.equal(atmosphere.facadeSky.cloudLight, clouds.view.cloudLight);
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
  const nightRender = createNightBloom(renderer, false);
  nightRender(scene, camera, 1, .04, clouds);
  assert(!clouds.screen.visible && clouds.view.cloudDepth.value.isDataTexture);
  const next = sample('scattered');
  assert(next.visible && !next.empty && next.historyMix === 1 && next.marchSubmissions === 1);
  function forecast(weather) {
    atmosphere.setWeatherSnapshot(weather ? {status:'live',weather} : {status:'loading'});
    return sample('live');
  }
  sample('natural');
  const local = {cloud:state.cloud, lowCloud:.37, midCloud:.25, highCloud:.2, cloudBaseM:840, cloudThicknessM:1650};
  assert.equal(forecast(local).marchSubmissions,1);
  assert.equal(sample('live').marchSubmissions,0);
  const revised = forecast({...local, lowCloud:.29, midCloud:.31, highCloud:.34});
  assert.deepEqual(revised.layers,[.29,.31,.34]);
  assert.equal(revised.marchSubmissions,1);
  assert.equal(sample('natural').marchSubmissions,1);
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
  sample('heavy-rain');
  assert.equal(sample('natural').rain,0);
  sample('cloudless');
  assert(sample('natural').layers[0] > 0);
  // Check both the current and the history transform at the zenith,
  // including roll. The camera's forward ray must map to the atlas centre.
  for (const [pitch, yaw, roll] of [[90,0,0],[88,180,25],[-90,47,90],[15,95,12]]) {
    camera.rotation.set(...[pitch,yaw,roll].map(THREE.MathUtils.degToRad), 'YXZ');
    for (let frame=0; frame<7; frame++) {
      sample('cumulus',.1);
      const u=clouds.screen.material.uniforms;
      for (const [basis, focus] of [[u.cloudFrame, u.cloudFocus], [u.lastFrame, u.lastFocus]]) {
        const centre = new THREE.Vector3(0,0,-1).applyMatrix3(basis.value);
        assert(centre.distanceTo(focus.value)<1e-6);
      }
    }
    assert(clouds.view.cloudFrame.value.equals(new THREE.Matrix3().setFromMatrix4(camera.matrixWorld)));
  }
  // A portrait zoom changes the focused atlas. At no point may either
  // pole enter the frame or an old projection bleed into a new one.
  camera.aspect=390/744;
  for(const fov of [63,88,94,82,58]){
    camera.fov=fov;
    camera.updateProjectionMatrix();
    for(let frame=0;frame<7;frame++){
      const update=sample('cumulus',.03);
      const warp=clouds.view.focusWarp.value;
      assert(Math.acos(warp)>THREE.MathUtils.degToRad(fov*.5+2.99));
      if(frame===0 && fov!==63)assert.equal(update.historyMix,1);
    }
  }
  camera.position.y = 5200; // Inside the 5037–5397 m ice band of the scattered preset.
  sample('scattered');
  assert(clouds.inLayer);
  assert(sample('cloudless').empty && !clouds.inLayer);
  camera.position.y = 245;
  sample('natural',1);
  assert(sample('cumulus',1,{airliner:true}).baseM > 1600);
  // Changing the sky while paused updates the key, diffuse return and
  // fog on that frame. Rendering passes must share the same sky field.
  const skyLight=scene.children.find(o=>o.isHemisphereLight);
  const sea=scene.children.find(o=>o.material?.name==='海上天光与倒影');
  const wall=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
  scene.add(wall);
  atmosphere.shadeSurfaces(scene);
  const shader={...THREE.ShaderLib.standard, uniforms:{}};
  wall.material.onBeforeCompile(shader,renderer);
  assert.match(shader.fragmentShader,/coastalAir\(airWorld-cameraPosition,airSun,airMist\)/);
  assert.equal(shader.uniforms.airMist,clouds.field.airMist);
  assert.equal(sea.material.uniforms.airWeather,clouds.field.airWeather);
  assert.equal(sea.material.uniforms.cloudLight,clouds.view.cloudLight);
  state.minute=720;
  sample('cloudless');
  const bright=atmosphere.sun.intensity, clearSky=skyLight.intensity;
  const environment=scene.environment;
  sample('overcast');
  assert(atmosphere.sun.intensity<bright*.6 && skyLight.intensity>clearSky);
  assert.equal(shader.uniforms.airMist.value,manualWeather.overcast.mist);
  const shaded=atmosphere.sun.intensity;
  sample('overcast');
  assert.equal(shaded,atmosphere.sun.intensity);
  sample('cloudless');
  assert.equal(scene.environment,environment);
  assert.equal(atmosphere.sun.intensity,bright);
  assert.equal(skyLight.intensity,clearSky);
  // Exercise the actual Three reflector, including the nested draw's failure
  // path. Landing, changing zoom and dusk must bypass the overview filter.
  const low = new THREE.Mesh(new THREE.BoxGeometry(110, 6, 80), wall.material);
  const tower = new THREE.Mesh(low.geometry, wall.material);
  low.geometry.setAttribute('surfaceData', new THREE.BufferAttribute(new Uint8Array(48), 2));
  low.geometry.computeBoundingSphere();
  tower.position.y = 120;
  const leaves = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial());
  leaves.material.userData.canopy = true;
  scene.add(low, tower, leaves);
  const marker = {}, clearColor = new THREE.Color(0x123456);
  let alpha = 1, fail = false, filtered = true, captures = 0;
  target = marker;
  Object.assign(renderer, {
    getClearColor: c => c.copy(clearColor), getClearAlpha: () => alpha,
    setClearColor(c, a) { clearColor.set(c); alpha = a; },
    state:{buffers:{depth:{setMask(){}}}},
    render(_, eye) {
      captures++;
      assert.equal(low.layers.test(eye.layers), !filtered);
      assert.equal(leaves.layers.test(eye.layers), !filtered);
      assert(tower.layers.test(eye.layers) && wall.layers.test(eye.layers));
      if (fail) throw Error('failed reflection');
    }
  });
  camera.aspect = 16/9; // Return from the portrait cloud test to the wide flight view.
  camera.position.y = 5200;
  state.darkness = 0;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.autoUpdate = renderer.xr.enabled = true;
  sky.visible = false;
  const capture = () => {
    camera.updateProjectionMatrix();
    atmosphere.prepareReflection(camera);
  };
  const near = wall.material;
  const shade = new THREE.Texture(), distant = overviewMaterial(shade);
  atmosphere.shadeSurfaces(new THREE.Mesh(undefined,distant));
  const aerial = {
    uniforms:{}, vertexShader:THREE.ShaderLib.standard.vertexShader,
    fragmentShader:THREE.ShaderLib.standard.fragmentShader,
  };
  distant.onBeforeCompile(aerial,renderer);
  assert.equal(aerial.uniforms.islandShade.value, shade);
  assert.match(aerial.fragmentShader,/coastalAir\(airWorld-cameraPosition/);
  assert.match(aerial.fragmentShader,/directSunAt\(airWorld\)/);
  assert(overviewAvailable(camera,320,0));
  assert(!overviewAvailable(camera,2400,0));
  assert(!overviewAvailable(camera,320,.01));
  assert(!overviewAvailable(new THREE.OrthographicCamera(),320,0));
  assert.throws(() => drawOverview(scene,near,distant,() => {
    assert.equal(tower.material,distant);
    assert.equal(low.material,distant);
    assert.equal(wall.material,near);
    throw Error('interrupted overview');
  }), /interrupted overview/);
  assert.equal(low.material,near);
  assert.equal(tower.material,near);
  fail = true;
  assert.throws(capture, /failed reflection/);
  assert.equal(target, marker);
  assert(renderer.xr.enabled && renderer.shadowMap.autoUpdate && renderer.shadowMap.needsUpdate);
  assert(sea.visible && !sky.visible && low.layers.test(camera.layers) && leaves.layers.test(camera.layers));
  assert.equal(clearColor.getHex(), 0x123456);
  assert.equal(alpha, 1);
  fail = false;
  capture();
  capture();
  assert.equal(captures, 2);
  filtered = false;
  camera.zoom = 6;
  assert(!overviewAvailable(camera,320,0));
  capture();
  camera.zoom = 1;
  filtered = true;
  capture();
  state.darkness = .6;
  filtered = false;
  capture();
  state.darkness = 0;
  camera.position.y = 210;
  assert(!overviewAvailable(camera,320,0));
  capture();
  assert.equal(captures, 6);
  assert.equal(atmosphere.mirrorStats().widePasses, 3);
  atmosphere.invalidateReflection();
  capture();
  capture();
  assert.equal(captures, 7);
  // An entry renders the moving sky and waves alone. The two water
  // surfaces must share the disabled sampler and subsequent fade.
  const coast=sea.children.find(node=>node.material?.name==='岸带水面');
  for(let attempt=0;attempt<2;attempt++){
    const before=atmosphere.mirrorStats().passes;
    atmosphere.setCityReflection(false);
    capture();
    assert.equal(atmosphere.mirrorStats().passes,before);
    assert.equal(atmosphere.mirrorStats().blend,0);
    assert.equal(coast.material.uniforms.tDiffuse.value,null);
    assert.equal(coast.material.uniforms.cityReflection,sea.material.uniforms.cityReflection);
    atmosphere.setCityReflection(true);
    assert.equal(coast.material.uniforms.tDiffuse.value,sea.getRenderTarget().texture);
    sample('cloudless',.016);
    capture();
    assert.equal(atmosphere.mirrorStats().passes,before+1);
    assert(atmosphere.mirrorStats().blend>0 && atmosphere.mirrorStats().blend<1);
    for(let i=0;i<8;i++)sample('cloudless',.05);
    assert.equal(atmosphere.mirrorStats().blend,1);
  }
  distant.dispose();
  shade.dispose();
  console.log(JSON.stringify(rows,null,2));
} finally {
  THREE.TextureLoader.prototype.loadAsync = originals.load;
  Object.assign(globalThis, {fetch:originals.fetch, matchMedia:originals.matchMedia});
  await server.close();
}
