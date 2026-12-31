import { replacedStageFootway } from './xmu-siming/stage-layout.js';
import { rampJoint } from './xiangan-joints.js';
import { replacesEastParkFootway } from './parks/east/layout.js';
import { replacesIslandParkFootpath } from './parks/island/layout.js';
import { replacesBayFootway } from './parks/bay-access.js';
import { replacesYunhaiFootway } from './parks/yunhai/layout.js';
import { replacesLinhaiFootway } from './parks/linhai/layout.js';
import { replacesNanhuFootway } from './parks/nanhu/layout.js';
import { replacesExpoStreet } from './parks/yuanbo-ground/layout.js';
import emergencyAlignments from './emergency-road-alignments.json' with {type:'json'};
import { StreetBatch } from './street-shoulders.js';
import { streetSection, hubinSideLane, frontageSection, deckJoint, deckProfile } from './island-street-repairs.js';
import { addAccessJoin, addStreetCrossings, streetCrossings } from './island-crossings.js';
import { registerPavement } from './road-pavement.js';
import { neighborhoodStreetFragments } from './neighborhood-roads.js';
import { addNeighborhoodStreetDetails } from './neighborhood-road-detail.js';
import { buildStreetFrontage, mappedSidewalkFinish, streetFrontageProfiles } from './street-frontages.js';
import { addGuanriMedianOpening, addQianpuJunction, insideQianpuJunction } from './qianpu-junction.js';
import { roadDeckHeight, overlapsCarriageway, pierOverRoad, groundJunctions, bankLanding,hubinSlip,medianOffset,sectionWidth,westBridgeMouth,xianyueDesign } from './island-road-surface.js';
import { addFanghuFrontageMarkings, xianyueBridgeSection, xianyuePier } from './xianyue-viaduct.js';
import {
  bridgeWaterFloor, layMainlandStrip, mainlandRoadWater, mainlandStreet, roadVegetationMask,
} from './mainland-street-surface.js';
import { replacesJinbangFootbridge } from './jinyuan-street.js';
import { replacesTalentFootbridge } from './talent-center/street-edits.js';
import { replacesMuseumEntranceFootway } from './culture-halls/street-edits.js';
import { lulingConnector, lulingConnectorWidth, withLulingJunctions } from './luling-ramps.js';
import { replacesYundangPath } from './yundang-paths.js';
import { replacesCoastStreet, replacesNorthernRecord } from './coast/layout.js';
import { insidePark } from './parks/layout.js';
import { replacesXiagangStreet } from './xiagang-layout.js';
import { replacesStreet } from './old-town-layout.js';
import { replacesHubinStreet,hubinApproach,isLegacyHubinLane,insertHubinEndRows,hubinEndPaving,avenue as hubinAvenue } from './hubin-layout.js';
import { railwayReserved } from './railway-layout.js';
import { replacesWucunFootbridge, replacesWucunStreet } from './wucun-layout.js';
import { brtLinks, replacesBrtRoad } from './brt-layout.js';
import { replacesCampusStreet } from './campus-layout.js';
import { addFixture, fixtures } from './city-night-lighting.js';
import { MeshBatch, litSurface, cylinder, box, inRing, mix } from './scenery-mesh.js';
import { airportRoadReserved } from './airport-layout.js';
import { gulangyuReserved } from './landmark-gulangyu.js';
import { drawShoreFork } from './gulangyu-shore-junctions.js';
import { gulangyuStreetPoints, islandPaving } from './gulangyu-street-surface.js';
import { inIslandBounds } from './gulangyu-layout.js';
import { chenggongLayer, reachesYanwuFromLujiang, replacesYanwuPlatformTile } from './yanwu-layout.js';

const roadTones = ['#a2957d', '#787a71', '#777d73', '#737a72', '#717775', '#6f7472', '#67706e'];
// Local streets used by the service vehicles also provide wheel contact heights.
const serviceRoadSeed = 172;
const serviceAreas = Object.values(emergencyAlignments).map(({centerline})=>{
  const xs=centerline.map(p=>p[0]),zs=centerline.map(p=>p[1]);
  return [Math.min(...xs)-12,Math.max(...xs)+12,Math.min(...zs)-12,Math.max(...zs)+12];
});
const widths = [1.6, 3.6, 5.4, 7.7, 10.5, 13.6, 18];
function islandLantern(batch, lights, point) {
  const [x, ground, z] = point;
  cylinder(batch, x, z, ground - 0.14, ground + 0.25, 0.18, 0.13, '#746e61', 6);
  cylinder(batch, x, z, ground + 0.23, ground + 3.08, 0.083, 0.056, '#55594e', 6);
  cylinder(
    batch,
    x,
    z,
    ground + 3.08,
    ground + 3.53,
    0.17,
    0.21,
    '#e3cc9a',
    5,
    0,
    '#908475',
    litSurface.spine
  );
  cylinder(batch, x, z, ground + 3.53, ground + 3.77, 0.24, 0.02, '#575747', 5);
  lights.add(x, ground + 3.35, z, '#ffce86', 1.18);
}

