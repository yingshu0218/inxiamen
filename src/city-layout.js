import { dongduNeighborhoodFootprintPieces } from './dongdu-neighborhood.js';
import { seaWorldFootprintPieces } from './sea-world-campus.js';
import { publicServiceFootprintPieces } from './public-service-footprints.js';
import islandUpgrades from './island-footprint-upgrades.json' with {type:'json'};
import { retiredOrdinaryBuilding } from './ordinary-building-retirements.js';
import { gaoqiApproachVolumes, replacesGaoqiApproachVolume } from './gaoqi-approach-layout.js';
import { gaoqiLegacyLanePieces } from './gaoqi-approach-legacy-lanes.js';
import { eastDistrictFootprintPieces } from './east-district-layout.js';
import { lianqianFootprintPieces } from './lianqian-frontages.js';
import { fitJinyuanFrontage, replacesJinyuanBuilding } from './jinyuan-street.js';
import { siliHomes, siliReserved } from './sili-layout.js';
import { parkBuildingHeight } from './parks/layout.js';
import { replacesHuizhiFootprint } from './landmark-torch-huizhi.js';
import { MeshBatch, signedArea, inRing } from './scenery-mesh.js';
import { drawCityVolume } from './city-volume-mesh.js';
import { airportWorksReserved } from './airport-layout.js';
import { airportIndustryBuilding } from './airport-industry-layout.js';
import { oldTownFootprints } from './old-town-layout.js';
import { landmarkReserved } from './scenery-landmarks.js';
import { nanhuBuildingsReserved } from './downtown-landmark-layout.js';
import { replacesGardenBuilding } from './gulangyu-layout.js';
import { neicuoaoPieces, neicuoaoImageHouses, islandLanePieces } from './gulangyu-neicuoao.js';
import { applyResidentialCourts, deduplicateResidentialFootprints } from './residential-courts.js';
import { applyResidentialBlocks } from './residential-blocks.js';
import { islandResidencePieces } from './residential/island-profiles.js';
import { meetsAuthoredFootprint } from './residential/authored-footprints.js';
import { replacesWorkplaceFootprint } from './island-workplaces.js';
import { passageParts } from './island-passages.js';
import { adjustedGroundBodies, roadEdgeBodies } from './island-housing.js';
import { replacesSignature } from './landmark-island-signatures.js';
import { replacesWinlandFootprint } from './landmark-winland-ifc.js';

const tileSize = 1080;
// First bakes recorded one exterior. Current bakes also identify interior rings.
const upgradeCorners = new Set(), upgradedRings = new Set();
for (const footprint of islandUpgrades) {
  const rings = typeof footprint[0]?.[0] === 'number' ? [footprint] : footprint;
  if (!rings[0]?.length) continue;
  upgradeCorners.add(rings[0][0].join(','));
  upgradedRings.add(JSON.stringify(rings));
}

export function decodeCityLayout(buffer) {
  const data = new DataView(buffer);
  if (data.byteLength<8 || data.getUint32(0)!==0x584d4331) throw new Error('城市建筑数据版本不匹配');
  const count=data.getUint32(4,true), result=[];
  let cursor=8;
  for(let i=0;i<count;i++){
    const height=data.getUint16(cursor,true)*.1, base=data.getUint16(cursor+2,true)*.1;
    const use=data.getUint8(cursor+4), flags=data.getUint8(cursor+5), nr=data.getUint16(cursor+6,true);
    cursor+=8;
    const rings=[];
    for (let j=0;j<nr;j++) {
      const n=data.getUint16(cursor,true);cursor+=2;
      const ring=[];
      for(let k=0;k<n;k++,cursor+=4) ring.push([data.getInt16(cursor,true)*.5,data.getInt16(cursor+2,true)*.5]);
      rings.push(ring);
    }
    if (rings[0]?.length>=3) result.push({height,base,use,heightSource:flags&3,mappedHeight:(flags&3)>=2,roofTone:(flags>>5)&3,reviewedDistrict:!!(flags&8),interpreted:(flags&132)===132,streetFrontage:(flags&132)===128,rings});
  }
  if(cursor!==data.byteLength)throw new Error('城市建筑记录未读完整');
  return result;
}

function drawBuilding(batch,b,geo,index) {
  drawCityVolume(batch,b,geo,index);
}

