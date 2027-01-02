import { bayTracks } from './coast/bay-tracks.js';
import { loadBatch } from './launch-progress.js';
import { parcelTexture } from './streaming/flight-details.js';
import { shadeStreetLevel } from './city-relief.js';
import { islandShadeGLSL } from './island-shade.js';
import { hillField, hillDefaults, hillVertex } from './hill-light.js';
import { parcelGLSL } from './parcel-material.js';
import { groundMaterials } from './ground-materials.js';
import { lotSelection } from './coast/lot-sampling.js';
import {readTerrainBase} from './streaming/terrain-base.js';
import {readHeightFields} from './streaming/launch-base.js';
import {packedNormal,redTexture,compactIndexed} from './render-memory.js';
import { gradeGulangyuBays } from './gulangyu-coastal-ground.js';
import { gradeGulangyuSports, gulangyuSportsGroundWeight } from './sports/gulangyu-ground.js';
import { gradePortAprons } from './dongdu-port-layout.js';
import { gradeTradeSites } from './free-trade-layout.js';
import { mazeWater } from './parks/layout.js';
import { terrainMaskUniforms } from './terrain-mask-atlas.js';
import { parkGroundAtlas, parkGroundUniforms, parkGroundFragment } from './parks/island-base/ground.js';
import { inRing } from './scenery-mesh.js';
import { gradeShapoweiBank } from './shapowei-bank.js';
import { gradeOldTown } from './old-town-layout.js';
import { gradeNeicuoaoEntrance } from './gulangyu-layout.js';
import { gradeHubin, plan as hubin } from './hubin-layout.js';
import { gradeRailway } from './railway-layout.js';
import { gradeGaoqiRailway } from './gaoqi-railway-layout.js';
import { plan as wucun } from './wucun-layout.js';
import { gradeAirport } from './airport-layout.js';
import { gradeCampusPlayingFields } from './campus-layout.js';
import * as THREE from 'three';
import {readLakes} from './inland-water.js';
import { refineShoreTerrain, tidalSite } from './shore-grading.js';
import { clipExhibitionTerrainFace, exhibitionCutsAtCell } from './coast/exhibition-underpass.js';
import { createJimeiCivicTraversal } from './jimei-civic-traversal.js';
import { civicUnderpassCutsAtCell, civicUnderpassRampHeight, clipCivicUnderpassTerrain } from './jimei-civic-underpass.js';

async function resource(name, format) {
  const response = await fetch('/geo/' + name);
  if (!response.ok) throw new Error('地理资源加载失败：' + name);
  return response[format]();
}

export const ridgeFile = 'island-ridges-969ad01086c9.bin';

// Sparse 5 cm offsets from the original NE–SW diagonal. Shared by terrain
// packing, live height queries and offline street/volume construction.
export function readRidgeCells(grid, buffer) {
  const cells=new Int8Array(grid.width*grid.height);
  const bytes=new DataView(buffer);
  let last=-1;
  for(let offset=0;offset<bytes.byteLength;offset+=4){
    const value=bytes.getInt32(offset,true), index=value & 0xffffff, delta=value>>24;
    if(index<=last || index>=cells.length-grid.width || index%grid.width===grid.width-1 ||
       !delta || Math.abs(delta)>50)throw Error('山地网格不匹配');
    cells[index]=delta;
    last=index;
  }
  return cells;
}

export function elevationField(bounds, samples, scale = 1, centers, prepareCell) {
  const { xmin, xmax, zmin, zmax, width, height } = bounds;
  const sx = (width - 1) / (xmax - xmin),
    sz = (height - 1) / (zmax - zmin);
  if (samples.length !== width * height) throw new Error('地形尺寸不匹配');
  return (x, z) => {
    const u = (x - xmin) * sx,
      v = (z - zmin) * sz;
    if (u < 0 || v < 0 || u > width - 1 || v > height - 1) return -8;
    const col = Math.min(width - 2, Math.floor(u)),
      row = Math.min(height - 2, Math.floor(v));
    const i = row * width + col,
      a = u - col,
      b = v - row;
    // Use the same diagonal as the rendered triangles on steep slopes.
    prepareCell?.(i, col, row);
    const opposite=samples[i+width+1];
    const y=a+b<=1
      ? samples[i]+a*(samples[i+1]-samples[i])+b*(samples[i+width]-samples[i])
      : opposite+(1-a)*(samples[i+width]-opposite)+(1-b)*(samples[i+1]-opposite);
    // The four faces form a tent with zero weight on every outside edge.
    return centers?.[i] ? scale*y + .1*centers[i]*Math.min(a,b,1-a,1-b) : scale*y;
  };
}

export function reliefCoverage(grid) {
  const n=(grid.xmax-grid.xmin)/grid.parentCellMetres;
  const coverage=new Uint8Array(n*grid.activeRows.length);
  grid.activeRows.forEach((spans,j)=>{
    for(let i=0;i<spans.length;i+=2)coverage.fill(1,j*n+spans[i],j*n+spans[i+1]);
  });
  return (x,z)=>{
    const i=Math.floor((x-grid.xmin)/grid.parentCellMetres),j=Math.floor((z-grid.zmin)/grid.parentCellMetres);
    return i>=0 && j>=0 && i<n && j<grid.activeRows.length && coverage[j*n+i]!==0;
  };
}