export function bridgeCorridors(roads) {
  const cells=new Map(),cell=85;
  for(const road of roads.flatMap((r) => [r, ...(r.approaches ?? [])])){
    if(road.surfaceStreet)continue;
    const reach = road.streetClearance ?? 24;
    const n=Math.ceil(road.length/Math.min(13, reach * .61));
    for(let i=0;i<=n;i++){
      const point=road.step(i/n);
      point.reach2 = reach * reach;
      for(let cx=Math.floor((point.x-reach)/cell);cx<=Math.floor((point.x+reach)/cell);cx++)
        for(let cz=Math.floor((point.z-reach)/cell);cz<=Math.floor((point.z+reach)/cell);cz++){
          const key=cx*2048+cz;
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(point);
        }
    }
  }
  return (x,z,dx,dz)=>{
    const points=cells.get(Math.floor(x/cell)*2048+Math.floor(z/cell));
    return points?.some(p=>(p.x-x)**2+(p.z-z)**2<p.reach2 && (dx === undefined || Math.abs(dx*p.rz-dz*p.rx)>.72));
  };
}

function* streetJunctions(records,geo,cooperative) {
  let visited=0;
  const nodes=new Map();
  for(const r of records){
    if(cooperative && (++visited%32)===0)yield;
    const elevated=Boolean(r[1]&1)||r[2]>0;
    for(const i of [3,r.length-2]){
      const x=r[i],z=r[i+1],key=x+','+z;
      const h=geo.heightAt(x,z);
      const proposal=elevated?h+4.8+Math.max(0,r[2]-1)*4.6:h;
      nodes.set(key,Math.min(nodes.get(key)??Infinity,proposal));
    }
  }
  return nodes;
}

export function visualStreetRecord(record) {
  const [kind, flags, layer] = record;
  if (record.way || kind > 1 || flags & 1 || layer !== 0) return false;
  if (kind < 1) return true;
  // Emergency vehicles also drive otherwise unclassified service streets.
  const xs=[], zs=[];
  for(let i=3;i<record.length;i+=2){ xs.push(record[i]); zs.push(record[i+1]); }
  const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
  return !serviceAreas.some(([a,b,c,d])=>x1>=a && x0<=b && z1>=c && z0<=d);
}

// Eastern Xianyue, including the surface section and the Jinshan flyover.
// Hardware and spacing are estimates fitted to the game deck and shoulders.
const eastXianyue=(x,z)=>x>3110 && x<5340 && Math.abs(z+.46*x+1035)<245;
function drawArterialLight(batch,lights,way,at,width,used){
  const [x,y,z]=at(width*.5-.19),[hx,,hz]=at(width*.5-1.82);
  if(overlapsCarriageway(way,x,z) || overlapsCarriageway(way,hx,hz))return;
  if(used.some(([a,b])=>(x-a)**2+(z-b)**2<12**2))return;
  used.push([x,z]);
  const top=y+7.82,angle=Math.atan2(hz-z,hx-x);
  cylinder(batch,x,z,y-.14,top,.115,.074,'#758282',6);
  box(batch,(x+hx)/2,(z+hz)/2,1.76,.13,top-.12,top+.02,'#8e999b','#a5aba9',0,0,angle);
  box(batch,hx,hz,.92,.39,top-.22,top-.07,'#b4b8af','#889291',0,0,angle);
  addFixture(lights,[hx,top-.24,hz],fixtures.boulevard);
}

