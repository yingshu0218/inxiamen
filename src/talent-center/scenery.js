import { MathUtils } from 'three';
import { drawLandmarkPart, landmarkTier } from '../landmark-detail.js';
import { localFrame, paveFootprint, rect } from '../landmark-forms.js';
import { inRing, litSurface, prism, signedArea } from '../scenery-mesh.js';
import { windowMullions } from '../east-office-details.js';
import { residentialWindowStyle } from '../residential-courts.js';
import { talentCourtLinks } from './court-links.js';
import {
  talentBlocks, talentBridge, talentBus, talentForecourts, talentKiosk, talentPavementJoins,
  talentPortals, talentRect, talentTowers, talentWalks,
} from './layout.js';

const houseFinishes = [
  ['#baada0','#a4a098'], ['#c5b9a1','#b6a797'], ['#b2aba0','#928a80'],
  ['#c5ac95','#a18b80'], ['#bdbaa9','#a8a798'],
];
const ground = (geo,x,z) => Math.max(geo.heightAt(x,z),geo.roadTerrainAt(x,z));

function foundationY(geo,ring) {
  const values=ring.map(p=>ground(geo,...p)).sort((a,b)=>a-b);
  return [values[0]-.24,values[values.length>>1]];
}

function framedSegment(a,b) {
  const [dx,dz]=[b[0]-a[0],b[1]-a[1]];
  return { length:Math.hypot(dx,dz), frame:localFrame([(a[0]+b[0])/2,(a[1]+b[1])/2],Math.atan2(dz,dx)) };
}

function addSign(signs,label,frame,u,v,width,y,height,side = Math.sign(v)) {
  // Left to right as seen from outside the facade. Portal headers run across the stairs.
  width *= side;
  signs?.push({ label, a:frame(u-width/2,v), b:frame(u+width/2,v), y, height });
}

function panel(batch,a,b,y,h,color,style) {
  batch.face([[a[0],y,a[1]],[a[0],y+h,a[1]],[b[0],y+h,b[1]],[b[0],y,b[1]]],color,style);
}

function soffit(batch,ring,y,tint) {
  const bottom=signedArea(ring)>0 ? ring : ring.toReversed();
  batch.face(bottom.map(([x,z])=>[x,y,z]),tint);
}

function drawBlock(batch,geo,index,signs,block,styleIndex,firstBuild) {
  const {style,height}=block;
  const [outer,...holes]=block.rings, ring=signedArea(outer)>0 ? outer : outer.toReversed();
  const [sill,floor]=foundationY(geo,ring), top=floor+height, tier=landmarkTier(batch);
  const isService=style==='service', shop=style==='retail';
  const [wall,roof]=isService ? ['#b9b6aa','#8c8a83'] : houseFinishes[styleIndex%houseFinishes.length];
  const baseHeight=isService ? 3.8 : 3.1;
  prism(batch,ring,sill,floor+baseHeight,shop || isService ? '#84918b' : '#9a9689',
    null,shop || isService ? litSurface.shopfront : 0,.3,0,0,holes);
  prism(batch,ring,floor+baseHeight,top-.62,wall,null,isService ? litSurface.office : residentialWindowStyle,
    .4,0,0,holes);
  prism(batch,ring,top-.62,top,'#b3aea2',roof,0,.4,0,0,holes);
  if(firstBuild) index.add(ring,top,holes);

  if(isService) {
    // The two long inner facades look into the same open parking court.
    const north=block.id==='north-hall';
    const [a,b]=north ? [outer[0],outer[1]] : [outer[2],outer[3]];
    const {frame,length}=framedSegment(a,b);
    for(const offset of [-.38,-.16,.09,.34]){
      const equipment=rect(frame,length*offset,-7,9.5,4);
      prism(batch,equipment,top,top+1.15,'#878984','#adada0',litSurface.crownMetal);
      if(firstBuild)index.add(equipment,top+1.15);
    }
    const sign=north ? '厦门市人才服务中心' : '厦门人力资源市场';
    const entrySide=1;
    for(const offset of [-.29,.29]) {
      const porch=rect(frame,offset*length,entrySide*1.1,13,2.25);
      prism(batch,porch,floor+3.1,floor+3.62,'#9b9e96','#cdcabf',litSurface.railEave);
    }
    if(firstBuild) addSign(signs,sign,frame,-.29*length,entrySide*2.35,12.6,floor+3.68,1.08);
    if(tier===2) windowMullions(batch,ring,floor+4,top-.8,4.0,'#dbd6ca');
    return;
  }
  if(tier===0) return;

  // Separate balcony bands along the longest elevations preserve open court corners.
  const longest=Math.max(...ring.map((a,i)=>Math.hypot(a[0]-ring[(i+1)%ring.length][0],a[1]-ring[(i+1)%ring.length][1])));
  for(const [i,a] of ring.entries()) {
    const b=ring[(i+1)%ring.length], {frame,length}=framedSegment(a,b);
    if(length<longest*.69)continue;
    for(let y=floor+5.9;y<top-1.6;y+=3){
      const band=rect(frame,0,-.18,length*.81,.60);
      prism(batch,band,y,y+.14,'#b7b2a5','#c6bdb0');
    }
    if(shop && tier===2){
      for(const [j,color] of ['#927e61','#6e827e','#796f63'].entries())
        panel(batch,frame((j-1.4)*length*.22,-.37),frame((j-.46)*length*.22,-.37),floor+2.6,.57,color,litSurface.shopfront);
    }
  }
}