export async function loadGeography(renderer, runway, {packed=false,bake,onProgress,launch}={}) {
  const textureLoader = new THREE.TextureLoader();
  // Decode the first large map while the rest of the scene is still in
  // transit. Avoid forcing all the high-resolution maps into RAM at once.
  const groundImage = textureLoader.loadAsync('/geo/ground-materials.webp');
  if (launch?.optimized) groundImage.then(map => map.image.decode?.()).catch(() => {});
  const boundsRequest = resource('manifest.json', 'json');
  const fields = launch?.optimized && readHeightFields().catch(() => null);
  async function field(index, name) {
    const buffers = await fields;
    return buffers?.[index] ?? resource(name, 'arrayBuffer');
  }
  const [
    bounds,
    detailBuffer,
    terrainBuffer,
    coverBuffer,
    islands,
    ground, bayGround,
    coastSource, terrainMasks,
    nightMap,
    islandGround, relief, reliefBuffer, ridgeBuffer, waterRecords, urbanSurface, districtGround, parcels, bridgeCourtGround, coastalLots,
  ] = await loadBatch([
    boundsRequest,
    boundsRequest.then((m) => resource(m.gulangyuDetail.file, 'arrayBuffer')),
    field(0, 'terrain.bin'),
    field(1, 'landcover.bin'),
    resource('islands.json', 'json'),
    groundImage,
    textureLoader.loadAsync('/geo/bay-materials.webp'),
    packed ? readTerrainBase(undefined, launch?.terrain).catch(error=>{
      console.warn('回退到原始高程网格',error);
      return textureLoader.loadAsync('/geo/coast-distance.png').then(map => {
        launch?.terrain?.(1);
        return map;
      });
    }) : textureLoader.loadAsync('/geo/coast-distance.png'),
    textureLoader.loadAsync('/scenery/terrain-masks.png'),
    textureLoader.loadAsync('/scenery/night-lights.webp'),
    textureLoader.loadAsync('/scenery/gulangyu-ground.webp'),
    resource('xiamen-relief.json','json'),
    field(2, 'xiamen-relief.bin'),
    resource(ridgeFile,'arrayBuffer'),
    resource('inland-water.json','json'),
    textureLoader.loadAsync('/geo/urban-surface.webp'),
    textureLoader.loadAsync('/geo/district-paving.webp'),
    launch?.details ? parcelTexture(launch.details,'/geo/island-parcels.webp',launch.wantParcels)
      : textureLoader.loadAsync('/geo/island-parcels.webp'),
    textureLoader.loadAsync('/scenery/bridge-court-ground.webp'),
    textureLoader.loadAsync('/geo/coast-lots-v2.webp'),
  ], onProgress);
  await launch?.stage?.('fields');
  const { xmin, xmax, zmin, zmax, width, height } = bounds;
  const samples = new Int16Array(terrainBuffer),
    cover = new Uint8Array(coverBuffer);
  if (samples.length !== width * height || cover.length !== samples.length)
    throw new Error('地形尺寸不匹配');
  const xScale = (width - 1) / (xmax - xmin),
    zScale = (height - 1) / (zmax - zmin);
  const detail = bounds.gulangyuDetail;
  const localSamples = new Int16Array(detailBuffer);
  gradeAirport(runway, bounds, samples);
  gradeOldTown(bounds, samples);
  gradeHubin(bounds, samples);
  gradeRailway(bounds, samples);
  gradeGaoqiRailway(bounds, samples);
  gradeCampusPlayingFields(bounds, samples);
  gradeTradeSites(bounds, samples);
  gradePortAprons(bounds,samples);
  gradeOldTown(detail, localSamples);
  gradeNeicuoaoEntrance(detail, localSamples);
  gradeGulangyuSports(detail, localSamples);
  const mainHeight = elevationField(bounds, samples),
    localHeight = elevationField(detail, localSamples, detail.metresPerUnit);
  const inDetail = (x, z) => x >= detail.xmin && x < detail.xmax && z >= detail.zmin && z < detail.zmax;
  const terrainPatch = new Int16Array(reliefBuffer);
  gradeAirport(runway, relief, terrainPatch);
  gradeOldTown(relief, terrainPatch);
  gradeShapoweiBank(relief, terrainPatch);
  gradeHubin(relief, terrainPatch);
  gradeRailway(relief, terrainPatch);
  gradeGaoqiRailway(relief, terrainPatch);
  gradeCampusPlayingFields(relief, terrainPatch);
  gradeTradeSites(relief, terrainPatch);
  gradePortAprons(relief,terrainPatch);
  const ridges=readRidgeCells(relief,ridgeBuffer);
  const xiamenHeight=elevationField(relief,terrainPatch,relief.metresPerUnit,ridges);
  const inXiamen=reliefCoverage(relief);
  const {lakes,waterAt,isletAt}=readLakes([...waterRecords.water,mazeWater]);
  const baseHeightAt=(x,z)=>inDetail(x,z)?localHeight(x,z):inXiamen(x,z)?xiamenHeight(x,z):mainHeight(x,z);
  const urbanBounds=new THREE.Vector4(relief.xmin,relief.zmin,relief.xmax-relief.xmin,relief.zmax-relief.zmin);
  function coverAt(x, z) {
    if(waterAt(x,z))return 0;
    const col = Math.round((x - xmin) * xScale),
      row = Math.round((z - zmin) * zScale);
    const kind=col >= 0 && row >= 0 && col < width && row < height ? cover[row * width + col] : 0;
    return kind || (isletAt(x,z)?3:0);
  }
  // Extend the terrain mesh beneath the fine shoreline mask. Land then ends at the
  // surveyed waterline instead of the edges of the coarser elevation triangles.
  const base=coastSource.isTexture ? null : coastSource;
  const {width:coastWidth,height:coastHeight}=base??coastSource.image;
  const distanceField=base?.coast??new Uint8Array(coastWidth*coastHeight);
  if(!base){
    const canvas=document.createElement('canvas');
    canvas.width=coastWidth;canvas.height=coastHeight;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    context.drawImage(coastSource.image,0,0);
    const pixels=context.getImageData(0,0,coastWidth,coastHeight).data;
    for(let i=0;i<distanceField.length;i++)distanceField[i]=pixels[i*4];
    canvas.width=1;
    coastSource.dispose();
  }
  const coastTexture=redTexture(distanceField,coastWidth,coastHeight);
  const distanceAt = elevationField({ xmin, xmax, zmin, zmax, width: coastWidth, height: coastHeight }, distanceField);
  const coastDistance = (x, z) => (distanceAt(x, z) - 128) * 2;
  gradeGulangyuBays(detail, localSamples, coastDistance);
  if(base && base.outer.length!==samples.length)throw Error('外缘高程不匹配');
  const outerDisplay = base?.outer??Float32Array.from(samples, (y, i) => {
    // Match the exact pixel centres for both offline and fallback generation.
    const u=Math.floor((i%width+.5)*coastWidth/width);
    const v=Math.floor((Math.floor(i/width)+.5)*coastHeight/height);
    const shore = (distanceField[v*coastWidth+u] - 128) * 2;
    return shore > -115 && shore < 48 ? Math.max(.88, y) : Math.max(-12, y);
  });
  const reliefStep = (relief.xmax - relief.xmin) / (relief.width - 1);
  const islandDisplay = Float32Array.from(terrainPatch, (y, i) => {
    y *= relief.metresPerUnit;
    if (y >= .88) return y;
    const x = relief.xmin + (i % relief.width) * reliefStep;
    const z = relief.zmin + Math.floor(i / relief.width) * reliefStep;
    // The 25 m DEM includes deep soundings under the lips of the Haitian
    // quays. Back the surveyed edge by one cell diagonal. The distance
    // texture still clips off the wet side, including the open fairway.
    if (x >= -5500 && x <= -4125 && z >= -3000 && z <= -1875
        && coastDistance(x,z) > -39) return .88;
    if (y <= -5) return Math.max(-12, y);
    return waterAt(x, z) ? y : .88;
  });
  const outerRendered = elevationField(bounds, outerDisplay);
  const islandRendered = elevationField(relief, islandDisplay, 1, ridges);
  const renderedHeight = (x, z) => inXiamen(x, z) ? islandRendered(x, z) : outerRendered(x, z);
  const refinements = refineShoreTerrain(lakes, coastDistance, renderedHeight, elevationField, !!base && !!launch?.optimized);
  await launch?.stage?.('shores');
  const refinementAt = (x, z) => refinements.find(patch => patch.contains(x, z));
  const uncutHeightAt = (x, z) => refinementAt(x, z)?.sample(x, z) ?? baseHeightAt(x, z);
  const rawHeightAt = (x, z) => civicUnderpassRampHeight(x, z, uncutHeightAt(x, z), uncutHeightAt);
  function roadTerrainAt(x,z) {
    const refined=refinementAt(x,z);
    if(refined)return rawHeightAt(x,z);
    const weight=gulangyuSportsGroundWeight(x,z);
    return weight ? renderedHeight(x,z)*(1-weight)+localHeight(x,z)*weight : renderedHeight(x,z);
  }
  ground.colorSpace = THREE.NoColorSpace;
  ground.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  nightMap.anisotropy = islandGround.anisotropy = terrainMasks.anisotropy = urbanSurface.anisotropy = ground.anisotropy;
  coastalLots.colorSpace = bridgeCourtGround.colorSpace = districtGround.colorSpace = THREE.SRGBColorSpace;
  coastalLots.anisotropy = bridgeCourtGround.anisotropy = districtGround.anisotropy = ground.anisotropy;
  parcels.format = THREE.RGFormat;
  parcels.generateMipmaps = false;
  parcels.flipY = false;
  parcels.minFilter = parcels.magFilter = THREE.NearestFilter;
  bayGround.colorSpace = THREE.NoColorSpace;
  bayGround.anisotropy = ground.anisotropy;
  // The emissive branch is not sampled in daylight. Reuse an existing
  // binding until twilight starts, including on direct night links.
  const lightTexture={value:coastTexture};
  const uniforms = { night: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ map: ground, roughness: 1, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gNight = uniforms.night;
    shader.uniforms.hillSun = uniforms.cityRelief?.citySun ?? {value:new THREE.Vector3(0,-1,0)};
    shader.uniforms.gUrbanSurface={value:urbanSurface};
    shader.uniforms.gTerrainMasks={value:terrainMasks};
    shader.uniforms.gParkBounds={value:parkGroundAtlas.sites.map(site=>new THREE.Vector4(...site.bounds))};
    shader.uniforms.gDistrict={value:districtGround};
    const [hx,hz,he,hs]=hubin.groundBounds;
    shader.uniforms.gHubinBounds={value:new THREE.Vector4(hx,hz,he-hx,hs-hz)};
    shader.uniforms.gParcels={value:parcels};
    shader.uniforms.gBridgeCourts={value:bridgeCourtGround};
    shader.uniforms.gCoastalLots={value:coastalLots};
    const [wx,wz,we,ws]=wucun.groundBounds;
    shader.uniforms.gWucunBounds={value:new THREE.Vector4(wx,wz,we-wx,ws-wz)};
    shader.uniforms.gUrbanBounds={value:urbanBounds};
    shader.uniforms.gNightMap = lightTexture;
    shader.uniforms.gIsland = { value: islandGround };
    shader.uniforms.gIslandBounds = {
      value: new THREE.Vector4(
        detail.xmin,
        detail.zmin,
        detail.xmax - detail.xmin,
        detail.zmax - detail.zmin
      ),
    };
    shader.uniforms.gBayGround = { value: bayGround };
    shader.uniforms.gCoast = { value: coastTexture };
    shader.uniforms.gTidalSite = { value: new THREE.Vector4(...tidalSite) };
    shader.uniforms.gBounds = { value: new THREE.Vector4(xmin, zmin, xmax - xmin, zmax - zmin) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${islandShadeGLSL}
        ${hillVertex}
        uniform vec3 hillSun;
        varying vec4 vHillside;
        uniform vec4 gBounds;
        varying vec2 gXZ; varying float gElevation;
        #ifdef EXPO_NATIVE_COAST
          attribute float nativeShore; varying float vNativeShore;
        #endif`)
      .replace('#include <uv_vertex>',`
        vec2 groundUV=(position.xz-gBounds.xy)/gBounds.zw;
        groundUV.y=1.-groundUV.y;
        #ifdef USE_MAP
          vMapUv=(mapTransform*vec3(groundUV,1.)).xy;
        #endif
        #ifdef USE_AOMAP
          vAoMapUv=islandShadeUV(position.xz);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        gXZ=position.xz; gElevation=position.y;
        vHillside=vec4(hillExposure(hillSun),hillForm.x);
        #ifdef EXPO_NATIVE_COAST
          vNativeShore=nativeShore;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec4 vHillside;
      varying vec2 gXZ; varying float gElevation; uniform sampler2D gBayGround; uniform sampler2D gCoast; uniform vec4 gBounds;
      #ifdef EXPO_NATIVE_COAST
        varying float vNativeShore;
      #endif
      uniform sampler2D gDistrict; uniform vec4 gHubinBounds; uniform vec4 gTidalSite;
      uniform sampler2D gCoastalLots; uniform sampler2D gBridgeCourts; uniform vec4 gWucunBounds;
      uniform sampler2D gUrbanSurface;uniform vec4 gUrbanBounds; uniform float gNight; uniform sampler2D gNightMap; uniform sampler2D gIsland; uniform vec4 gIslandBounds;
      ${terrainMaskUniforms}
      ${parkGroundUniforms}
      #ifdef FILTER_COAST_EDGE
      float shoreArea(float distance, vec2 span){
        float major=max(.00001,max(span.x,span.y)),minor=min(span.x,span.y);
        float reach=.5*(major+minor)-abs(distance);
        if(reach<=0.)return step(0.,distance);
        float tail=reach<minor ? .5*reach*reach/(major*minor) : (reach-.5*minor)/major;
        return distance>=0. ? 1.-tail : tail;
      }
      #endif
      ${groundMaterials}
      ${parcelGLSL}
      vec4 districtPaving(vec2 uv,vec2 size,float top){
        vec2 px=vec2(32.,top)+size*uv;
        return texture2D(gDistrict,vec2(px.x/1408.,1.-px.y/2048.));
      }
      `
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      vec2 geoUV=(gXZ-gBounds.xy)/gBounds.zw;
      vec2 cityUV=(gXZ-gUrbanBounds.xy)/gUrbanBounds.zw;
      bool cityArea=all(greaterThan(cityUV,vec2(0.))) && all(lessThan(cityUV,vec2(1.)));
      vec4 surface=cityArea?texture2D(gUrbanSurface,vec2(cityUV.x,1.-cityUV.y)):vec4(0.,0.,0.,1.);
      vec3 urban=surface.rgb;
      bool lakeDistrict=surface.a<.90;
      float coastMetres=(texture2D(gCoast,vec2(geoUV.x,1.-geoUV.y)).r*255.-128.)*2.;
      #ifdef EXPO_NATIVE_COAST
        coastMetres=mix(coastMetres,(gElevation-.12)*11.,min(vNativeShore,1.));
        if(vNativeShore>.5)lakeDistrict=false;
      #endif
      // Integrate a locally straight signed-distance contour over the pixel.
      // Projecting a square pixel onto the coastal normal convolves two boxes.
      #ifdef FILTER_COAST_EDGE
        vec2 coastSpan=abs(vec2(dFdx(coastMetres),dFdy(coastMetres)));
        vec2 heightSpan=abs(vec2(dFdx(gElevation),dFdy(gElevation)));
      #endif
      if(lakeDistrict){
        bool gradedBank=all(greaterThan(gXZ,gTidalSite.xy+vec2(45.)))
                     && all(lessThan(gXZ,gTidalSite.zw-vec2(45.)));
        if(!gradedBank && gElevation<7. && urban.g>.245 && urban.g<.72)discard;
        coastMetres=max(coastMetres,12.);
      }else{
        #ifdef FILTER_COAST_EDGE
          float coastArea=shoreArea(coastMetres,coastSpan);
          // A graded beach can intersect sea level on the land side of the
          // chart contour. Use the tighter boundary of the two projected slopes.
          if(coastMetres<120.)coastArea=min(coastArea,shoreArea(gElevation-.12,heightSpan));
          if(coastArea<=0.)discard;
          diffuseColor.a=coastArea;
        #else
          if(coastMetres<0.)discard;
        #endif
      }
      float footprint=max(length(dFdx(gXZ)),length(dFdy(gXZ)));
      vec3 plot=diffuseColor.rgb;
      vec2 bayUV=(gXZ-vec2(-14600.,-3400.))/vec2(7440.,8000.);
      vec2 bayDx=dFdx(bayUV),bayDy=dFdy(bayUV);
      vec2 edge=min(bayUV,1.-bayUV)*vec2(7440.,8000.);
      float bay=smoothstep(0.,58.,min(edge.x,edge.y));
      if(bay>0.){
        vec3 local=textureGrad(gBayGround,vec2(bayUV.x,1.-bayUV.y),bayDx*vec2(1.,-1.),bayDy*vec2(1.,-1.)).rgb;
        plot=mix(plot,local,bay);
      }
      float grain,thicket;
      diffuseColor.rgb=shadeGround(plot,gXZ,grain,thicket);
      if(cityArea){
        float green=smoothstep(.08,.85,urban.r);
        vec3 woods=mix(vec3(.023,.055,.033),vec3(.073,.124,.061),.63*thicket+.37*grain);
        vec3 lawn=mix(vec3(.077,.132,.051),vec3(.143,.208,.083),.58*thicket+.42*grain);
        vec3 planting=mix(lawn,woods,smoothstep(.68,.91,urban.r));
        diffuseColor.rgb=mix(diffuseColor.rgb,planting,.92*green);
        float block=smoothstep(.045,.65,urban.b)*(1.-.94*green);
        vec3 court=mix(vec3(.148,.152,.141),vec3(.204,.198,.176),.52*grain+.48*thicket);
        float paving=max(block*.65,lakeDistrict && urban.g<.245 ? .50*(1.-green) : 0.);
        diffuseColor.rgb=mix(diffuseColor.rgb,court,paving*(1.-plot.r));
      }
      #ifdef USE_AOMAP
        // The coverage and edge fields live on the existing contact atlas.
        // Derivatives stay valid across land-use and city tile boundaries.
        vec2 context=texture2D(aoMap,vAoMapUv).gb;
        float reach=smoothstep(.018,.135,context.x)*(1.-smoothstep(12.,38.,footprint));
        if(reach>0.){
          diffuseColor.rgb=islandPaving(diffuseColor.rgb,plot,context,gXZ,footprint,
            grain,thicket,urban.r,reach);
        }
        if(footprint<4.6 && !lakeDistrict && cityArea){
          diffuseColor.rgb=parcelGround(diffuseColor.rgb,gXZ,context,footprint,grain,thicket,urban.r);
        }
      #endif
      // Understorey darkens in the hollows. Leave paths and mapped park
      // details to the higher-priority layers below.
      if(vHillside.w>.001){
        float trees=max(plot.r,urban.r);
        #ifdef USE_AOMAP
          trees=max(trees,smoothstep(.55,.91,context.x));
        #endif
        float heath=geoNoise(gXZ*.026+.42*thicket);
        float warmth=clamp(.39+.46*vHillside.y+.38*(heath-.5),0.,1.);
        vec3 floorTint=mix(vec3(.48,.70,.81),vec3(1.05,1.,.79),warmth);
        float light=1.+.51*vHillside.x+.21*vHillside.y-.28*vHillside.z;
        diffuseColor.rgb*=mix(vec3(1.),floorTint*(.81+.31*heath),trees*vHillside.w)*light;
      }
      ${bayTracks}
      vec2 maskDx=dFdx(gXZ)*vec2(1.,-1.);
      vec2 maskDy=dFdy(gXZ)*vec2(1.,-1.);
      // Metre-scale surveys share one texture binding. Sample in ground
      // coordinates so the masks stay put across terrain and city LODs.
      vec2 lotPixel=vec2(-1.);
      if(!lakeDistrict && cityArea){
        ${lotSelection}
      }
      if (lotPixel.x>=0.) {
        vec2 texels=vec2(textureSize(gCoastalLots,0));
        vec2 uv=lotPixel/texels;
        vec4 lot=textureGrad(gCoastalLots,vec2(uv.x,1.-uv.y),maskDx/texels,maskDy/texels);
        float details=1.-smoothstep(12.,44.,footprint);
        vec3 finish=lotFinish(lot.rgb,gXZ,footprint,grain,thicket);
        diffuseColor.rgb=mix(diffuseColor.rgb,finish,lot.a*details);
      }
      ${parkGroundFragment}
      #ifdef EXPO_NATIVE_COAST
        if(vNativeShore>.5 && gXZ.x > -5340. && gXZ.y < -10240. && gElevation < 1.6){
          float dry=smoothstep(.12,1.25,gElevation);
          vec3 sediment=mix(vec3(.091,.095,.063),vec3(.29,.26,.17),dry);
          diffuseColor.rgb=mix(diffuseColor.rgb,sediment*(.85+.22*thicket),.72);
        }
        float exposedEarth=smoothstep(1.05,1.85,vNativeShore);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.275,.135)*(.81+.24*grain),.82*exposedEarth);
      #endif
      vec2 hubinUV=(gXZ-gHubinBounds.xy)/gHubinBounds.zw;
      vec4 hubinBlock=vec4(0.);
      if(all(greaterThan(hubinUV,vec2(0.))) && all(lessThan(hubinUV,vec2(1.)))){
        hubinBlock=districtPaving(hubinUV,vec2(1080.,674.),32.);
        diffuseColor.rgb=mix(diffuseColor.rgb,hubinBlock.rgb*(.84+.17*thicket),hubinBlock.a);
      }
      vec2 wucunUV=(gXZ-gWucunBounds.xy)/gWucunBounds.zw;
      if(all(greaterThan(wucunUV,vec2(0.))) && all(lessThan(wucunUV,vec2(1.)))){
        vec4 district=districtPaving(wucunUV,vec2(1345.,1255.),752.);
        diffuseColor.rgb=mix(diffuseColor.rgb,district.rgb*(.90+.10*thicket),district.a*.92);
      }
      bool lehaiCourt=gXZ.x<0.;
      vec2 courtUV=lehaiCourt?(gXZ-vec2(-2600.,-12460.))/vec2(1130.,1150.):
                              (gXZ-vec2(7640.,-10360.))/vec2(350.,390.);
      if(all(greaterThan(courtUV,vec2(0.))) && all(lessThan(courtUV,vec2(1.)))){
        vec4 court=texture2D(gBridgeCourts,vec2(.5*courtUV.x+(lehaiCourt?0.:.5),1.-courtUV.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,court.rgb*(.88+.12*thicket),court.a);
      }
      vec2 islandUV=(gXZ-gIslandBounds.xy)/gIslandBounds.zw;
      if(all(greaterThan(islandUV,vec2(0.))) && all(lessThan(islandUV,vec2(1.)))){
        vec4 mapped=texture2D(gIsland,vec2(islandUV.x,1.-islandUV.y));
        vec3 gardens=mix(vec3(.026,.059,.027),vec3(.130,.164,.066),thicket*.68+grain*.32);
        vec3 court=mix(vec3(.164,.147,.123),vec3(.30,.267,.214),grain*.55+.45*geoNoise(gXZ*.05));
        vec3 shoreRock=mix(vec3(.18,.16,.149),vec3(.35,.308,.259),thicket);
        vec3 park=terrainMask(vec2(islandUV.x,1.-islandUV.y),maskDx/gIslandBounds.zw,
          maskDy/gIslandBounds.zw,gGulangyuMask,gGulangyuMaskLimits);
        vec3 local=mix(court,gardens,mapped.r);
        // Near the Anhai stairs, resolve the existing garden/courtyard mask
        // down to paving joints and fine aggregate without a second ground mesh.
        float courtDetail=(1.-smoothstep(.085,.51,footprint))
          *(1.-smoothstep(80.,128.,length((gXZ-vec2(-6277.,3486.))*vec2(.92,1.52))));
        if(courtDetail>.001){
          vec2 offset=gXZ-vec2(-6269.,3477.);
          vec2 tile=mat2(.894,.447,-.447,.894)*offset/vec2(.83,.46);
          tile.x+=.5*mod(floor(tile.y),2.);
          vec2 rim=abs(fract(tile)-.5);
          float seam=smoothstep(.444,.49,max(rim.x,rim.y));
          float specks=(geoNoise(offset*7.7)-.5)*(1.-smoothstep(.03,.16,footprint));
          float cover=smoothstep(.26,.65,mapped.r+(.14*grain-.07));
          vec3 stones=court*(.81+.24*geoHash(floor(tile))-.28*seam+.20*specks);
          vec3 leaves=gardens*(.84+.32*grain+.54*specks);
          local=mix(local,mix(stones,leaves,cover),courtDetail);
        }
        local=mix(local, gardens, park.g*(.15+.37*mapped.r)*(1.-mapped.b));
        float drySand=smoothstep(.35,2.7,gElevation+.22*(grain-.5));
        vec3 beach=mix(vec3(.30,.247,.174),vec3(.62,.514,.365),drySand);
        float sandMask=max(mapped.g,park.r);
        local=mix(local,beach*(.90+.18*grain),sandMask);
        local=mix(local,shoreRock,mapped.b*(1.-park.r));
        float pathMix=smoothstep(.13,.56,park.b);
        vec3 pathColor=mix(vec3(.33,.295,.24),vec3(.27,.253,.218),smoothstep(.62,.91,park.b));
        local=mix(local,pathColor*(.91+.18*grain),pathMix*.90);
        float shade=mix(mapped.a,1.,park.r*.77);
        diffuseColor.rgb=mix(diffuseColor.rgb,local,mix(.78,.92,max(park.r,pathMix)))*(.48+.52*shade);
      }
      vec2 huandaoSize=vec2(11550.,12850.);
      vec2 huandaoUV=(gXZ-vec2(-4100.,-6500.))/huandaoSize;
      if(all(greaterThan(huandaoUV,vec2(0.))) && all(lessThan(huandaoUV,vec2(1.)))){
        vec3 shoreSurface=terrainMask(vec2(huandaoUV.x,1.-huandaoUV.y),maskDx/huandaoSize,
          maskDy/huandaoSize,gHuandaoMask,gHuandaoMaskLimits);
        float distanceFromWater=coastMetres+1.8*(grain-.5);
        float dry=smoothstep(1.,23.,distanceFromWater);
        float wetWidth=mix(29.,14.,smoothstep(.35,2.25,gElevation));
        float drySand=smoothstep(1.,wetWidth,distanceFromWater);
        vec3 sand=mix(vec3(.29,.222,.151),vec3(.65,.53,.364),drySand);
        vec3 shingle=mix(vec3(.165,.15,.133),vec3(.32,.285,.236),dry);
        vec3 reef=mix(vec3(.107,.108,.097),vec3(.245,.218,.171),grain*.66+thicket*.28);
        float mud=min(shoreSurface.g,shoreSurface.b);
        vec3 mudTone=mix(vec3(.096,.085,.064),vec3(.239,.212,.159),dry)
          *(.85+.20*grain+.13*thicket);
        diffuseColor.rgb=mix(diffuseColor.rgb,sand*(.92+.12*grain+.035*thicket),.91*shoreSurface.r);
        diffuseColor.rgb=mix(diffuseColor.rgb,shingle*(.80+.27*grain+.11*thicket),.93*(shoreSurface.g-mud));
        diffuseColor.rgb=mix(diffuseColor.rgb,reef,.92*(shoreSurface.b-mud));
        diffuseColor.rgb=mix(diffuseColor.rgb,mudTone,.94*mud);
      }
      diffuseColor.rgb*=mix(.73,1.,smoothstep(0.,19.,coastMetres));
      `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if(gNight>.001) {
          vec3 lights=texture2D(gNightMap,vec2(geoUV.x,1.-geoUV.y)).rgb;
          float blocks=geoNoise(gXZ*.004);
          vec3 neighborhood=mix(vec3(.85,.39,.13),vec3(.48,.64,.66),smoothstep(.46,.80,blocks));
          vec3 nightGround=vec3(.87,.42,.135)*lights.r*.52
                         +neighborhood*lights.g*.26+vec3(.36,.20,.095)*lights.b*.26;
          float islandWeight=(1.-smoothstep(940.,1140.,abs(gXZ.x+6300.)))
                            *(1.-smoothstep(920.,1100.,abs(gXZ.y-3640.)));
          float green=plot.r;
          nightGround*=1.-islandWeight*(.34+.34*green);
          nightGround*=1.-.65*urban.r;
          nightGround*=1.-.77*hubinBlock.a;
          // This district raster covers about 12 m per texel. At eye level
          // its orange road corridors would fill exposed medians and the
          // earth under flyovers. Use actual asphalt and lamp lighting there.
          float rangeToGround=distance(cameraPosition,vec3(gXZ.x,gElevation,gXZ.y));
          float mapGain=mix(.018,1.,smoothstep(220.,1650.,rangeToGround));
          totalEmissiveRadiance+=nightGround*mapGain*gNight*smoothstep(0.,9.,coastMetres);
        }`
      );
    if(uniforms.cityRelief)shadeStreetLevel(shader,uniforms.cityRelief,true);
  };
  // Draw only the shoreline strip after the opaque sea. Subpixel land then
  // covers its actual water colour, including the moving sunset reflection.
  const shoreMaterial = material.clone();
  shoreMaterial.onBeforeCompile = material.onBeforeCompile;
  shoreMaterial.defines = { ...material.defines, FILTER_COAST_EDGE: 1 };
  shoreMaterial.blending = THREE.CustomBlending;
  shoreMaterial.blendSrc = THREE.SrcAlphaFactor;
  shoreMaterial.blendDst = THREE.OneMinusSrcAlphaFactor;
  shoreMaterial.blendSrcAlpha = THREE.OneFactor;
  shoreMaterial.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const expoMaterial=shoreMaterial.clone();
  expoMaterial.onBeforeCompile=shoreMaterial.onBeforeCompile;
  expoMaterial.defines={...shoreMaterial.defines,EXPO_NATIVE_COAST:1};
  function touchesCoast(x0,z0,x1,z1) {
    // At 100 m spacing every point is within 71 m of a probe. Include the
    // coast texture's clipped distance range for grazing camera footprints.
    for(let z=z0; z<z1+100; z+=100)
      for(let x=x0; x<x1+100; x+=100)
        if(Math.abs(coastDistance(Math.min(x,x1),Math.min(z,z1)))<210) return true;
    return false;
  }
  const group = new THREE.Group();
  group.name = '厦门海岸与山地';
  function terrainMesh(geometry, surface, order, name) {
    compactIndexed(geometry);
    geometry.setAttribute('normal',packedNormal(geometry.attributes.normal.array));
    geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,surface);
    mesh.name=name;
    mesh.renderOrder=order;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  function addTerrain(grid, data, heightScale, region, nativeCoast, patchName) {
    const isIsland=region==='gulangyu', isMain=region==='xiamen';
    const refined=region==='shore';
    const stepX = (grid.xmax - grid.xmin) / (grid.width - 1);
    const stepZ = (grid.zmax - grid.zmin) / (grid.height - 1);
    const stride = region!=='outer' ? 1 : Math.max(1, Math.round((grid.width - 1) / 650));
    const chunk = stride * (isIsland ? 80 : 72);
    const name=patchName ?? (nativeCoast ? '杏林湾 · 园博苑水陆地形' : refined ? '水库岸坡与桥头地表' : isIsland ? '鼓浪屿山地与湾岸' : isMain ? '厦门本岛山地与平原' : '海湾远山');
    // Keep the original normals across the material boundary. Batch the short
    // coastal runs from neighbouring chunks without doubling their draw calls.
    const banks=new Map();
    for (let startZ = 0; startZ < grid.height - 1; startZ += chunk)
      for (let startX = 0; startX < grid.width - 1; startX += chunk) {
        const endX = Math.min(grid.width - 1, startX + chunk),
          endZ = Math.min(grid.height - 1, startZ + chunk);
        const cols = Math.ceil((endX - startX) / stride) + 1,
          rows = Math.ceil((endZ - startZ) / stride) + 1;
        const positions = [],
          indices = [];
        for (let rz = 0; rz < rows; rz++)
          for (let cx = 0; cx < cols; cx++) {
            const col = Math.min(startX + cx * stride, endX),
              row = Math.min(startZ + rz * stride, endZ);
            const i = row * grid.width + col,
              x = grid.xmin + col * stepX,
              z = grid.zmin + row * stepZ;
            const y = Math.max(-12, data[i] * heightScale);
            positions.push(x, y, z);
          }
        for (let rz = 0; rz < rows - 1; rz++)
          for (let cx = 0; cx < cols - 1; cx++) {
            const a = rz * cols + cx,
              b = a + 1,
              c = a + cols,
              d = c + 1;
            const x = positions[a * 3],
              z = positions[a * 3 + 2];
            if(!refined && refinementAt(x,z)) continue;
            if (!isIsland && inDetail(x,z)) continue;
            if (isMain && !inXiamen(x,z)) continue;
            if (region==='outer' && inXiamen(x,z)) continue;
            const cuts=exhibitionCutsAtCell(x,z,positions[d*3],positions[d*3+2]);
            const civicCuts=civicUnderpassCutsAtCell(x,z,positions[d*3],positions[d*3+2]);
            if (!isMain && !cuts && !civicCuts &&
              Math.max(
                positions[a * 3 + 1],
                positions[b * 3 + 1],
                positions[c * 3 + 1],
                positions[d * 3 + 1]
              ) < 0
            )
              continue;
            if(!cuts && !civicCuts){
              const delta=isMain && ridges[(startZ+rz)*grid.width+startX+cx];
              if(delta){
                const m=positions.length/3;
                positions.push(x+.5*stepX, .5*(positions[b*3+1]+positions[c*3+1])+.05*delta, z+.5*stepZ);
                indices.push(a,c,m,a,m,b,b,m,d,m,c,d);
              }else indices.push(a,c,b,b,c,d);
              continue;
            }
            for(const tri of [[a,c,b],[b,c,d]]){
              const points=tri.map(i=>positions.slice(i*3,i*3+3));
              const polygons = civicCuts ? clipCivicUnderpassTerrain(points,civicCuts) : clipExhibitionTerrainFace(points,cuts);
              for(const polygon of polygons){
                const first=positions.length/3;
                for(const [px,py,pz] of polygon){
                  positions.push(px,py,pz);
                }
                for(let j=1;j<polygon.length-1;j++)indices.push(first,first+j,first+j+1);
              }
            }
          }
        if (!indices.length) continue;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        if(nativeCoast){
          const weights=new Float32Array(positions.length/3);
          for(let i=0;i<weights.length;i++)weights[i]=nativeCoast(positions[i*3],positions[i*3+2]);
          geometry.setAttribute('nativeShore',new THREE.BufferAttribute(weights,1));
          terrainMesh(geometry,expoMaterial,-1,name);
          continue;
        }
        const x0=grid.xmin+startX*stepX, z0=grid.zmin+startZ*stepZ;
        const x1=grid.xmin+endX*stepX, z1=grid.zmin+endZ*stepZ;
        if(!touchesCoast(x0,z0,x1,z1)){
          terrainMesh(geometry,material,-4,name);
          continue;
        }
        // Classify small blocks once at load time. Outside this band even the
        // clipped shore-distance field is solid; it can occlude the water early.
        const block=8, blocksX=Math.ceil((cols-1)/block), blocksZ=Math.ceil((rows-1)/block);
        const mask=new Uint8Array(blocksX*blocksZ);
        const dx=block*stepX*stride, dz=block*stepZ*stride;
        for(let j=0;j<blocksZ;j++)for(let i=0;i<blocksX;i++)
          mask[j*blocksX+i]=touchesCoast(x0+i*dx,z0+j*dz,Math.min(x1,x0+(i+1)*dx),Math.min(z1,z0+(j+1)*dz));
        const key=Math.floor((x0+x1)/6400)+','+Math.floor((z0+z1)/6400);
        let bank=banks.get(key);
        if(!bank){bank={positions:[],normals:[],indices:[]};banks.set(key,bank);}
        const remap=new Int32Array(positions.length/3).fill(-1), solid=[];
        const normals=geometry.attributes.normal.array;
        for(let k=0;k<indices.length;k+=3){
          const a=indices[k], b=indices[k+1], c=indices[k+2];
          const minX=Math.min(positions[a*3],positions[b*3],positions[c*3]);
          const minZ=Math.min(positions[a*3+2],positions[b*3+2],positions[c*3+2]);
          const i=Math.min(blocksX-1,Math.max(0,Math.floor((minX-x0)/dx+1e-7)));
          const j=Math.min(blocksZ-1,Math.max(0,Math.floor((minZ-z0)/dz+1e-7)));
          if(!mask[j*blocksX+i]){solid.push(a,b,c);continue;}
          for(let corner=k;corner<k+3;corner++){
            const v=indices[corner];
            if(remap[v]<0){
              remap[v]=bank.positions.length/3;
              bank.positions.push(positions[v*3],positions[v*3+1],positions[v*3+2]);
              bank.normals.push(normals[v*3],normals[v*3+1],normals[v*3+2]);
            }
            bank.indices.push(remap[v]);
          }
        }
        if(solid.length){
          geometry.setIndex(solid);
          terrainMesh(geometry,material,-4,name);
        }
      }
    for(const bank of banks.values()){
      if(!bank.indices.length)continue;
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(bank.positions,3));
      geometry.setAttribute('normal',new THREE.Float32BufferAttribute(bank.normals,3));
      geometry.setIndex(bank.indices);
      terrainMesh(geometry,shoreMaterial,-1,name);
    }
  }
  const materials=[material,shoreMaterial,expoMaterial];
  if(base)base.add(group,materials);
  else{
    addTerrain(bounds,outerDisplay,1,'outer');
    addTerrain(relief,islandDisplay,1,'xiamen');
    addTerrain(detail,localSamples,detail.metresPerUnit,'gulangyu');
    for(const { grid, data, nativeCoast, name } of refinements) addTerrain(grid,data,1,'shore',nativeCoast,name);
    bake?.({group,materials,coast:distanceField,width:coastWidth,height:coastHeight,outer:outerDisplay});
  }
  const attachHills=hillField(relief,islandDisplay,inXiamen);
  for(const mat of materials)mat.defaultAttributeValues=hillDefaults;
  for(const mesh of group.children)if(mesh.name==='厦门本岛山地与平原')attachHills(mesh.geometry);
  const geography = {
    // The renderer would otherwise upload every ground map in one draw call.
    groundTextures: [ground, bayGround, coastTexture, islandGround, terrainMasks,
      urbanSurface, districtGround, parcels, bridgeCourtGround, coastalLots],
    attachHills, inXiamen,
    bounds,
    islands,
    coastTexture, urbanSurface, urbanBounds, lakes, waterAt, isletAt,
    group,
    selectTerrain:base?.selectTerrain,terrainStats:base?.terrainStats,
    uniforms,
    setNight(value) {
      uniforms.night.value=value;
      if(value>.001)lightTexture.value=nightMap;
    },
    rawHeightAt,
    uncutHeightAt,
    coastDistance, touchesCoast,
    onMainland: (x, z) => inRing(x, z, islands.xiamen),
    roadTerrainAt,
    islandSurfaceHeightAt: islandRendered, rimHeightAt:outerRendered,
    coverAt,
    heightAt(x,z) {
      const lake=waterAt(x,z);
      if(lake)return lake.h;
      const ground=rawHeightAt(x,z);
      return ground<.88 && isletAt(x,z)? .88 : Math.max(0,ground);
    },
  };
  geography.resolveFreeCameraStep = createJimeiCivicTraversal(geography);
  return geography;
}
