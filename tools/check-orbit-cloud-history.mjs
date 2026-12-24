import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { createServer } from 'vite';

const originalLoad = THREE.TextureLoader.prototype.loadAsync;
const originalFetch = globalThis.fetch;
const originalMatchMedia = globalThis.matchMedia;
const local = (name) => new URL('../' + name, import.meta.url);
THREE.TextureLoader.prototype.loadAsync = async file => {
  assert.equal(file,'/art/cloud-weather.webp');
  const bytes = readFileSync(local('public'+file));
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  return new THREE.Texture();
};
globalThis.fetch = async file => new Response(readFileSync(local('public'+file)));
const hardware=Object.getOwnPropertyDescriptor(navigator,'hardwareConcurrency');

const vite = await createServer({configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true, ws:false, hmr:false,watch:null}});
try {
  const load = path => vite.ssrLoadModule('/src/'+path);
  const { createClouds } = await load('clouds.js');
  const { createIslandPanorama } = await load('island-panorama.js');
  const { FreeCamera } = await load('free-camera.js');
  const { astronomyDay,sampleCelestialTime } = await load('celestial-clock.js');
  const { xiamen: coast } = JSON.parse(readFileSync(local('public/geo/islands.json')));
  const bounds = JSON.parse(readFileSync(local('public/geo/manifest.json')));
  const day = astronomyDay(new Date('2026-11-27T14:44:00+08:00'));
  const astronomy = sampleCelestialTime(day,884);
  const round = (number, places=3) => +number.toFixed(places);
  const reports=[];
  // Explicit device cases, independent of CI worker CPU count.
  for(const [cores,coarse,columns] of [[8,false,[0,208,416,624]],[4,false,[0,192,384]],[8,true,[0,192,384]]]){
  Object.defineProperty(navigator,'hardwareConcurrency',{value:cores,configurable:true});
  globalThis.matchMedia = query => ({matches:coarse && query==='(pointer:coarse)'});
  const trace = [];
  async function measure(mode, preset='cumulus') {
    const calls=[];
    const targetIds=new Map();
    let target=null;
    // Execute the product scheduler and composition code. Collect actual
    // shader inputs without issuing WebGL calls or decoding texture pixels.
    const renderer={
      extensions:{has:()=>true},
      getRenderTarget:()=>target,
      setRenderTarget(next){target=next;},
      render(mesh){
        const { uniforms, name }=mesh.material;
        if(target && !targetIds.has(target))targetIds.set(target,targetIds.size);
        calls.push(name==='海上云层体积采样'?{
          kind:'march',id:targetIds.get(target), width:target.width,height:target.height,
          scissor:target.scissor.toArray(),scissorTest:target.scissorTest,
          eye:uniforms.eye.value.toArray(),focus:uniforms.cloudFocus.value.toArray(),
          time:uniforms.clockSeconds.value, cover:uniforms.airCover.value,
          base:uniforms.airBase.value,depth:uniforms.airHeight.value,wind:uniforms.airWind.value.toArray(),
        }:{kind:'composite',mix:uniforms.historyMix.value});
      },
    };
    const camera = new THREE.PerspectiveCamera(55,1120/680,.55,82000);
    const free = new FreeCamera(camera,{heightAt:()=>0,bounds});
    const orbit = createIslandPanorama(coast,bounds);
    const scene = new THREE.Scene(), clouds = await createClouds(scene,renderer);
    const fov = orbit.frameFov(camera.aspect);
    const state = { time:0,minute:884,cloud:preset==='clear'?.12:.49,mist:preset==='clear'?.045:.12,rain:0,wind:{x:.65,z:-.1},celestial:astronomy };
    let orbitSeconds=90;
    for(let frame=0;frame<26;frame++){
      const real=mode==='gap' && frame===19 ? .5 : 1/30;
      const dt=Math.min(.13,real);
      const moving = mode!=='still';
      if (moving && frame) orbitSeconds+=real;
      if (mode==='cut' && frame===19) orbitSeconds+=30;
      const pose=orbit.sample(orbitSeconds,camera.aspect);
      if(!frame)free.goTo({...pose,fov});
      else {
        if (mode!=='yawOnly') free.position.copy(pose.position);
        free.angle.y=-pose.heading;
      }
      free.apply();
      state.time+=dt;
      state.minute=884+state.time*3/60;
      state.wind.x=.65+.48*Math.sin(state.time/76);
      state.wind.z=-.46+.36*Math.sin(state.time/92);
      calls.length=0;
      clouds.update(dt,camera,state,astronomy.sun.direction,astronomy.moon.direction,0,false);
      const shot=calls.find(call=>call.kind==='march');
      assert.ok(shot);
      const u=clouds.screen.material.uniforms;
      clouds.compositeScene({texture:new THREE.Texture(),depthTexture:new THREE.Texture()});
      const composite=calls.at(-1);
      const dist=depth=>{
        // Upper bound for a transverse displacement, at the image centre.
        const travel=new THREE.Vector3().copy(u.lastTravel.value).cross(camera.getWorldDirection(new THREE.Vector3())).length();
        return round(680/(2*Math.tan(THREE.MathUtils.degToRad(fov)/2)) *
                   Math.abs(Math.atan(travel/depth)-Math.atan(travel/3000)));
      };
      const rayY=camera.getWorldDirection(new THREE.Vector3()).y;
      const midCover=clouds.field.upperCover.value.x;
      const midBase=Math.max(2700,shot.base+1.91*shot.depth+180);
      const midTop=midBase+240+490*midCover;
      const iceAltitude=Math.max(4600,midTop+800);
      trace.push({mode,preset,frame,dt,real,pose:camera.position.toArray(),fov,inLayer:clouds.inLayer,march:shot,
        historyMix:u.historyMix.value, compositeMix:composite.mix, sameTexture:u.cloudLight.value===u.lastLight.value,
        previousTravelM:round(u.lastTravel.value.length()),currentTravelM:round(u.eyeTravel.value.length()),
        residualPixelsIfActualDepthM:{at600:dist(600),at1200:dist(1200)},
        centreRayPlaneDistanceM:{ice:round((iceAltitude-camera.position.y)/rayY),middleTop:round((midTop-camera.position.y)/rayY),lowTop:round((shot.base+1.91*shot.depth-camera.position.y)/rayY)},
        middleCover:midCover,highCover:clouds.field.upperCover.value.y});
    }
  }
  for(const preset of ['clear','cumulus']) for(const mode of ['still','yawOnly','orbit','gap','cut'])await measure(mode,preset);
  for(const row of trace)assert.equal(row.historyMix,row.compositeMix);
  const at=(mode,frame,preset='cumulus')=>trace.find(r=>r.preset===preset&&r.mode===mode&&r.frame===frame);
  for(const preset of ['clear','cumulus']) {
    const cycle = columns.map((_,i)=>at('still',i+1,preset).march);
    assert.equal(new Set(cycle.map(f=>f.time)).size,1);
    assert.equal(new Set(cycle.map(f=>f.id)).size,1);
    assert.deepEqual(cycle.map(f=>f.scissor[0]),columns);
  }
  const gap=at('gap',19), orbit=at('orbit',19), cut=at('cut',19);
  assert.equal(at('yawOnly',18).previousTravelM,at('still',18).previousTravelM);
  if(gap.march.scissorTest) {
    // Reference implementation reuses both atlases through a sub-cut camera jump.
    assert.ok(gap.previousTravelM>orbit.previousTravelM+100);
  } else {
    assert.equal(gap.sameTexture,true);
    assert.equal(gap.historyMix,1);
    assert.ok(gap.previousTravelM<.01);
  }
  assert.equal(cut.march.scissorTest,false);
  assert.equal(cut.sameTexture,true);
  assert.equal(cut.historyMix,1);
  const selected=[at('still',18),at('yawOnly',18),at('orbit',18),at('gap',19),at('cut',19)];
  reports.push({cores,coarse,
    sourceSha256:Object.fromEntries(['clouds.js','island-panorama.js','game.js'].map(name=>[
      name,createHash('sha256').update(readFileSync(local('src/'+name))).digest('hex')])),
    viewport:[1120,680],mode:'clear or cumulus settled, fixed daylight direction',
    estimatedReprojectionDisagreement:'synthetic single-feature depths of 600 m or 1200 m vs a 3000 m stored mean, pixels near centre',
    selected,trace,
  });
  }
  console.log(JSON.stringify(reports,null,2));
} finally {
  if(hardware)Object.defineProperty(navigator,'hardwareConcurrency',hardware);
  else delete navigator.hardwareConcurrency;
  await vite.close();
  THREE.TextureLoader.prototype.loadAsync=originalLoad;
  globalThis.fetch=originalFetch;
  globalThis.matchMedia=originalMatchMedia;
}
