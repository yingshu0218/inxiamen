import {pageRenderer} from './page-renderer.js';
import { loadBatch, paintProgress } from './launch-progress.js';
import {regionalTerrain} from './regional-terrain.js';
import {releaseBindings} from './render-memory.js';
import * as THREE from 'three';
import { loadGeography } from './geography.js';
import { createAtmosphere, prepareAtmosphere, lightPresetMinute } from './atmosphere.js';
import { createAircraft } from './aircraft.js';
import { resolutionBudget, frameSamples, phaseSamples } from './render-budget.js';
import { createScenery, prepareScenery } from './scenery.js';
import { drawOverview, overviewAvailable, overviewMaterial } from './overview-material.js';
import { Flight } from './flight.js';
import { AirlinerArrival } from './airliner-arrival.js';
import { FlightCamera } from './view.js';
import { createIslandPanorama } from './island-panorama.js';
import { fitIslandView } from './free-camera.js';
import { routeHeading, routePoint, runway, selectedFlightPlace } from './route.js';
import { createNightBloom } from './night-bloom.js';
import { createHelicopter, helicopterViews } from './helicopter.js';
import { createAirTraffic, formatTrafficTime } from './air-traffic.js';
import { aircraftLightPhase, aircraftLightProfiles, createAircraftLights } from './aircraft-lights.js';
import { createPublicTransport, createAirTransportProvider } from './public-transport.js';
import { metroMapCoverage } from './metro-one.js';
import { engageDetachedFlight } from './airport-flight-motion.js';

const trafficStartMinute = 14 * 60 + 44;