// These connections run below, alongside or beyond a separately modelled
// bridge. A corridor in plan alone cannot identify the missing layer.
const separateApproaches=new Set([
  127162301,177695032,456519279, // Dongdu
  1189632645,1132589717,1132589718,1395413632,1395413633,1395413627,550790198 // Fangzhong
]);
export function* buildStreetBatches(parent, geo, records, material, frame, lights, modeledRoads, options = {}) {
  const reserved=options.reserved ?? bridgeCorridors(modeledRoads);
  const junctions=yield* streetJunctions(records,geo,options.cooperative);
  for (const [x,z] of options.groundEnds ?? []) junctions.set(x+','+z,geo.heightAt(x,z));
  const vegetation = options.vegetation ?? roadVegetationMask(geo);
  const crossings = options.visualOnly ? null : streetCrossings(records);
  const sectors = new Map(),mastSites=[];
  const sidewalkSectors = new Map();
  for(const sourceRecord of records)for(const record of neighborhoodStreetFragments(sourceRecord)) {
    yield;
    const [kind, flags, layer, ...source]=record;
    const way=record.way;
    const section=streetSection(record);
    const replaced = way && crossings?.cuts.get(way.id);
    const legacyHubinLane=isLegacyHubinLane(record);
    if (replacesWucunFootbridge(record) || replacedStageFootway(record)) continue;
    if (replacesJinbangFootbridge(kind,flags,source) || replacesTalentFootbridge(kind,flags,layer,source)) continue;
    if (replacesMuseumEntranceFootway(record)) continue;
    const approachLayer=chenggongLayer(record);
    if(approachLayer===1)continue;
    const flat = section?.alignment ?? withLulingJunctions(kind, flags, layer, source);
    const bridge=Boolean(flags&1)||layer>0;
    const frontage = bridge || options.visualOnly ? [] : streetFrontageProfiles(way);
    const frontageSections = [];
    const viaduct=xianyueDesign.has(way);
    if (flat.length < 4 || replacesNorthernRecord(kind,bridge,flat)) continue;
    if (bridge && kind < 1 && replacesYanwuPlatformTile(flat)) continue;
    const mainland = mainlandStreet(flags);
    const yanwuContinuation = !bridge && kind === 4 && reachesYanwuFromLujiang(flat);
    const island = kind <= 1 && inIslandBounds(flat[0], flat[1])
      && (inRing(flat[0],flat[1],geo.islands.gulangyu) || inRing(flat.at(-2),flat.at(-1),geo.islands.gulangyu));
    // Xiamen stream records carry the mainland flag even when the first
    // station lies outside the simplified island ring beside a seawall.
    const sideLane = options.visualOnly && mainland && !bridge && !island && !layer && kind <= 1;
    // Two walks start at the eastern abutment and diverge immediately.
    // The inner one continues as a third record south of the last pier.
    let quay = 0;
    if (sideLane && kind === -1) {
      if (flat[0] === 5203 && flat[1] === -6529) quay = flat[2] === 5203 ? 1.766 : 1.798;
      if (flat[0] === 5309 && flat[1] === -5731) quay = 1.798;
    }
    const singleLane = lulingConnector(kind, flags, layer, flat);
    const surveyedIsland = island && !bridge && layer === 0;
    const points = surveyedIsland ? gulangyuStreetPoints(flat) : [],
      baseWidth = section?.width ?? record.localLaneWidth ?? (way ? way.width : singleLane ? lulingConnectorWidth :
        island ? (kind === -1 ? 2.05 : kind === 0 ? 3.25 : 4.35) : widths[kind + 1]),
      shade = record.localLaneWidth ? '#969086' : roadTones[kind + 1];
    const hubinWay=way && ['湖滨北路','湖滨东路'].includes(way.name);
    if (!surveyedIsland) for (let i = 2; i < flat.length; i += 2) {
      const x0 = flat[i - 2],
        z0 = flat[i - 1],
        dx = flat[i] - x0,
        dz = flat[i + 1] - z0,
        ramp=section?.through || section?.offsets || way && [127474867,511774385,1132589717,1395413632,128159885,152284667,346692341,127474861,346692345,
          129196649,1132589719,129281099,662745250].includes(way.id) || (way?.id===550790198 && x0>2420)
          || (way?.id===128671324 && z0<2290),
        nearHubin=hubinWay && x0>-3420 && x0< -1660 && z0< -200 && z0>-1150,
        steps = Math.ceil(Math.hypot(dx, dz) / (nearHubin || (z0>630 && (way?.id===441793403 || way?.id===164551389)) ? 2 : ramp ? 4 : way?.neighborhood ? 5 : island ? 7.5 : viaduct ? 12 : 24));
      for (let j = 0; j < steps; j++) points.push([x0 + (dx * j) / steps, z0 + (dz * j) / steps]);
    }
    if (!surveyedIsland) points.push(flat.slice(-2));
    if(way?.name==='湖滨北路')insertHubinEndRows(points);
    // The two arms meet obliquely on a third street. Give each mouth its
    // own perpendicular edge, leaving the inside corner to the junction.
    if(way?.id===662745250) {
      const k=points.findIndex(([x,z])=>x===2883.5 && z===-5960.1);
      if(k>0 && k+1<points.length)points.splice(k,0,Object.assign([...points[k]],{endArm:true}));
    }
    if (points.length < 2) continue;
    const m = points[Math.floor(points.length / 2)];
    const key = Math.floor(m[0] / 2900) + ',' + Math.floor(m[1] / 2900);
    if (!sectors.has(key)) sectors.set(key, new StreetBatch());
    let batch = sectors.get(key);
    const sidewalk = record.sidewalk;
    if (sidewalk && !sidewalkSectors.has(key)) sidewalkSectors.set(key, { batch:new MeshBatch(), ways:[] });
    const sidewalkSector = sidewalk ? sidewalkSectors.get(key) : null;
    let sidewalkLength = 0;
    const span=bridge ? points.slice(1).reduce((d,p,i)=>d+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0) : 0;
    const seaEnd=section?.landing;
    const fromSea=seaEnd && section.deck.joint==='start';
    // The modelled bridge ends 5.2 m above the terrain datum. Blend into
    // the same junction height used by the other end of each street.
    const seaHeight=seaEnd && geo.heightAt(...seaEnd)+5.2;
    const head=fromSea ? seaHeight : junctions.get(flat[0]+','+flat[1]);
    const tail=seaEnd && !fromSea ? seaHeight : junctions.get(flat.at(-2)+','+flat.at(-1));
    let station=0, nextPier=20;
    let prev,
      along = 0;
    const spacing = kind < 0 ? 69 : 44;
    let nextLantern = 7 + (Math.abs(flat[0] * 13 + flat[1] * 7) % spacing);
    for (let i = 0; i < points.length; i++) {
      if(options.cooperative && batch.indices.length>9000){
        const mesh=batch.finish(parent,material,'滨海街巷 '+key);
        mesh.receiveShadow=true;
        batch=new StreetBatch();sectors.set(key,batch);
        yield;
      }
      if(options.cooperative && (i%16)===0)yield;
      const p = points[i],
        last = points[Math.max(0, i - 1)],
        next = points[Math.min(points.length - 1, i + 1)];
      if(last.endArm)prev=undefined;
      const dx = next[0] - last[0],
        dz = next[1] - last[1],
        l = Math.hypot(dx, dz);
      const approach=hubinWay && l>.03 && hubinApproach(way,...p,dx/l,dz/l);
      if(i)station+=Math.hypot(p[0]-last[0],p[1]-last[1]);
      // The ground-level Fangzhong carriageway continues under the
      // Xiang'an Approach, over 7 m below the registered bridge corridor.
      const underpass = approachLayer===0 || (section?.through && station>=section.through[0] && station<=section.through[1])
        || separateApproaches.has(way?.id) ||
        (!bridge && way?.id===127162492 && p[0]>2934 && p[0]<2976) ||
        (way?.id===1132589719 && p[0]>3755 && p[0]<3840);
      const stationEnd = (way?.id===164551389 && p[1]<714) || (way?.id===441793403 && p[1]<726);
      if (l < .03 || (kind < 0 && insidePark(...p)) || airportRoadReserved(frame, ...p, bridge, kind, way?.id)
          || replacesExpoStreet(...p,dx/l,dz/l,kind,bridge)
          || (mainland && kind === -1 && (replacesYundangPath(...p, dx/l, dz/l, !!bridge) || replacesBayFootway(...p, dx/l, dz/l, !!bridge) || replacesIslandParkFootpath(...p, dx/l, dz/l, !!bridge) || replacesEastParkFootway(...p, dx/l, dz/l, !!bridge) || replacesYunhaiFootway(...p, dx/l, dz/l, !!bridge) || replacesLinhaiFootway(...p, dx/l, dz/l, !!bridge) || replacesNanhuFootway(...p, dx/l, dz/l, !!bridge)))
          || (!bridge && !mainland && (geo.waterAt(...p) || (geo.rawHeightAt(...p)<.12 && !geo.isletAt(...p))))
          || (!bridge && (replacesStreet(...p,dx/l,dz/l) || (!layer && replacesXiagangStreet(...p,dx/l,dz/l,kind))))
          || (way?.id!==129252309 && (approach ? approach.inside>(approach.path===hubinAvenue ? .0001 : 2.15) : (!(way?.flags&2) && replacesHubinStreet(...p,dx/l,dz/l,legacyHubinLane))))
          || (!way && replacesCoastStreet(...p,dx/l,dz/l,bridge,kind))
          || (!stationEnd && replacesWucunStreet(...p,dx/l,dz/l,bridge))
          || (!way && replacesBrtRoad(...p,dx/l,dz/l,bridge,kind))
          || (!bridge && replacesCampusStreet(...p,dx/l,dz/l))
          || (!bridge && kind <= 1 && railwayReserved(...p))
          || (kind>=1 && !yanwuContinuation && !way?.haicangEnd && !underpass && reserved(...p,dx/l,dz/l)) || gulangyuReserved(p[0],p[1],p.profile?.way)) {
        prev = undefined;
        if (frontage.length && frontageSections.at(-1)) frontageSections.push(null);
        continue;
      }
      let deck;
      if(way && bridge) deck=roadDeckHeight(geo,way,station,...p)-.39;
      else if(section?.deck?.height) deck=deckProfile(section.deck.height,station)-.416;
      else if(bridge){
        const t=span>0?station/span:0;
        const rise=Math.min(1,station/52,(span-station)/52);
        deck=Math.max(head*(1-t)+tail*t,geo.heightAt(...p)+rise*(5.2+Math.max(0,layer-1)*4.5));
        if(section?.deck?.lift)deck+=deckProfile(section.deck.lift,station);
        if (mainland) deck = Math.max(deck, bridgeWaterFloor(geo, ...p));
      }
      if(seaEnd){
        const distance=fromSea?station:span-station;
        deck=mix(seaHeight-.026,deck,Math.min(1,distance/36));
      }
      const tie=way && rampJoint(geo,way.id,station);
      if(tie && bridge)deck=mix(deck,tie.h-.39,tie.grade);
      const westMouth=westBridgeMouth(way,station);
      const narrow = record.sidewalkNarrow;
      const local=frontageSection(section,station);
      const taper = section?.nose ? Math.min(1,
        Math.hypot(p[0]-section.nose[0],p[1]-section.nose[1])/section.taper) : 1;
      const width = taper < 1 ? mix(1.35,baseWidth,taper) : narrow ? mix(narrow.width, baseWidth, Math.max(0, Math.min(1, (station - narrow.end) / 5)))
        : local?.width ?? p.sectionWidth ?? p.profile?.width ?? westMouth?.width ?? (way ? sectionWidth(way,station) : baseWidth);
      const landing=way && bankLanding(way,station);
      const graded=way && ((way.id===128671324 && station<47) || way.id===hubinSlip || landing ||
        way.id===128159885 || (way.id===128827094 && station<30) || (way.id===550790198 && station>1640) || !!tie);
      const endApron=approach && approach.path===hubinAvenue && Math.abs(approach.beyond)<14;
      const outward=medianOffset(way,station)+(local?.offset??0);
      const joint=xianyueDesign.endFrame(way,i===0,i===points.length-1)
        ?? deckJoint(section,i===0,i===points.length-1);
      const groundAxis=section?.deck?.rampAxis && (fromSea?i===points.length-1:i===0)
        ? section.deck.rampAxis : null;
      const ux=groundAxis ? groundAxis[0]/Math.hypot(...groundAxis) : p.axis?.[0]??joint?.ux??dx/l;
      const uz=groundAxis ? groundAxis[1]/Math.hypot(...groundAxis) : p.axis?.[1]??joint?.uz??dz/l;
      const at = (r, extra = 0) => {
        let x = p[0] - uz * (r+outward), z = p[1] + ux * (r+outward);
        // Match layMainlandStrip on both sides of the shoulder seam.
        if(groundAxis)return [x,geo.roadTerrainAt(x,z)+.39,z];
        if(joint && !seaEnd && section?.deck?.mouth){
          const [mx,mz,my]=section.deck.mouth;
          return [mx-uz*r,my+extra-.026,mz+ux*r];
        }
        if (p.cut) {
          const dot=(x-p[0])*p.cut.nx+(z-p[1])*p.cut.nz;
          x-=p.cut.dx*dot;
          z-=p.cut.dz*dot;
        }
        if(westMouth){
          x+=r*(westMouth.nx+dz/l)*westMouth.blend;
          z+=r*(westMouth.nz-dx/l)*westMouth.blend;
        }
        if(approach){
          const side=r*(10.64+1)/width;
          x+=(approach.x-approach.uz*side-x)*approach.blend;
          z+=(approach.z+approach.ux*side-z)*approach.blend;
        }
        if(endApron && !bridge){
          // The shoulder and asphalt meet at the same elevation here.
          return [x,hubinEndPaving(geo,x,z,geo.roadTerrainAt(x,z)+.39),z];
        }
        if(tie){
          const y=bridge ? deck+.39 : mix(geo.roadTerrainAt(x,z)+.39,tie.h,tie.grade);
          return [mix(x,tie.x+tie.rx*tie.sign*r,tie.blend),y+extra,mix(z,tie.z+tie.rz*tie.sign*r,tie.blend)];
        }
        if(way?.id===128159885)return [x,geo.roadTerrainAt(...p)+.39+extra,z];
        if(graded)return [x,roadDeckHeight(geo,way,station,x,z)+extra,z];
        return [x, Math.max(0.12, (deck??geo.heightAt(x, z)) + 0.39 + extra), z];
      };
      // Do not place a second slab or column inside the existing ramp.
      // Chenggong Avenue shares the last part of the on-ramp. Its
      // surveyed gap to the mainline decreases linearly on either
      // side of the bend at 199 m. Clip the inner edge to just inside
      // the 5.525 m half-deck, then let the main road carry both paths.
      const mergeLane=way?.id===127474867;
      const gap=mergeLane ? Math.max(17.87-.04697*station,16.38-.03949*station) : Infinity;
      const inner=mergeLane ? Math.min(width/2-.5,Math.max(-width/2,5.22-gap)) : -width/2;
      const joined=tie?.blend===1 || (mergeLane && gap<1.82) || (section?.exit && station<20);
      const road = { p, station, taper, graded, joined, endApron, lo: at(inner), hi: at(width / 2) };
      if (record.localLaneTerminal && i === points.length - 1) {
        [road.lo, road.hi] = record.localLaneTerminal.map(([x, z]) => [x, geo.roadTerrainAt(x, z) + .39, z]);
      }
      if (frontage.length) frontageSections.push(road);
      if(viaduct)road.clearance=deck-geo.heightAt(...p);
      if(bridge && prev && !joined && !prev.joined){
        for(const side of ['lo','hi']){
          const a=prev[side],b=road[side];
          const depth=viaduct ? .90 : .82;
          const fascia=[a,b,[b[0],b[1]-depth,b[2]],[a[0],a[1]-depth,a[2]]];
          batch.face(viaduct && side==='hi'?fascia.toReversed():fascia,'#9caaa8');
        }
        if(station>=nextPier && !(section?.exit && station<108) && deck>geo.heightAt(...p)+2.2 && (!way || !pierOverRoad(way,...p))){
          const ground=Math.max(-2,geo.rawHeightAt(...p));
          if(viaduct)xianyuePier(batch,p[0],p[1],ground-.3,deck+.39,width,Math.atan2(dx,dz));
          else cylinder(batch,p[0],p[1],ground-.3,deck-.43,Math.max(.55,width*.085),Math.max(.67,width*.106),'#a6afa7',7);
          nextPier=station+43;
        }
      }
      if (island) {
        if (p.fork) drawShoreFork(batch,geo,p.fork);
        if (width > 3) {
          road.inL = at(-width / 2 + 0.23, 0.035);
          road.inR = at(width / 2 - 0.23, 0.035);
        }
        if (prev) {
          const length = Math.hypot(p[0] - prev.p[0], p[1] - prev.p[1]);
          if (length > 0.03 && !prev.p.repeat) islandPaving(batch, geo, prev, road, length, along, width);
          along += length;
          if (!options.medium && !prev.p.repeat && !(prev.p.profile && kind < 0) && along >= nextLantern && (kind >= 0 || geo.coverAt(...p) !== 2)) {
            islandLantern(batch, lights, at(width / 2 + 0.35, -0.39));
            nextLantern = along + spacing;
          }
        }
        prev = road;
        continue;
      }
      // Surface carriageways parallel to the BRT between Longshanqiao and Wolong.
      let ledSide = 0;
      if (!bridge && kind===4 && p[0]>=78 && p[0]<=1382 && p[1]>-100 && p[1]<165) {
        const near=brtLinks.xiahe.path.nearest(...p);
        const alignment=(near.ux*dx+near.uz*dz)/l;
        if (near.distance<31 && Math.abs(alignment)>.94)
          ledSide=Math.sign(near.side*alignment) || 1;
      }
      if (kind >= 2) {
        // Leave room for the inside wheel at a tight bend. The 253291581
        // hairpin needs the extra asphalt only at its 388 m vertex.
        const bendMargin=way && ([128827094,652602321,662745250,663114653,1347536898].includes(way.id)
          || (way.id===253291581 && Math.abs(station-388)<4));
        const shoulder = section ? .35*taper : bendMargin ? .17 : westMouth ? .5+.1*westMouth.blend : way ? .5 : singleLane ? .25 : .6;
        road.a = at(inner + Math.min(shoulder, Math.max(0, gap-9.1)), 0.026);
        road.b = at(width / 2 - shoulder, 0.026);
        road.front = hubinSideLane(way,station,at);
      }
      if (viaduct && prev) {
        xianyueBridgeSection(batch,xianyueDesign,way,prev,road,options.furniture ? 'deck' : 'all');
        options.furniture?.(way,prev,road);
      }
      if (prev && !(joined && prev.joined) && !replaced?.some(([a,b]) => {
        const mid = (station+prev.station)/2;
        return mid > a && mid < b;
      })) {
        const top = (corners, color, style, seed, uv) => {
          if(!bridge && (road.endApron || prev.endApron)){
            batch.top(corners,color,style,seed,uv);
            vegetation.add?.(corners);
          } else if (mainland && !bridge && !graded && !prev.graded) layMainlandStrip(batch, geo, corners, color, style, seed, uv, vegetation.add, quay);
          else batch.top(corners, color, style, seed, uv);
        };
        if (kind >= 2) {
          // Share the asphalt edges with the shoulders, including on sloping ground.
          // At a skewed merge the first shared edge is still running
          // pavement. A conventional shoulder here cuts across the outer lane.
          const merge = replaced?.some(([a,b]) => Math.abs(station-a)<.001 || Math.abs(prev.station-b)<.001)
            && crossings.merges.get(way.id);
          const shoulder = side => merge === side ||
            (section?.exit && side===-1 && station<99) ||
            (side===1 && way?.id===511774385 && station>180 && station<380) ? ['#686e70',litSurface.streetAsphalt] : ['#aeaa99'];
          top([prev.lo, prev.a, road.a, road.lo], ...shoulder(-1));
          const side = road.front, previous = prev.front;
          const access = side && (side.fraction || previous.fraction);
          if (access) {
            if (previous.split || side.split)
              top([prev.hi,previous.inside,side.inside,road.hi], '#627b45');
            top([previous.inside,previous.outside,side.outside,side.inside], '#737878', litSurface.streetAsphalt);
          }
          if (access && !side.split && !previous.split)
            top([prev.b, prev.hi, road.hi, road.b], '#686e70', litSurface.streetAsphalt);
          else top([prev.b, prev.hi, road.hi, road.b], ...shoulder(1));
          // Metres along the centreline keep dash and light spacing continuous through bends.
          const uv=[[-1,prev.station],[1,prev.station],[1,station],[-1,station]];
          if (singleLane) {
            const asphaltUV = [[-width / 2, prev.station], [width / 2, prev.station],
              [width / 2, station], [-width / 2, station]];
            top([prev.a, prev.b, road.b, road.a], shade, litSurface.streetAsphalt, 0, asphaltUV);
          } else {
            const unmarked=section?.slip || (section?.exit && station<98) || (mergeLane && station>178) || taper < 1 || prev.taper < 1 || (way?.id===152284667 && station>174 && station<198) ||
              (!bridge && insideQianpuJunction((prev.p[0]+p[0])/2,(prev.p[1]+p[1])/2));
            const style=unmarked ? litSurface.streetAsphalt : ledSide ? litSurface.lianqianLED : litSurface.avenue;
            const asphalt = section || (way && !bridge && !way.neighborhood) ? '#686e70' : shade;
            const code = way?.id===152284667 && station<=197 ? 102 : way ? 100 + way.lanes[1]*10 + way.lanes[0] : section ? 100 + section.lanes : kind;
            top([prev.a, prev.b, road.b, road.a], asphalt, style, code, uv);
          }
        } else if (sidewalk) {
          const [color, pattern] = mappedSidewalkFinish(sidewalk.surface);
          const uv = [[0, prev.station], [width, prev.station], [width, station], [0, station]];
          const corners = [prev.lo, prev.hi, road.hi, road.lo];
          const sidewalkBatch = sidewalkSector.batch;
          const before = sidewalkBatch.indices.length;
          if (mainland) layMainlandStrip(sidewalkBatch, geo, corners, color, pattern, 0, uv, vegetation.add);
          else sidewalkBatch.top(corners, color, pattern, 0, uv);
          if (sidewalkBatch.indices.length > before) sidewalkLength += station - prev.station;
        } else {
          if (!way && mainland && !bridge && !layer) {
            if (i===1) addAccessJoin(batch,geo,kind,0,prev.p,shade,vegetation.add);
            if (i===points.length-1) addAccessJoin(batch,geo,kind,-1,p,shade,vegetation.add);
          }
          const surface=!bridge && kind===1 && (way?.neighborhood || serviceAreas.some(([x0,x1,z0,z1])=>p[0]>=x0 && p[0]<=x1 && p[1]>=z0 && p[1]<=z1));
          const corners=[prev.lo, prev.hi, road.hi, road.lo];
          if (sideLane && !surface) {
            // The surface follows the same stations as the two strip edges.
            // Use metres across and along, including when subdivided on slopes.
            const uv=[[0,prev.station],[width,prev.station],[width,station],[0,station]];
            top(corners,shade,litSurface.sideLane,kind+1,uv);
          } else top(corners,shade,0,surface?serviceRoadSeed:0);
        }
      }
      const mounted=kind>=2 && eastXianyue(...p);
      // The pavement shader places its light pools 2π / .143 m apart.
      const period=2*Math.PI/.143;
      const atPool=prev &&
        Math.floor((station+.5*Math.hypot(next[0]-p[0],next[1]-p[1]))/period)>
        Math.floor((prev.station+station)*.5/period);
      // Extra stations at bridge seams must not multiply the streetlights.
      const dense=section?.through || section?.offsets || way?.id===127474867 || way?.id===511774385;
      if (!joined && kind >= 2 && (mounted || dense ? atPool : i % (kind >= 4 ? 3 : 5) === 0) && Math.abs(p[0]) < 8000 && p[1] > -9900) {
        const side=ledSide || 1;
        const [x,,z]=at(side*width/2);
        if (bridge || (!mainlandRoadWater(geo,...p) && !mainlandRoadWater(geo,x,z))) {
          if(mounted){
            drawArterialLight(batch,lights,way,at,width,mastSites);
          } else if (ledSide) {
            const y=geo.roadTerrainAt(x,z)+.39;
            const [hx,,hz]=at(side*(width/2-1.1));
            cylinder(batch,x,z,y,y+7.75,.12,.075,'#818985',6);
            box(batch,(x+hx)/2,(z+hz)/2,1.64,.38,y+7.62,y+7.80,
              '#c7ccc5','#959f9b',0,0,Math.atan2(hz-z,hx-x));
            addFixture(lights,[hx,y+7.59,hz],fixtures.led);
          } else lights.add(...at(width / 2, 4.4), kind >= 4 ? '#ffc685' : '#ffe7c4', kind >= 4 ? 1.55 : 1.1);
        }
      }
      prev = road;
    }
    if (frontageSections.length > 1) buildStreetFrontage(parent, geo, material, frontage, frontageSections);
    if (sidewalkLength > 0) sidewalkSector.ways.push([sidewalk.osm, sidewalkLength]);
  }
  for(const {id,x,z,ring,bank} of groundJunctions(records)){
    yield;
    if(crossings?.nodes.has(id) || insideQianpuJunction(x,z))continue;
    if(id===5319464645)continue; // Lüling has a continuous full-width bend here.
    if(!bank && ring.some(p=>mainlandRoadWater(geo,...p)))continue;
    const key=Math.floor(x/2900)+','+Math.floor(z/2900);
    if(!sectors.has(key))sectors.set(key,new StreetBatch());
    const bankLevel=bank ? geo.roadTerrainAt(x,z)+.33 : null;
    const surface=([x,z])=>[x,bankLevel??geo.roadTerrainAt(x,z)+.29,z];
    const center=surface([x,z]);
    for(let i=0;i<ring.length;i++){
      const a=surface(ring[i]),b=surface(ring[(i+1)%ring.length]);
      sectors.get(key).top([center,a,b],'#717775',litSurface.streetAsphalt);
    }
  }
  for (const [key, batch] of sectors) {
    yield;
    const mesh = batch.finish(parent, material, '滨海街巷 ' + key);
    if (mesh) {
      yield;
      mesh.receiveShadow = true;
      if (!options.visualOnly) registerStreetSurface(geo,mesh);
    }
    sectors.delete(key);
  }
  for (const [key, {batch,ways}] of sidewalkSectors) {
    yield;
    const mesh = batch.finish(parent, material, `已测绘人行道 · ${key}`);
    if (mesh) {
      mesh.receiveShadow = true;
      mesh.userData.sidewalkWays = ways;
    }
  }
  yield;
  if(crossings) addStreetCrossings(parent,geo,material,crossings.active,vegetation.add);
  if(records.some(r=>r.way?.id===1353914881))addQianpuJunction(parent,geo,material,vegetation.add);
  if(records.some(r=>r.way?.id===1347296156))addGuanriMedianOpening(parent,geo,material);
  if(records.some(r=>r.way?.id===128826851 && r.way.neighborhood))addNeighborhoodStreetDetails(parent,geo,material);
  const frontage=records.find(r=>r.way?.id===406439850)?.way;
  if(frontage)addFanghuFrontageMarkings(parent,geo,material,frontage);
  return vegetation.blocks;
}

export function addStreets(...args) {
  const batches = buildStreetBatches(...args);
  let result = batches.next();
  while (!result.done) result = batches.next();
  return result.value;
}

export async function addStreetsInBatches(...args) {
  // Let the loading UI paint after the preceding landmark work.
  const nextTask = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
  await nextTask();
  const batches = buildStreetBatches(...args);
  let sliceStart = performance.now();
  for (;;) {
    const result = batches.next();
    if (result.done) return result.value;
    if (performance.now() - sliceStart >= 20) {
      await nextTask();
      sliceStart = performance.now();
    }
  }
}

export function registerStreetSurface(geo,mesh){
  mesh.userData.drivable="street";
  const {attributes,index}=mesh.geometry;
  registerPavement(geo,attributes.position.array,index.array,i=>{
    const style=attributes.surfaceData.getX(i);
    return style===litSurface.avenue || style===litSurface.lianqianLED || style===litSurface.streetAsphalt ||
      (style===0 && attributes.surfaceData.getY(i)===serviceRoadSeed);
  });
}