// Make a small draw batch per neighbourhood. Small roofs beyond the visible
// window are already present in the ground imagery; the skyline remains in 3D.
export async function buildCity(parent,geo,frame,material,index,buffer,bridgeFootprint,residentialBlocks=[],islandFootprints) {
  const {ordinaryBuildingSurvey} = await import('./ordinary-building-surveys.js');
  const tiles=new Map();
  function centroid(ring) {
    let x=0,z=0;
    for (const p of ring) {x+=p[0];z+=p[1];}
    return [x/ring.length,z/ring.length];
  }
  function reserved(x,z,ring,lot) {
    return (!lot && (siliReserved(x,z) || replacesGardenBuilding(ring))) ||
      airportIndustryBuilding(x,z) || airportWorksReserved(frame,x,z) ||
      landmarkReserved(x,z,ring) || nanhuBuildingsReserved(x,z) || bridgeFootprint?.(x,z);
  }
  const survey = ordinaryBuildingSurvey(({rings}) => {
    const [x,z] = centroid(rings[0]);
    return !reserved(x,z,rings[0]) && !meetsAuthoredFootprint(index,rings,geo);
  });
  function enqueue(b) {
    const pieces=adjustedGroundBodies(b);
    if(pieces===undefined)return alongRoad(b);
    for(const rings of pieces)alongRoad({...b,rings,correctedResidentialFootprint:true});
  }
  function alongRoad(b) {
    const parts=roadEdgeBodies(b);
    if(parts===undefined)return place(b);
    // Keep these bends at distance too. A straightened chord can block the lane.
    for(const rings of parts)place({...b,rings,correctedResidentialFootprint:true,verifiedLaneTrim:true});
  }
  function place(b) {
    if (survey.retiredAfterTrim(b)) return;
    const parts=passageParts(b);
    if (!parts) return collect(b);
    for (const part of parts) collect(part);
  }
  function collect(b) {
    const ring=b.rings[0];
    const [x,z]=centroid(ring);
    b.x=x;b.z=z;
    if(reserved(x,z,ring,b.lot))return;
    if(!b.lot && !b.mappedHeight)b.height=parkBuildingHeight(x,z,b.height);
    const ix=Math.floor(x/tileSize),iz=Math.floor(z/tileSize),key=ix+','+iz;
    let tile=tiles.get(key);
    if(!tile){tile={x:(ix+.5)*tileSize,z:(iz+.5)*tileSize,small:[],large:[]};tiles.set(key,tile);}
    const minor=!b.reviewedDistrict && b.height<24 && Math.abs(signedArea(ring))<950;
    (minor?tile.small:tile.large).push(b);
  }
  const outlines = decodeCityLayout(buffer).filter(building => {
    const [ring] = building.rings;
    if (upgradeCorners.has(ring[0].join(',')) &&
      !building.base && upgradedRings.has(JSON.stringify(building.rings))) return false;
    if (!building.streetFrontage) return true;
    const [x,z] = building.rings[0][0];
    return ![geo.islands.xiamen,geo.islands.gulangyu].some(island => island && inRing(x,z,island));
  });
  if (islandFootprints) outlines.push(...decodeCityLayout(islandFootprints));
  const base = deduplicateResidentialFootprints(outlines,geo.islands.xiamen);
  const residentialCity = applyResidentialBlocks(base,residentialBlocks);
  for(const building of applyResidentialCourts(residentialCity)) {
    if(retiredOrdinaryBuilding(building))continue;
    if(replacesJinyuanBuilding(building))continue;
    if(replacesWorkplaceFootprint(building))continue;
    if(replacesSignature(building) || replacesWinlandFootprint(building))continue;
    const surveyedPieces = lianqianFootprintPieces(building) ?? eastDistrictFootprintPieces(building)
      ?? publicServiceFootprintPieces(building) ?? seaWorldFootprintPieces(building) ??
      dongduNeighborhoodFootprintPieces(building);
    if (surveyedPieces) {
      for (const rings of surveyedPieces) enqueue({...building,rings});
      continue;
    }
    if(replacesGaoqiApproachVolume(building))continue;
    const lanePieces=gaoqiLegacyLanePieces(building);
    if(lanePieces){
      for(const rings of lanePieces) enqueue({...building,rings,
        correctedResidentialFootprint:true,verifiedLaneTrim:true});
      continue;
    }
    const neicuoao = islandLanePieces(building) ?? neicuoaoPieces(building);
    if (neicuoao) {
      for (const part of neicuoao) enqueue(part);
      continue;
    }
    if(replacesHuizhiFootprint(building))continue;
    const pieces=oldTownFootprints(building);
    const ordinary = pieces === undefined
      ? [fitJinyuanFrontage(building)]
      : pieces.map(rings=>({...building,rings}));
    for (const body of ordinary) {
      let volumes = islandResidencePieces(body) ?? [body];
      if (volumes.some(volume=>volume.rings!==body.rings &&
        meetsAuthoredFootprint(index,volume.rings,geo) && survey.replace(volume)?.length!==0))
        volumes = [body];
      for (const volume of volumes) {
        const replacements=survey.replace(volume);
        if (!replacements) enqueue(volume);
        else for (const rings of replacements) enqueue({...volume,rings,ordinarySurvey:true,correctedResidentialFootprint:true});
      }
    }
  }
  for(const home of neicuoaoImageHouses) enqueue({...home});
  for(const home of siliHomes) enqueue({...home});
  for(const volume of gaoqiApproachVolumes) enqueue({...volume,reviewedDistrict:true,approachSurvey:true});
  for(const volume of survey.volumes) enqueue(volume);
  const lowMeshes=[];
  let lastYield=performance.now();
  for(const tile of tiles.values()){
    for(const group of [tile.large,tile.small]){
      if(!group.length)continue;
      const batch=new MeshBatch();
      for(const b of group)drawBuilding(batch,b,geo,index);
      const mesh=batch.finish(parent,material,'厦门实景街区');
      if(mesh){
        mesh.castShadow=mesh.receiveShadow=true;
        if(group===tile.small)lowMeshes.push({mesh,x:tile.x,z:tile.z});
      }
    }
    if(performance.now()-lastYield>22){
      await new Promise(resolve=>setTimeout(resolve,0));lastYield=performance.now();
    }
  }
  let lastX=Infinity,lastZ=Infinity,lastRadius;
  return (x,z,radius=6500)=>{
    if(radius===lastRadius && (lastX-x)**2+(lastZ-z)**2<90**2)return;
    lastX=x;lastZ=z;lastRadius=radius;
    for(const t of lowMeshes)t.mesh.visible=(x-t.x)**2+(z-t.z)**2<radius**2;
  };
}
