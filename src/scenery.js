import * as THREE from 'three';
import { loadBatch } from './launch-progress.js';
import { readResidentTrees } from './streaming/launch-base.js';
import { entryShade } from './streaming/flight-details.js';
import { cityRelief } from './city-relief.js';
import { buildBayYards } from './coast/bay-yards.js';
import { approachCityDarkness, updateStreetClimate } from './city-night-lighting.js';
import { MeshBatch, LampBatch, ObstacleIndex } from './scenery-mesh.js';
import { archMaterial } from './architecture-material.js';
import { buildGaoqiRoad } from './gaoqi-portals.js';
import { buildAirport } from './scenery-airport.js';
import { landmarkBatches } from './scenery-landmarks.js';
import { vegetate, maritime } from './scenery-life.js';
import { buildOutcrops } from './island-outcrops.js';
import { addGroves } from './scenery-groves.js';
import { bridgeCorridors } from './scenery-streets.js';
import { createStreetProvider, readStreetManifest } from './streaming/streets.js';
import { createSpatialStream } from './streaming/scheduler.js';
import { portTreeGap } from './coast/haitian.js';
import { createExpoProvider } from './parks/expo/stream.js';
import { updateLandmarkDetail, releaseLandmarkDetail } from './landmark-detail.js';
import { islandForeshore } from './gulangyu-neighborhoods.js';
import { applyGulangyuMaterials } from './landmark-gulangyu.js';
import { addSunlightVisitors } from './sunlight-visitors.js';

import { buildJinyuanStreet } from './jinyuan-street.js';
import { buildSiliGround } from './sili-community.js';
import { readRoofRelief } from './residential/roof-relief.js';
import { createCityProvider, readCityBase } from './streaming/city-provider.js';
import { addDistrictSigns, addOldTownSigns } from './old-town-signs.js';
import { createRoadTraffic } from './road-traffic.js';
import { createCommuteTraffic } from './commute-traffic.js';
import { commuteRoadNames } from './commute-model.js';
import { createEmergencyTraffic } from './emergency-traffic.js';
import { oldTownWalkers } from './old-town-walkers.js';
import { addRailwaySigns } from './landmark-railway.js';
import { addRailwayTrains } from './railway-traffic.js';
import { wucunCoaches } from './wucun-transit.js';
import { buildBrtScenery } from './brt-scenery.js';
import { addBrtTraffic } from './brt-traffic.js';
import { brtVehicleFactory } from './brt-vehicle.js';
import { createMetroProvider } from './metro-one.js';
import { northCrossingTransit } from './north-crossing-transit.js';
import { buildHuandao } from './coast/scenery.js';
import { addVenueSigns } from './venue-signs.js';
import { approachVegetationBlocked, createXianganApproachProvider } from './xiangan-expo/approach/scenery.js';

async function readBinary(path) {
  const response=await fetch(path);
  if(!response.ok) throw new Error('城市资源读取失败 '+path);
  return response.arrayBuffer();
}

async function readGroves(...paths) {
  const sources=await Promise.all(paths.map(readBinary));
  const stems=new Int16Array(sources.reduce((sum,b)=>sum+b.byteLength/2,0));
  let offset=0;
  for(const buffer of sources){
    stems.set(new Int16Array(buffer),offset);
    offset+=buffer.byteLength/2;
  }
  return stems;
}

async function readTrees(optimized) {
  if (optimized) {
    const cells = await readResidentTrees().catch(() => null);
    if (cells) return {cells};
  }
  const [packed, banks] = await Promise.all([
    readGroves('/scenery/canopies.bin','/geo/hill-canopies-d8347b039aa8.bin',
      '/geo/understorey-f11066b92fc1.bin','/geo/ridge-gardens.bin'),
    readGroves('/geo/lake-canopies.bin','/geo/bay-canopies.bin'),
  ]);
  return {packed, banks};
}