function drawTower(batch,geo,index,signs,tower,firstBuild) {
  const base=talentRect(tower,...tower.baseSize), wall=talentRect(tower,...tower.towerSize), crown=talentRect(tower,...tower.topSize);
  const [sill,floor]=foundationY(geo,base), [podium,body,top]=tower.heights.map(y=>floor+y);
  const frame=localFrame(tower.center,tower.angle);
  prism(batch,base,sill,floor+4.4,'#748b8d',null,litSurface.shopfront);
  prism(batch,base,floor+4.4,podium,tower.masonry,'#b8b8ae',litSurface.graniteMall);
  prism(batch,wall,podium,body-.75,tower.glass,null,litSurface.office);
  prism(batch,wall,body-.75,body,tower.masonry,tower.roof,litSurface.crownMetal);
  prism(batch,crown,body,top,'#a5afaa',tower.roof,litSurface.crownMetal);
  if(firstBuild){
    index.add(base,podium);
    index.add(wall,body);
    index.add(crown,top);
    addSign(signs,tower.id==='novotel'?'NOVOTEL':'岳鹭广场',frame,0,-tower.baseSize[1]/2-.1,14,floor+4.7,1.35);
  }
  if(landmarkTier(batch)===2) windowMullions(batch,wall,podium,body-.75,tower.id==='novotel'?3.1:4.7,'#b1c2c3');
}

function drawCourtLink(batch,geo,index,link,firstBuild) {
  const {ring,center,clearance,depth}=link, tier=landmarkTier(batch);
  const underside=Math.max(...[...ring,center].map(p=>ground(geo,...p)))+clearance;
  const top=underside+depth;
  prism(batch,ring,underside,underside+.47,'#aea99c',null,litSurface.railEave);
  prism(batch,ring,underside+.47,top-.32,'#acb8b4',null,litSurface.studioRibbon);
  prism(batch,ring,top-.32,top,'#c7c7bb','#e0ded1',litSurface.railRoof);
  soffit(batch,ring,underside,'#9f9e94');
  if(firstBuild) index.add(ring,top);
  if(tier===2) windowMullions(batch,ring,underside+.62,top-.33,2.8,'#d7d4ca');
}

function drawPortal(batch,geo,index,signs,portal) {
  const {width,depth,rise}=portal, frame=localFrame(portal.center,portal.angle);
  const ring=talentRect(portal,width,depth), [sill,floor]=foundationY(geo,ring);
  const y=floor+.17, cap=y+rise;
  if(portal.lift) {
    prism(batch,ring,sill,cap-.27,'#aaa79f','#a59f92',litSurface.graniteMall);
    panel(batch,frame(-1.16,-depth/2-.022),frame(1.16,-depth/2-.022),y+.34,2.36,'#6f7776',litSurface.railGlass);
  } else if(portal.entranceEnd) {
    drawDatedStairPortal(batch,frame,portal,y,cap,signs);
  } else {
    // Keep an open end and show the visible descent below the canopy.
    prism(batch,ring,sill,y+.12,'#b0a99b','#bcb7aa',litSurface.railPlaza);
    for(const side of [-1,1]){
      const v=side*(depth/2-.19);
      prism(batch,rect(frame,0,v,width-.35,.34),y,y+.85,'#aca89e','#c5c2b9');
      prism(batch,rect(frame,0,v,width-.35,.24),y+.85,cap-.27,'#7c9496',null,litSurface.railGlass);
    }
    for(let i=0;i<8;i++){
      const u=-width/2+.24+i*.41;
      prism(batch,rect(frame,u,0,.41,depth-.76),y,y+.065*(i+1),'#aaa497','#c8c0ae');
    }
  }
  if(!portal.stoneAttic)
    prism(batch,talentRect(portal,width+.53,depth+.53),cap-.29,cap,'#a9604b','#ac604c',litSurface.railEave);
  index.add(ring,cap);
  if(!portal.entranceEnd)
    addSign(signs,`地铁 ${portal.id.at(-1)}号口`,frame,0,-depth/2-.3,Math.min(width-.25,5.25),cap-.53,.54);
}