export async function createGame(host, sound, onFrame, onArrival, loading, startInPanorama=false) {
  const startup = {};
  let stages=startup, sequence=0;
  function beginEntry(){
    const launch=performance.getEntriesByName('xm-launch').at(-1)?.startTime;
    stages={launch,entry:performance.now(),sequence:++sequence,reused:sequence>1};
    if(sequence===1)Object.assign(stages,startup);
  }
  const context={lost:false,losses:0,restores:0,released:0};
  const stage = name => {
    stages[name] = performance.now();
    if (stages !== startup) return;
    loading(name);
    if (['fields','shores','sky','assetsReady','blocks','landmarks','skyline','vegetation'].includes(name))
      return paintProgress();
  };
  stage('module');
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  const mobile = matchMedia('(pointer:coarse)').matches;
  const renderScene = createNightBloom(renderer, mobile);
  const baseRatio = Math.min(devicePixelRatio, mobile ? 1.45 : 1.65);
  const budget=resolutionBudget(baseRatio);
  const samples=frameSamples(), phases=phaseSamples();
  const stampFrames=frameSamples(), callbackFrames=frameSamples();
  let lastSubmit=0;
  const resetStats=()=>{
    samples.reset();stampFrames.reset();callbackFrames.reset();phases.reset();
    lastSubmit=0;
  };
  const diagnostics=new URLSearchParams(location.search).has('streamStats');
  renderer.setPixelRatio(baseRatio);
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '可拖动视角的厦门三维飞行场景');
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(55, 1, 0.55, 82000);
  let geo, scenery, atmosphere, aircraft, flight, panorama;
  let streetFinish, distantFinish, usingOverview=false, overviewPasses=0;
  const startupController = new AbortController();
  try {
    stage('renderer');
    // Overlap skyline decompression and district textures with terrain work.
    const launch = {
      optimized: true, stage,
      terrain: fraction => loading('groundBytes', fraction),
      city: fraction => loading('buildingBytes', fraction),
      roads: fraction => loading('roadBytes', fraction),
    };
    const assets = prepareScenery(undefined, renderer.capabilities.maxTextureSize, mobile,
      fraction => loading('cityFiles', fraction), launch);
    assets.catch(()=>{}); // createScenery awaits the same promise and reports the error.
    // The sky's environment convolution needs no terrain. Keep the GPU
    // working while the larger ground and building packets are decoded.
    const [terrain, skyAssets] = await Promise.all([
      loadGeography(renderer, runway, {
        packed: true, launch, onProgress: fraction => loading('terrainFiles', fraction),
      }),
      prepareAtmosphere(scene,renderer,startupController.signal),
    ]);
    geo = terrain;
    panorama = createIslandPanorama(geo.islands.xiamen, geo.bounds);
    stage('terrain');
    scene.add(geo.group);
    atmosphere=await createAtmosphere(scene,geo,renderer,skyAssets);
    await stage('sky');
    let uploadedAt = performance.now();
    for (const [i, texture] of geo.groundTextures.entries()) {
      renderer.initTexture(texture);
      loading('textures', (i+1) / geo.groundTextures.length);
      if (performance.now() - uploadedAt > 40) {
        await paintProgress();
        uploadedAt = performance.now();
      }
    }
    function prepareMaterials(city,glass,facade,occlusion,roofs){
      streetFinish=city;
      distantFinish=overviewMaterial(occlusion);
      // Start linking the largest programs while the CPU builds landmarks.
      // No draw, shader-status query or extra render target is needed here.
      renderer.initTexture(occlusion);
      if (roofs) renderer.initTexture(roofs);
      Object.assign(facade,atmosphere.facadeSky);
      const surfaces=new THREE.Group();
      const local=new THREE.Mesh(undefined,city), distant=new THREE.Mesh(undefined,distantFinish);
      surfaces.add(local,distant,new THREE.Mesh(undefined,glass));
      atmosphere.shadeSurfaces(scene);
      atmosphere.shadeSurfaces(surfaces);
      // Compile only the likely first variant. This is just a warm-up, the
      // real eye, backing size and daylight are rechecked at every draw.
      let warmDistant=false;
      if (startInPanorama && host.clientHeight && host.clientWidth) {
        const aspect=host.clientWidth/host.clientHeight;
        const eye=new THREE.PerspectiveCamera(panorama.frameFov(aspect),aspect);
        eye.position.copy(panorama.sample(0,aspect).position);
        warmDistant=overviewAvailable(eye,host.clientHeight*baseRatio,0);
      }
      surfaces.remove(warmDistant ? local : distant);
      renderer.compile(scene,camera);
      renderer.compile(surfaces,camera,scene);
      renderer.getContext().flush();
      stage('linkQueued');
    }
    let lastPaint = performance.now();
    function onLandmarks(fraction) {
      // Report completed sites, not elapsed time. Only throttle the repaints.
      loading('sites', fraction);
      if (performance.now() - lastPaint < 120 && fraction < 1) return;
      lastPaint = performance.now();
      return paintProgress();
    }
    scenery=await createScenery({scene,geo,runway,mobile,assets,stage,prepareMaterials,onLandmarks,
      maxTextureSize:renderer.capabilities.maxTextureSize});
    stage('world');
    scenery.bindFacadeSky(atmosphere.facadeSky);
    atmosphere.shadeSurfaces(scene);
  } catch (error) {
    startupController.abort();
    renderer.dispose();
    throw error;
  }
  const outer=regionalTerrain(geo,scene,atmosphere.shadeSurfaces);
  const allowDistant=new URLSearchParams(location.search).get('farTerrain')!=='0';
  const allowOuter=new URLSearchParams(location.search).get('rim')!=='0';
  if (diagnostics) {
    Object.defineProperty(canvas,'resetFrameStats',{value:resetStats});
    Object.defineProperty(canvas,'streamingStats',{value:()=>({
      ...scenery.streaming.stats(), terrain:geo.terrainStats?.(),outer:outer.stats(), mirror:atmosphere.mirrorStats(), context:{...context}, stages:{...stages}, startup:{...startup}, frames:samples.read(), callbackFrames:callbackFrames.read(), stampFrames:stampFrames.read(),
      phases:phases.read(), budget:budget.read(),
      documentStart:performance.timeOrigin,navigation:performance.getEntriesByType('navigation')[0]?.type,
      overviewPasses, shadows:renderer.shadowMap.enabled, ratio:renderer.getPixelRatio(), maxTextures:renderer.capabilities.maxTextures,
      direction:camera.rotation.toArray(), minute:atmosphere.state.minute,
      localDate:atmosphere.state.day.localDate,seconds:localSeconds(),target:watched?.id,
      camera:camera.position.toArray(), fov:camera.getEffectiveFOV(),
      canvasHeight:canvas.height, rendererGeometries:renderer.info.memory.geometries,
      rendererTextures:renderer.info.memory.textures,
    })});
  }
  host.replaceChildren(canvas);
  const traffic = createAirTraffic(scene);
  const helicopter = createHelicopter(scene, atmosphere.facadeSky);
  atmosphere.shadeSurfaces(helicopter.group);
  const helicopterPhase = aircraftLightPhase(helicopter.target.id);
  const aircraftLights = createAircraftLights(scene);
  const transport = createPublicTransport();
  transport.register('air', createAirTransportProvider(traffic, helicopter));
  for(const mode of ['ferry','train','walk','vessel'])transport.register(mode,scenery[mode]);
  for (const mode of ['bus', 'taxi']) transport.register(mode, scenery.roadTraffic[mode]);
  for (const mode of ['metro', 'brt']) transport.register(mode, scenery.railTraffic[mode]);
  const rig = new FlightCamera(camera, aircraft, geo, canvas, scenery.obstacleHeight),
    input = { roll: 0, pitch: 0, throttle: 0, brake: false };
  let touring, arrival;
  async function selectAircraft(airliner, airline, progress) {
    if (airliner) progress('approach');
    if (airliner && !arrival) {
      const [plane]=await loadBatch([
        import('./dreamliner.js').then(({createDreamliner})=>createDreamliner(airline)),outer.ensure(),
      ], fraction => progress('approachFiles', fraction));
      atmosphere.shadeSurfaces(plane.group);
      arrival={plane,flight:new AirlinerArrival(plane.groundClearance),airline};
    } else if(airliner){
      await outer.ensure();
      progress('approachFiles');
    } else if (!airliner && !touring) {
      const plane = createAircraft();
      atmosphere.shadeSurfaces(plane.group);
      touring = { plane, flight: new Flight(geo, scenery, plane.groundClearance) };
    }
    if (airliner && arrival.airline !== airline) {
      await arrival.plane.setAirline(airline);
      arrival.airline = airline;
    }
    if (airliner) arrival.flight.airline = airline;
    if (aircraft) scene.remove(aircraft.group);
    const selected = airliner ? arrival : touring;
    aircraft = selected.plane;
    flight = selected.flight;
    rig.aircraft = aircraft;
    scene.add(aircraft.group);
  }
  let running = false,
    paused = false,
    cabinOnly = false,
    arrivalShown = false,
    lastTime = 0,
    lastEntry = 0,
    tick = 0;
  let flybyEnd=0, flybyRate=1, departureStation=null;
  let approachViewsReady = false;
  let orbiting = false, orbitTime = 0, orbitHeading = 0, overviewWeather = false;
  // Arrival and panorama have different defaults. An explicit selection
  // (including a random draw) follows the viewer across route changes.
  let chosenWeather;
  function setWeather(mode) {
    chosenWeather = mode;
    atmosphere.state.mode = mode ?? (overviewWeather ? 'clear' : flight?.airliner ? 'cumulus' : 'natural');
  }
  function placePanorama(initial = false) {
    const free = rig.free;
    const fov = panorama.frameFov(camera.aspect);
    const pose = panorama.sample(orbitTime, camera.aspect);
    if (initial) free.goTo({ ...pose, fov });
    else {
      free.position.copy(pose.position);
      const delta = pose.heading - orbitHeading;
      const yaw = Math.atan2(Math.sin(delta), Math.cos(delta));
      free.angle.y -= yaw;
      if (free.referenceFov !== fov)
        free.fov = THREE.MathUtils.clamp(fov + free.fov - free.referenceFov, 24, Math.max(94, fov));
      free.referenceFov = fov;
      free.reference.set(pose.tilt, -pose.heading, 0, 'YXZ');
    }
    orbitHeading = pose.heading;
  }
  let watchMode = null, watchId = null, watched = null, returnView = null, mapOpen = false, clockDay = 0;
  const helicopterCamera = { rotorcraft: true, setCameraMode() {} };
  const chaseAircraft = { chaseScale: 5, setCameraMode() {} };
  const away = () => rig.free.active || watchId !== null;
  let tourRate = 1;
  const helicopterTour = () => !flight && watched?.rotorcraft;
  const inFlyby=()=>flybyEnd>0 && flight.autopilot && (returnView?.mode ?? rig.mode)==='aerial' && flight.progress<flybyEnd;
  const localSeconds = () => clockDay * 86400 + atmosphere.state.minute * 60;
  function syncAutonomy() {
    if (flight && (away() || mapOpen)) engageDetachedFlight(flight);
  }
  let width, height;
  const resize = () => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h || (w===width && h===height)) return false;
    width=w; height=h;
    // Keep the first render allocation within the same pixel budget as HDR.
    // Later frames may raise the ratio if there is measured headroom.
    const cap=Math.max(.85,Math.sqrt(2900000/(w*h)));
    if(renderer.getPixelRatio()>cap)renderer.setPixelRatio(cap);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    return true;
  };
  const observer=new ResizeObserver(() => {
    if(!resize())return;
    if (orbiting) placePanorama();
    if (!cabinOnly && !context.lost && !context.cached) preview();
  });
  observer.observe(host);
  resize();
  const lifecycle=pageRenderer(canvas,context,{
    release(){
      renderer.setAnimationLoop(null);
      scenery.releaseView();
      const count=releaseBindings([scene,touring?.plane.group,arrival?.plane.group]);
      // Outside a draw the shared overview material is detached.
      distantFinish.dispose();
      renderScene.releaseTargets();
      atmosphere.releaseTargets();
      renderer.renderLists.dispose();
      lastTime=0;
      return count + 1;
    },
    restore(){
      // Three installs its restore listener before our own.
      atmosphere.refreshEnvironment();
      renderer.shadowMap.needsUpdate=true;
      budget.reset();
      resetStats();
      lastTime=0;
      if(running){
        resize();
        preview();
        renderer.setAnimationLoop(frame);
      }
    },
  });
  function updateWatchCamera(target) {
    // Keep the camera above the actual alignment when the train enters a tunnel.
    if (target.viewKind === 'surface-trace') {
      const surface = geo.heightAt(target.x, target.z);
      const roof = scenery.obstacleHeight(target.x, target.z);
      rig.update({ ...target, altitude: Math.max(surface + 24, roof + 6) });
    } else rig.update(target);
  }
  function render(dt, lightSeconds = performance.now() / 1000, prepareOnly = false) {
    if(context.lost || context.cached)return;
    if(diagnostics){
      phases.begin();
      renderer.info.autoReset=false;
      renderer.info.reset();
    }
    if(!stages.firstDraw)stage('firstDraw');
    const free = rig.free.active;
    if (aircraft) {
      aircraft.group.position.set(flight.x, flight.altitude, flight.z);
      aircraft.group.rotation.set(flight.pitch, -flight.heading, -flight.bank, 'YXZ');
    }
    helicopter.update(atmosphere.state.time + dt);
    if (watched?.rotorcraft) watched = transport.getTarget(watchMode, watchId);
    const minuteBefore = atmosphere.state.minute;
    const viewer = away() ? camera.position : aircraft.group.position;
    // Update the live camera before the atmosphere computes view-dependent effects.
    if (free) rig.free.apply();
    else if (watched) updateWatchCamera(watched);
    else rig.update(flight);
    const region=outer.update(camera.position,free,!!flight?.airliner,allowOuter);
    if(free && region!==geo && rig.free.region!==region){
      // A shared pose beyond the main map can arrive before the elevation tile.
      const {x,y,z}=camera.position,b=geo.bounds;
      if(x<b.xmin || x>b.xmax || z<b.zmin || z>b.zmax){
        rig.free.position.y=Math.max(y,region.heightAt(x,z)+.45);
      }
    }
    const changed=rig.free.region!==region;
    rig.free.region=region;
    if(free && changed)rig.free.apply();
    geo.selectTerrain?.(camera,canvas.height,allowDistant);
    atmosphere.update(dt, camera, flight, viewer, overviewWeather,region);
    if(diagnostics)phases.mark('atmosphere');
    if(!stages.firstAtmosphere)stage("firstAtmosphere");
    if (atmosphere.state.minute < minuteBefore) clockDay++;
    const now = localSeconds();
    traffic.update(now, flight, atmosphere.state.rate);
    if(diagnostics)phases.trafficPart('air');
    scenery.update(dt, atmosphere.state.time, atmosphere.state.darkness, viewer, atmosphere.state.minute, now,
      overviewWeather && camera.position.y > 2400 ? panorama.centre : null, atmosphere.state.day.localDate, atmosphere.state, diagnostics ? phases.trafficPart : null);
    if (watchId !== null && !watched?.rotorcraft) {
      watched = transport.getTarget(watchMode, watchId);
      if (watched && watched.active !== false) updateWatchCamera(watched);
      else startFreeCamera();
    }
    if(diagnostics){phases.trafficPart('follow');phases.mark('traffic');}
    helicopter.detail(camera.position, watched?.rotorcraft && rig.mode === 'nose');
    scenery.updateView(dt,camera,canvas.height);
    if(diagnostics)phases.mark('stream');
    const darkness = atmosphere.state.darkness;
    aircraft?.update(dt, flight, darkness);
    aircraftLights.begin(camera, canvas.height, lightSeconds, darkness, traffic.activeCount + Number(!!aircraft) + Number(helicopter.group.visible));
    if (helicopter.group.visible) {
      aircraftLights.add(helicopter.group, aircraftLightProfiles.helicopter, helicopter.target, helicopterPhase);
    }
    if (aircraft) {
      const profile = flight.airliner ? aircraftLightProfiles.dreamliner : aircraftLightProfiles.touring;
      aircraftLights.add(aircraft.group, profile, flight, aircraftLightPhase(aircraft.group.name), aircraft.wingFlex);
    }
    traffic.addLights(aircraftLights);
    aircraftLights.finish();
    if(diagnostics)phases.mark('lights');
    if(!stages.firstScene)stage("firstScene");
    if (!prepareOnly) submitFrame();
  }
  function drawCity(draw) {
    const overview=overviewAvailable(camera, canvas.height, atmosphere.state.darkness);
    if (overview !== usingOverview) atmosphere.invalidateReflection();
    usingOverview=overview;
    if (!overview) return draw();
    overviewPasses++;
    return drawOverview(scenery.group, streetFinish, distantFinish, draw);
  }
  function drawScene() {
    renderScene(scene, camera, atmosphere.state.darkness, atmosphere.state.mist, atmosphere.clouds);
  }
  function submitFrame() {
    drawCity(drawScene);
    if(diagnostics){
      phases.mark('submit');
      phases.end(renderer);
      renderer.info.autoReset=true;
    }
  }
  async function enterView(progress) {
    // Settle the actual eye (including preset or helicopter) before sampling
    // the view. Keep simulation time fixed across both render passes.
    render(0, undefined, true);
    progress('scene');
    await paintProgress();
    if (context.lost) throw Error('WebGL context lost');
    drawCity(() => atmosphere.prepareReflection(camera));
    stage('firstReflection');
    progress('reflection');
    await paintProgress();
    if (context.lost) throw Error('WebGL context lost');
    submitFrame();
    running = true;
    onFrame();
    stage('submitted');
    // Let the submitted view reach the screen before queuing another
    // full city draw behind the 100% panel.
    requestAnimationFrame(() => {
      if (running && !context.lost && !context.cached) renderer.setAnimationLoop(frame);
    });
  }
  async function prepareApproachViews(progress) {
    // Facing the city for the first time uploads the coastal terrain, buildings and rail viaducts.
    // Visit the regular camera angles during loading so key input only changes the view.
    const scissor = renderer.getScissor(new THREE.Vector4());
    const scissorTest = renderer.getScissorTest();
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);
    try {
      const modes = ['rightWindow', 'leftWindow', 'chase'];
      for (const [i, mode] of modes.entries()) {
        rig.setMode(mode, flight);
        render(0);
        progress('windows', (i + 1) / modes.length);
        await paintProgress();
      }
      approachViewsReady = true;
    } finally {
      renderer.setScissor(scissor);
      renderer.setScissorTest(scissorTest);
    }
  }
  function frame(now) {
    // A browser can deliver an old rAF timestamp after a long main-thread
    // stall. Keep it for simulation, but measure actual callback cadence for
    // adaptation and time completed draws for the foreground frame report.
    const entered=performance.now();
    const measured=lastTime!==0;
    const interval=measured ? (entered-lastEntry)/1000 : 1/60;
    lastEntry=entered;
    const raw = measured ? (now - lastTime) / 1000 : 1 / 60;
    lastTime = now;
    if (!running) return;
    if (paused) {
      if (!cabinOnly && scenery.streaming.busy) {
        scenery.updateView(0,camera,canvas.height);
        drawCity(drawScene);
      }
      return;
    }
    const dt = Math.min(0.13, Math.max(0, raw));
    if (!cabinOnly) {
      // setPixelRatio resizes the backing canvas and discards its pixels.
      // Never change it after the only draw of this animation callback.
      const ratio=renderer.getPixelRatio();
      const target=budget.sample(interval,ratio);
      if(diagnostics)phases.frame(now,interval,ratio,target,entered,raw);
      if(target!==ratio){
        renderer.setPixelRatio(target);
        if(diagnostics)phases.resized();
      }
      if (orbiting) {
        orbitTime += Math.max(0, Math.min(raw, .5));
        placePanorama();
      } else if (rig.free.active) {
        const elapsed = Math.max(0, Math.min(raw, .5));
        const steps = Math.max(1, Math.ceil(elapsed * 60));
        for (let i = 0; i < steps; i++) rig.free.move(elapsed / steps);
      }
      const n = Math.max(1, Math.ceil(dt / (1 / 60)));
      // Close flybys slow the aircraft while the independent scenery clock keeps moving.
      const flightStep = dt / n * (inFlyby() ? flybyRate : 1);
      for (let i = 0; flight && i < n; i++) flight.update(flightStep, input, atmosphere.state.wind);
      render(dt * (helicopterTour() ? tourRate : flight?.playback || 1), now / 1000);
      if(diagnostics){
        const submitted=performance.now();
        if(measured && lastSubmit){
          samples.add((submitted-lastSubmit)/1000);
          callbackFrames.add(interval);
          stampFrames.add(raw);
        }
        lastSubmit=submitted;
      }
    }
    tick += dt;
    if (tick >= 0.1) {
      if (!away()) sound.update(flight, atmosphere.state, rig.mode);
      onFrame();
      tick = 0;
    }
    if (cabinOnly) return;
    if (!away() && !mapOpen && flight.arrived && !arrivalShown) {
      arrivalShown = true;
      onFrame();
      onArrival();
    }
  }
  function savePrimaryView() {
    if (returnView || !flight) return;
    const { mode, yaw, tilt, distance, fov, flybySubject } = rig;
    returnView = { mode, yaw, tilt, distance, fov, flybySubject };
    // A cockpit mesh may omit parts of the exterior. Restore them for the live world.
    aircraft.setCameraMode('chase');
    sound.quiet({ leaveCabin: true });
  }
  function returnToFlight() {
    if (!returnView) return;
    rig.clearPointers();
    rig.free.leave();
    watchMode = watchId = watched = null;
    rig.aircraft = aircraft;
    rig.setMode(returnView.mode, flight);
    Object.assign(rig, returnView);
    returnView = null;
    syncAutonomy();
  }
  function startFreeCamera() {
    if (rig.free.active) return;
    rig.clearPointers();
    savePrimaryView();
    watchMode = watchId = watched = null;
    rig.free.enter(outer.region);
    syncAutonomy();
    renderer.shadowMap.needsUpdate = true;
  }
  function takeOverPanorama() {
    orbiting = false;
    rig.free.name = null;
    onFrame();
  }
  function watchTransport(mode, id) {
    if (!id) {
      if (flight) returnToFlight();
      else startFreeCamera();
      preview();
      return;
    }
    const target = transport.getTarget(mode, id);
    if (!target || target.active === false) return false;
    orbiting = false;
    overviewWeather = false;
    savePrimaryView();
    rig.clearPointers();
    rig.free.leave();
    watchMode = mode;
    watchId = id;
    watched = target;
    chaseAircraft.chaseScale = target.chaseScale ?? { train:2.4, walk:.43, vessel:5, bus: 1.35, taxi: .85, metro: 4, brt: 1.5, ferry: 3.2, air: 5 }[mode];
    rig.aircraft = target.rotorcraft ? helicopterCamera : chaseAircraft;
    rig.setMode('chase', target);
    if (!target.rotorcraft) rig.yaw = .7;
    if (mode !== 'air') rig.tilt = .42;
    syncAutonomy();
    preview();
    return true;
  }
  function preview() {
    if (!running) return;
    render(0);
    onFrame();
  }
  function visit({ station, x, z, pose }) {
    orbiting = false;
    overviewWeather = false;
    if (pose) {
      startFreeCamera();
      rig.free.goTo({ ...pose, name: station?.name });
      renderer.shadowMap.needsUpdate = true;
      preview();
      return;
    }
    const view = station?.view;
    const region = outer.region;
    const base = station?.groundRelative ? region.heightAt(station.x, station.z) : 0;
    const portrait = THREE.MathUtils.clamp((.98 - camera.aspect) / .5, 0, 1);
    const isFlightStop = Number.isFinite(station?.distance) && !station.airliner;
    const position = view ? new THREE.Vector3(view.x, base + view.y, view.z) :
      isFlightStop ? routePoint(station.distance) : new THREE.Vector3(station?.x ?? x, 0, station?.z ?? z);
    const narrow = station?.portraitView;
    if (narrow) position.lerp(new THREE.Vector3(narrow.x, base + narrow.y, narrow.z), portrait);
    if (!view && !isFlightStop) position.y = Math.max(380, region.heightAt(position.x, position.z) + 190);
    else if (station.id === 'airport' || station.id === 'arrival') position.y = 240;
    position.y = Math.max(position.y, region.heightAt(position.x, position.z) + 2);
    const target = station?.lookAt ?? station;
    const focus = station?.portraitFocus;
    const targetX = target ? THREE.MathUtils.lerp(target.x, focus?.x ?? target.x, portrait) : position.x;
    const targetZ = target ? THREE.MathUtils.lerp(target.z, focus?.z ?? target.z, portrait) : position.z;
    const focusHeight = station?.focusHeight;
    const targetY = base + THREE.MathUtils.lerp(focusHeight ?? 0, focus?.y ?? focusHeight ?? 0, portrait);
    const fov = Math.min(94, (station?.fov ?? 55) + portrait * (station?.portraitFovBoost ?? 14));
    if (station?.frameIsland) fitIslandView(position,targetX,targetZ,targetY,fov,camera.aspect,geo.islands[station.frameIsland]);
    const dx = targetX-position.x, dz = targetZ-position.z;
    const range = Math.hypot(dx, dz);
    const aimAt = range > 5 && focusHeight !== undefined;
    const heading = aimAt ? Math.atan2(dx, -dz) : isFlightStop ? routeHeading(station.distance) : rig.free.heading;
    const tilt = aimAt ? Math.atan2(targetY-position.y, range) : station ? -.60 : -1.45;
    startFreeCamera();
    rig.free.goTo({ position, heading, tilt, fov, name: station?.name });
    renderer.shadowMap.needsUpdate = true;
    preview();
  }
  function setPaused(value, playArrivalAudio = false) {
    if (paused === value && cabinOnly === playArrivalAudio) return;
    paused = value;
    if(diagnostics)phases.reset();
    cabinOnly = playArrivalAudio;
    lastTime = 0;
    if (value) sound.quiet();
    else if (running) onFrame();
  }
  function setMinute(minute) {
    atmosphere.state.minute = minute;
  }
  function setMapOpen(value) {
    mapOpen = value;
    syncAutonomy();
  }
  function launchFree(point, preset, panoramaStart, progress = () => {}) {
    beginEntry();
    if (aircraft) scene.remove(aircraft.group);
    aircraft = flight = rig.aircraft = returnView = null;
    departureStation = null;
    flybyEnd = 0;
    tourRate = 1;
    watchMode = watchId = watched = null;
    mapOpen = paused = cabinOnly = false;
    lastTime = clockDay = tick = 0;
    budget.reset(); resetStats();
    traffic.resetClearances();
    atmosphere.reset();
    if(point.demoDay)atmosphere.state.day=point.demoDay;
    if (point.day && Number.isFinite(point.minute)) {
      atmosphere.state.day = point.day;
      setMinute(point.minute);
    } else if (preset) setMinute(lightPresetMinute(atmosphere.state.day, preset));
    sound.quiet();
    rig.free.leave();
    rig.free.rate = 1;
    resize();
    running = false;
    overviewWeather = panoramaStart !== undefined;
    setWeather(chosenWeather);
    if (point.helicopter) {
      helicopter.update(0);
      watchTransport('air', helicopter.target.id);
    } else if (!overviewWeather) visit(point);
    else {
      startFreeCamera();
      orbiting = panoramaStart.play;
      orbitTime = panoramaStart.seconds;
      placePanorama(true);
    }
    return enterView(progress);
  }
  async function launch(station, fresh = true, lightPreset, airline = 'xiamenair', { trafficDemo = false, initialView = null, progress = () => {} } = {}) {
    beginEntry();
    returnToFlight();
    rig.free.leave();
    watchMode = watchId = watched = null;
    mapOpen = false;
    orbiting = overviewWeather = false;
    await selectAircraft(station.airliner, airline, progress);
    progress('camera');
    await paintProgress();
    setWeather(chosenWeather);
    if (fresh) {
      rig.free.rate = 1;
      atmosphere.reset();
      clockDay = 0;
      traffic.resetClearances();
    }
    if (fresh && !lightPreset && (station.airliner || trafficDemo)) atmosphere.state.minute = trafficStartMinute;
    if (lightPreset) {
      const minute = lightPresetMinute(atmosphere.state.day, lightPreset);
      if (fresh) atmosphere.state.minute = minute;
      else setMinute(minute);
    }
    flight.spawnAt(station.distance);
    flybyEnd=station.flybyMetres ? station.distance+station.flybyMetres : 0;
    flybyRate=flybyEnd ? .25 : 1;
    departureStation=station.airliner ? null : station;
    sound.resetFlight(!!flight.airliner, flight);
    resize();
    if (station.airliner) {
      const mode = { '787-city': 'leftWindow', '787-harbor': 'rightWindow' }[station.id] || 'chase';
      if (!approachViewsReady && mode === 'chase' && flight.phase === 'approach') await prepareApproachViews(progress);
      else progress('windows');
      rig.setMode(mode, flight);
      if (station.id === '787-full') rig.reset(flight.heading, -1.15);
      if (['787', '787-short', '787-final'].includes(station.id)) {
        rig.reset(flight.heading, 2.64);
        rig.tilt = .16;
      }
      if (station.id === '787-taxi') rig.reset(flight.heading, 1.62);
    } else if (station.focusHeight !== undefined) {
      const portrait = THREE.MathUtils.clamp((.98 - camera.aspect) / .50, 0, 1);
      const target = station.lookAt ?? station, narrow = station.portraitFocus;
      const focus = narrow ? {x:THREE.MathUtils.lerp(target.x,narrow.x,portrait),
        z:THREE.MathUtils.lerp(target.z,narrow.z,portrait)} : target;
      const focusHeight = narrow ? THREE.MathUtils.lerp(station.focusHeight,narrow.y,portrait) : station.focusHeight;
      const bearing = Math.atan2(focus.x - flight.x, flight.z - focus.z);
      const range = Math.hypot(focus.x - flight.x, focus.z - flight.z);
      let framing = bearing;
      if (station.id === 'haicang') {
        // Both ends of a receding span fit best around their angular midpoint.
        const west = Math.atan2(station.x-324-flight.x, flight.z-station.z+7.7);
        const east = Math.atan2(station.x+324-flight.x, flight.z-station.z-7.7);
        framing = (west+east)*.5 - portrait*.023;
      }
      rig.setMode('aerial', flight);
      rig.reset(flight.heading, framing - flight.heading);
      rig.tilt = Math.atan2(focusHeight - flight.altitude - 1.8, range) - .036;
      rig.fov = station.fov + portrait * (station.portraitFovBoost ?? 7);
      if (station.followFocus) rig.flybySubject={x:focus.x,z:focus.z,y:focusHeight,end:flybyEnd};
    } else {
      const offset = { beach: .86, bridge: .82, wuyuan: 1.05 }[station.id] || 0;
      const portraitTurn = station.id === 'bridge'
        ? .245 * THREE.MathUtils.clamp((1.05 - camera.aspect) / .55, 0, 1) : 0;
      rig.setMode('chase', flight);
      rig.reset(flight.heading, offset + portraitTurn);
    }
    Object.assign(input, { roll: 0, pitch: 0, throttle: 0, brake: false });
    arrivalShown = false;
    running = false;
    paused = false;
    cabinOnly = false;
    lastTime = 0;
    budget.reset(); resetStats();
    // Set up the live flight for return-to-flight, without rendering and
    // requesting a full set of tiles at its spawn point before a preset.
    if(initialView) visit({station:initialView});
    await enterView(progress);
  }
  return {
    renderer,
    scene,
    camera,
    geo,
    rig,
    get flight() { return flight; },
    get watched() { return watched; },
    get watchId() { return watchId; },
    get trafficClock() { return formatTrafficTime(localSeconds()); },
    traffic,
    get departurePlace() { return selectedFlightPlace(departureStation, flight, inFlyby()); },
    get playbackRate() { return helicopterTour() ? tourRate : flight?.airliner ? flight.playback : inFlyby() ? flybyRate : null; },
    cyclePlayback() {
      if (helicopterTour()) tourRate = tourRate === 4 ? 1 : tourRate * 2;
      else if (flight?.airliner) flight.playback=flight.playback===4 ? 1 : flight.playback*2;
      else if (inFlyby()) flybyRate=flybyRate===1 ? .25 : flybyRate*2;
    },
    input,
    atmosphere,
    scenery,
    launch,
    launchFree,
    get orbiting() { return orbiting; },
    takeOverPanorama,
    visit,
    canVisit({ x, z }, mode) {
      if (mode === 'metro') return metroMapCoverage(geo.bounds, x, z);
      const { xmin, xmax, zmin, zmax } = outer.region.bounds;
      return x >= xmin && x <= xmax && z >= zmin && z <= zmax;
    },
    transport,
    formatTransportTime: formatTrafficTime,
    watchTransport,
    watchAircraft: id => watchTransport('air', id),
    detachCamera() {
      startFreeCamera();
      preview();
    },
    setMapOpen,
    setWeather,
    setMinute,
    setCityDay(day,minute){
      clockDay=0;
      atmosphere.state.day=day;
      setMinute(minute);
      traffic.resetClearances();
    },
    toggleExplore() {
      if (away() && flight) returnToFlight();
      else startFreeCamera();
      preview();
    },
    setPaused,
    freezePage:lifecycle.freeze,
    thawPage:lifecycle.thaw,
    dispose(){
      running=false;
      observer.disconnect();
      lifecycle.dispose();
      helicopter.dispose();
      outer.dispose();
      scenery.streaming.dispose();
      renderer.dispose();
      canvas.remove();
    },
    stop({retarget=false}={}) {
      orbiting = overviewWeather = false;
      running = false;
      renderer.setAnimationLoop(null);
      if(retarget)scenery.streaming.retarget();
      else scenery.releaseView();
      returnToFlight();
      rig.free.leave();
      watchMode = watchId = watched = null;
      setMapOpen(false);
      sound.quiet();
      sound.resetFlight();
      outer.clear();
      rig.free.region=geo;
    },
    preview,
    cycleCamera() {
      if (away() && !watched?.rotorcraft) return;
      const modes = watched?.rotorcraft ? helicopterViews : flight.airliner ? ['chase', 'rightWindow', 'leftWindow', 'aerial'] : ['chase', 'cockpit', 'aerial'];
      rig.setMode(modes[(modes.indexOf(rig.mode) + 1) % modes.length], watched ?? flight);
      if (paused || cabinOnly) render(0);
      onFrame();
    },
  };
}