export function prepareScenery(bakeStreets, maxTextureSize, mobile=false, onProgress, launch) {
  const base=readCityBase(launch?.city);
  return loadBatch([
    base,
    readRoofRelief(maxTextureSize),
    readStreetManifest(bakeStreets, launch?.roads, launch?.details),
    readTrees(launch?.optimized),
    readBinary('/scenery/gulangyu-cover.bin'),
    new THREE.TextureLoader().loadAsync('/scenery/canopy-atlas.webp'),
    launch?.details ? entryShade(launch.details) : new THREE.TextureLoader().loadAsync('/scenery/island-shade.webp'),
    new THREE.TextureLoader().loadAsync('/scenery/old-town-signs.webp'),
    new THREE.TextureLoader().loadAsync('/scenery/hubin-reflection.webp'),
    new THREE.TextureLoader().loadAsync('/scenery/sunlight-inscriptions.png'),
    new THREE.TextureLoader().loadAsync('/scenery/sunlight-granite.webp'),
    base.then(city=>cityRelief(city,mobile,maxTextureSize)),
  ], onProgress);
}

export async function createScenery({ scene, geo, runway, mobile = false, maxTextureSize, assets = prepareScenery(undefined,maxTextureSize,mobile), stage = () => {}, prepareMaterials, onLandmarks, bakeCourts }) {
  const group = new THREE.Group();
  group.name = '厦门城市与滨海地标';
  const darkness = { value: 0 }, minute = { value: 0 };
  const climate={value:new THREE.Vector4(1,1,1,0)};
  const lamps = new LampBatch(),
    obstacles = new ObstacleIndex();
  const [cityBase, roofAtlas, streets, trees, coastalCover, atlas, occlusion, signAtlas, reflection, inscriptionMask, graniteDetail, relief] = await assets;
  await stage('assetsReady');
  inscriptionMask.anisotropy = 4;
  graniteDetail.wrapS = graniteDetail.wrapT = THREE.RepeatWrapping;
  graniteDetail.anisotropy = 4;
  const roofRelief = roofAtlas?.supports(cityBase.manifest,maxTextureSize) ? roofAtlas : null;
  const facade = {facadeView: {value: reflection}};
  const cityLight = {relief, sky:facade, seconds:{value:0}};
  const material = applyGulangyuMaterials(archMaterial(darkness, minute, undefined, climate, roofRelief?.texture, occlusion, cityLight), inscriptionMask, graniteDetail);
  reflection.colorSpace = THREE.SRGBColorSpace;
  reflection.wrapS = THREE.RepeatWrapping;
  reflection.anisotropy = 4;
  const broadcastMaterial = archMaterial(darkness, minute, facade, climate);
  // R is shared contact shading, G is island cover. Low-memory devices
  // omit only the optional proximity channel (B then samples as zero).
  if (mobile) occlusion.format=THREE.RGFormat;
  const groundMaterials = new Map();
  if(geo.uniforms)geo.uniforms.cityRelief=relief;
  if (geo.group)
    geo.group.traverse((node) => {
      const mat = node.material;
      if (!mat?.isMeshStandardMaterial || groundMaterials.has(mat)) return;
      groundMaterials.set(mat, [mat.aoMap, mat.aoMapIntensity]);
      mat.aoMap = occlusion;
      mat.aoMapIntensity = 0.79;
      mat.needsUpdate = true;
    });
  prepareMaterials?.(material,broadcastMaterial,facade,occlusion,roofRelief?.texture);
  const frame = buildAirport(group, geo, runway, material, lamps, obstacles);
  buildGaoqiRoad(group, geo, material, lamps, obstacles);
  const signs = [], cliffPlantings = [];
  const batches = landmarkBatches(group, geo, material, lamps, obstacles, signs, broadcastMaterial, cliffPlantings);
  let step = batches.next();
  while (!step.done) {
    if (onLandmarks) await onLandmarks(step.value);
    step = batches.next();
  }
  const roads = step.value;
  buildJinyuanStreet(group,geo,material,obstacles,signs,cliffPlantings);
  buildSiliGround(group,geo,material,obstacles,signs,cliffPlantings);
  const lightSigns = addOldTownSigns(group, signs, signAtlas);
  const railwaySigns = addRailwaySigns(group);
  const districtSigns = addDistrictSigns(group, signs);
  const venueSigns = addVenueSigns(group, signs, maxTextureSize);
  await stage('blocks');
  const brtSigns = buildBrtScenery(group, geo, material, lamps, obstacles);
  buildHuandao(group, geo, material, lamps, obstacles);
  buildBayYards(group, geo, material, obstacles);

  const bridgeFootprint = bridgeCorridors(roads.filter((road) => road.carOffsets)
    .flatMap((road) => road.metro ? [road, road.metro, road.northernDeck] : [road]));
  const context = {group,geo,frame,material,roofRelief,obstacles,bridgeFootprint,lamps,roads,darkness,climate};
  await stage('landmarks');
  const { provider:streetProvider, blocks:roadVegetationBlocked } = await createStreetProvider(context,streets);
  stage('streets');
  const cityProvider=await createCityProvider(context,cityBase);
  await stage('skyline');
  const expoProvider = createExpoProvider(context);
  const xianganApproach = createXianganApproachProvider(context);
  const streaming=createSpatialStream(group,[streetProvider,cityProvider,expoProvider,xianganApproach],{mobile});
  const islandCover = new Int16Array(coastalCover), shoreline = new MeshBatch();
  islandForeshore(shoreline, islandCover, geo, obstacles);
  const rocks = shoreline.finish(group, material, '鼓浪屿岸礁');
  if (rocks) rocks.castShadow = rocks.receiveShadow = true;
  const rockGap=buildOutcrops(group,geo,material,obstacles);
  const vegetationBlocked=(x,z,padding)=>roadVegetationBlocked(x,z,padding) ||
    approachVegetationBlocked(x,z,padding) || portTreeGap(geo,x,z,padding) || rockGap(x,z);
  context.groveMaterial = addGroves(group, geo, trees, islandCover, atlas, darkness, frame, obstacles, cliffPlantings, vegetationBlocked, relief);
  context.vegetationBlocked = vegetationBlocked;
  if(bakeCourts)await bakeCourts(context,cityProvider.tiles);
  vegetate(group, geo, frame, obstacles, material, vegetationBlocked);
  await stage('vegetation');
  const moveTraffic = maritime(group, geo, material, roads.filter(r => !commuteRoadNames.has(r.name) && !['湖滨北路双向车流', '湖东桥双向车流'].includes(r.name)), darkness);
  const roadTraffic = createRoadTraffic(group, geo, material, darkness);
  const commuteTraffic = createCommuteTraffic(group, geo, roads, material);
  const emergencyTraffic = createEmergencyTraffic(group, geo, material, roadTraffic);
  const moveWalkers = oldTownWalkers(group, geo);
  const updateSunlightVisitors = addSunlightVisitors(group);
  const moveTrains = addRailwayTrains(group, geo, material);
  const updateCoaches = wucunCoaches(group, geo, material);
  const brtModels = brtVehicleFactory(material);
  const railTraffic = {
    brt: addBrtTraffic(group, geo, brtModels),
    metro: createMetroProvider(group, geo, roads.find(road => road.metro), material),
  };
  const moveCrossingTransit = northCrossingTransit(group, roads, brtModels);
  lamps.finish(group, darkness, climate);
  stage('transit');
  scene.add(group);
  let firstLightingFrame = true, viewFrames = 0;
  return {
    group,
    streaming,
    updateView(dt,camera,heightPx) {
      const start=performance.now();
      camera.updateMatrixWorld();
      streaming.update(dt,camera,camera.position,heightPx,geo.heightAt(camera.position.x,camera.position.z));
      viewFrames++;
      const available=performance.now()-start < (mobile?2:3) && (!streaming.busy || viewFrames%3===0);
      updateLandmarkDetail(group,camera,heightPx,{maxBuilds:available?1:0});
      commuteTraffic.updateView(camera,heightPx);
    },
    releaseView() {
      streaming.reset();
      releaseLandmarkDetail(group);
    },
    roadTraffic,
    commuteTraffic,
    getVisibleRoadVehicles: () => [...roadTraffic.getVisibleVehicles(), ...commuteTraffic.getVisibleVehicles()],
    emergencyTraffic,
    ferry: moveTraffic.ferry,
    vessel:moveTraffic.vessel, walk:moveWalkers, train:moveTrains,
    railTraffic,
    bindFacadeSky(sky) { Object.assign(facade, sky); },
    obstacleHeight: (x, z) => Math.max(obstacles.heightAt(x, z), expoProvider.heightAt(x, z)),
    update(dt, simSeconds, night, viewer, localMinute=minute.value, localSeconds=localMinute*60, overview = null, localDate, weather, part) {
      if(facade.facadeSun)relief.citySun.value.copy(facade.facadeSun.value);
      cityLight.seconds.value=simSeconds;
      const target = THREE.MathUtils.clamp(night, 0, 1);
      darkness.value = firstLightingFrame ? target : approachCityDarkness(darkness.value, target, dt);
      updateStreetClimate(climate.value,localMinute,weather?.rain??0,dt,firstLightingFrame);
      if(weather?.bridgeGain)weather.bridgeGain.value=.27+.73*climate.value.y;
      firstLightingFrame = false;
      minute.value = localMinute;
      lightSigns(darkness.value);
      railwaySigns.update(darkness.value);
      districtSigns.update(darkness.value);
      venueSigns.update(darkness.value);
      brtSigns.update(darkness.value);
      part?.('signs');
      moveTraffic(simSeconds, viewer, localSeconds, localDate, weather?.seaState, weather?.wind);
      part?.('water');
      const commuters=commuteTraffic.update(localSeconds, localDate, viewer);
      part?.('commute');
      roadTraffic.update(localSeconds, viewer, commuters);
      part?.('road');
      emergencyTraffic.update(localSeconds, viewer);
      part?.('emergency');
      moveWalkers(localSeconds, viewer);
      updateSunlightVisitors(viewer, darkness.value);
      part?.('walk');
      moveTrains(localSeconds, viewer);
      updateCoaches(viewer);
      brtModels.update(darkness.value);
      railTraffic.brt.update(localSeconds, viewer);
      railTraffic.metro.update(localSeconds, viewer);
      moveCrossingTransit(localSeconds, viewer);
      part?.('rail');
    },
    dispose() {
      streaming.dispose();
      releaseLandmarkDetail(group);
      group.removeFromParent();
      emergencyTraffic.dispose();
      atlas.dispose();
      inscriptionMask.dispose();
      graniteDetail.dispose();
      signAtlas.dispose();
      railwaySigns.texture.dispose();
      districtSigns.texture.dispose();
      venueSigns.texture.dispose();
      brtSigns.texture.dispose();
      brtModels.dispose();
      reflection.dispose();
      for (const [mat, [oldMap, oldStrength]] of groundMaterials) {
        if (mat.aoMap === occlusion) {
          mat.aoMap = oldMap;
          mat.aoMapIntensity = oldStrength;
          mat.needsUpdate = true;
        }
      }
      if(geo.uniforms?.cityRelief===relief)delete geo.uniforms.cityRelief;
      relief.cityHeights.value.dispose();
      occlusion.dispose();
      roofAtlas?.texture.dispose();
      const geometries = new Set(),
        materials = new Set();
      group.traverse((obj) => {
        if (obj.geometry) geometries.add(obj.geometry);
        if (obj.material) materials.add(obj.material);
        if (obj.isInstancedMesh) obj.dispose();
      });
      for (const geometry of geometries) geometry.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