function drawDatedStairPortal(batch,frame,{id,width,depth,entranceEnd,stoneAttic},y,cap,signs) {
  const fromMouth=(t,v)=>frame(entranceEnd*(width/2-t),v);
  const area=(t,v,w,d)=>rect(fromMouth,t,v,w,d);
  const eave=stoneAttic ? y+3.46 : cap-.24;
  const floor=y+.54, shaftTop=y+.07;
  const eyebrow=area(.28,0,1.15,depth+.56);
  prism(batch,eyebrow,eave-.15,eave,'#a35c49','#a65e4e',litSurface.railEave);
  soffit(batch,eyebrow,eave-.15,'#977c68');

  const backing=area(width-.35,0,.7,depth-.08);
  prism(batch,backing,shaftTop,eave,'#798280','#9ca19a',litSurface.railGlass);
  for(const side of [-1,1]) {
    const v=side*(depth/2-.18);
    prism(batch,area(width/2,v,width,.31),shaftTop,y+.78,'#ada79c','#bbb3a6');
    prism(batch,area(width/2,v,width,.26),y+.78,eave,stoneAttic?'#a7a297':'#798b8c',
      null,stoneAttic?litSurface.graniteMall:litSurface.railGlass);
    prism(batch,area(.34,v,.71,.34),shaftTop,eave,'#999992',null);
  }
  for(let i=0;i<3;i++)
    prism(batch,area(.28+i*.40,0,.40,depth-.28),y-.09,y+.18*(i+1),'#a5a598','#c5c2b7');
  prism(batch,area(2.07,0,1.82,depth-.68),y-.06,floor,'#a09f92','#bdb8ab',litSurface.railPlaza);
  for(let i=0;i<8;i++){
    const t=3.17+i*.43, edge=floor-(i+1)*.059;
    prism(batch,area(t,0,.43,depth-.78),shaftTop-.07,edge,'#8e928c','#a5aaa1');
  }
  for(const v of [-1.17,0,1.17]){
    prism(batch,area(4.5,v,3.8,.12),y+.73,y+.84,'#858983','#a0a49a');
  }
  const header=(v,t)=>fromMouth(t,v);
  addSign(signs,`地铁 ${id.at(-1)}号口`,header,0,-.045,depth-.4,eave-.63,.44,-entranceEnd);
  if(stoneAttic){
    const ring=area(width/2,0,width,depth);
    prism(batch,ring,eave,cap,'#a5a297','#b9b8ab',litSurface.graniteMall);
    soffit(batch,ring,eave,'#a19f96');
    panel(batch,fromMouth(-.024,-depth*.38),fromMouth(-.024,depth*.38),eave+.97,1.06,'#617476',litSurface.railGlass);
  } else soffit(batch,area(width/2,0,width,depth),cap-.29,'#9f8275');
}

function drawBus(batch,geo,index,signs,lamps) {
  const {width,depth}=talentBus,frame=localFrame(talentBus.center,talentBus.angle);
  const ring=talentRect(talentBus,width,depth), [,floor]=foundationY(geo,ring);
  for(const u of [-6.4,0,6.4]){
    prism(batch,rect(frame,u,.74,.15,.15),floor,floor+2.85,'#8d9085',null);
  }
  prism(batch,ring,floor+2.69,floor+2.91,'#566763','#7a8176',litSurface.railEave);
  panel(batch,frame(-6.3,.74),frame(6.3,.74),floor+.36,2.03,'#839c9d',litSurface.railGlass);
  index.add(ring,floor+2.91);
  addSign(signs,'人才中心',frame,0,-depth/2-.05,4.8,floor+2.51,.44);
  lamps.add(talentBus.center[0],floor+2.6,talentBus.center[1],'#ffe8b7',.36);
}

const pavementJoinRadius = 4;

function pavementGrade(geo,x,z,lift) {
  const y=ground(geo,x,z)+lift;
  const distance=Math.min(...talentPavementJoins.map(([a,b])=>Math.hypot(x-a,z-b)));
  if(distance>=pavementJoinRadius)return y;
  // The legacy, at-grade street ribbons use terrain height plus .39 m.
  // Leave a few millimetres below that surface where the two meshes meet.
  const existing=geo.heightAt(x,z)+.384;
  return MathUtils.lerp(y,existing,1-MathUtils.smoothstep(distance,.9,pavementJoinRadius));
}

function nearPavementJoin(a,b,width) {
  const dx=b[0]-a[0], dz=b[1]-a[1], lengthSquared=dx*dx+dz*dz;
  return talentPavementJoins.some(([x,z])=>{
    const t=MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/lengthSquared,0,1);
    return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<pavementJoinRadius+width/2;
  });
}

function walkRibbon(batch,geo,{path,width,tint}) {
  for(let i=1;i<path.length;i++){
    const [a,b]=[path[i-1],path[i]],{frame,length}=framedSegment(a,b);
    const join=nearPavementJoin(a,b,width);
    const cuts=join?Math.max(3,Math.ceil(Math.log2(length))):3;
    const height=join ? (x,z)=>pavementGrade(geo,x,z,.13) : (x,z)=>ground(geo,x,z)+.13;
    paveFootprint(batch,rect(frame,0,0,length+.26,width),height,tint,cuts,litSurface.railPlaza);
  }
}

function drawBridge(batch,geo,index) {
  const {axis,landings,width,clearHeight}=talentBridge;
  const {frame,length}=framedSegment(...axis);
  const ab=frame(0,0);
  const low=Math.max(...[...axis,ab].map(p=>ground(geo,...p)))+clearHeight;
  const deck=low+.54;
  const slab=rect(frame,0,0,length,width);
  prism(batch,slab,low,deck,'#607e89','#a3a39c',litSurface.railEave);
  soffit(batch,slab,low,'#7b8384');
  for(const side of [-1,1]) {
    const v=side*(width/2-.08);
    prism(batch,rect(frame,0,v,length,.12),deck+.96,deck+1.09,'#9ea6a2',null);
    for(let u=-length/2+.3;u<length/2;u+=1.55)
      prism(batch,rect(frame,u,v,.095,.095),deck,deck+1.01,'#9ea6a2',null);
  }
  index.add(slab,deck+1.09);
  for(const [n,[a,b]] of landings.entries()) {
    const {frame:stairs,length:span}=framedSegment(a,b);
    const foot=n===0?a:b;
    const floor=ground(geo,...foot)+.13, count=Math.ceil((deck-floor)/.23);
    for(let i=0;i<count;i++){
      const u=(n===0?1:-1)*(-span/2+span*(i+.5)/count);
      const rise=floor+(deck-floor)*(i+1)/count;
      prism(batch,rect(stairs,u,0,span/count+.025,width-.12),rise-.22,rise,'#7e827f','#aaa99f');
    }
    const support=rect(stairs,(n===0?1:-1)*(span/2-.85),0,1.15,.84);
    const [sill]=foundationY(geo,support);
    prism(batch,support,sill,deck,'#8c8b80',null);
    index.add(support,deck);
  }
}

export function buildTalentCenter(batch,geo,lamps,index,signs,plantings) {
  for(const [i,block] of talentBlocks.entries())
    drawLandmarkPart(batch,block.label,(part,first)=>drawBlock(part,geo,index,signs,block,i,first),4);
  for(const tower of talentTowers)
    drawLandmarkPart(batch,tower.label,(part,first)=>drawTower(part,geo,index,signs,tower,first),5);
  for(const link of talentCourtLinks)
    drawLandmarkPart(batch,link.label,(part,first)=>drawCourtLink(part,geo,index,link,first),3.7);
  for(const portal of talentPortals) drawPortal(batch,geo,index,signs,portal);
  const [sill,floor]=foundationY(geo,talentKiosk.ring);
  prism(batch,talentKiosk.ring,sill,floor+talentKiosk.height,'#abad9f','#969993',litSurface.railEave);
  index.add(talentKiosk.ring,floor+talentKiosk.height);
  drawBus(batch,geo,index,signs,lamps);
  drawBridge(batch,geo,index);
  for(const w of talentWalks)walkRibbon(batch,geo,w);
  for(const {id,ring,color} of talentForecourts){
    const join=id==='west-court-paved-approach';
    const height=join ? (x,z)=>pavementGrade(geo,x,z,.14) : (x,z)=>ground(geo,x,z)+.14;
    paveFootprint(batch,ring,height,color,join?4:2,litSurface.railPlaza);
  }
  for(const [x,z,h] of [[-2918,-1245,4.2],[-2895,-1252,4.6],[-2868,-1261,4.1],[-2748,-1380,4],[-2680,-1360,4.5],[-2992,-1291,4.8]])
    plantings?.push([x,ground(geo,x,z),z,h,5,.54]);
}
