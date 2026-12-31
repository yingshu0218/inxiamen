import { ShapeUtils, Vector2 } from 'three';
import { curvedResidence, galleryWing } from './minzu-facades.js';
import { drawCoastalTower } from './coastal-towers.js';
import { drawPorch } from './haicang-avenue/porch.js';
import { drawIslandHighrise } from './island-highrises.js';
import { drawSiliHome } from './sili-community.js';
import { box, litSurface, prism, signedArea, inRing, ringRect, supportsHipRoof } from './scenery-mesh.js';
import { inIslandBounds } from './gulangyu-layout.js';
import { drawDistantNeicuoHome, islandHouse, tiledRoof } from './gulangyu-neighborhoods.js';
import { drawCourtyardVolume, residentialWindowStyle } from './residential-courts.js';
import { ordinaryResidentialStyle, residentialWallUvHeight } from './residential-facades.js';

const plaster = ['#bcafa0','#b7aca0','#c0bcb0','#b8aa97','#afb3a7','#c6b79e','#a8afaf','#beb6a8'];
const homes = ['#c1b4a4','#c4b69e','#c1af96','#bfb6ab','#b3ac9a','#aeb6ad','#c4bbaf'];
const glass = ['#92a7ac','#a1b0b0','#90a3aa','#a4b3b2','#97a8a9'];
const greyRoofs = ['#97968e','#a7a599','#9d9991','#929b98','#aaa697','#9c9c94'];
const redTiles = ['#a36851','#ad7559','#a56450','#9e6050','#ae6e54','#ae7a60'];
const steel = ['#8f9fa3','#788e99','#98a3a1','#8299a1'];
const villaWalls = ['#b99677','#d1bfa1','#bf9a80','#c89f7e','#cfbba3','#ac7c66','#cab198'];
const islandTiles = ['#a15e46','#b47151','#a9654c','#925b4c','#b06648','#b98262','#a36854','#897266'];

export function appearanceSeed(x,z){
  let v=Math.imul(Math.round(x*2),0x45d9f3b)^Math.imul(Math.round(z*2),0x119de1f3);
  v=Math.imul(v^(v>>>16),0x45d9f3b);
  return ((v^(v>>>16))>>>0)/4294967296;
}
const pick=(palette,value)=>palette[Math.min(palette.length-1,Math.floor(value*palette.length))];

const surveyedWallStyles = { masonry: litSurface.mediaStone, ribbon: litSurface.studioRibbon };

function surveyedWallStyle(facade) {
  const style = surveyedWallStyles[facade.kind];
  if (facade.axisDeg == null) return style;
  const angle = facade.axisDeg * Math.PI / 180;
  const dx = Math.cos(angle), dz = Math.sin(angle);
  // Select by wall axis so simplified mid-tier rings keep the same frontages.
  return (a, b, length) => length >= 4 &&
    Math.abs((b[0] - a[0]) * dx + (b[1] - a[1]) * dz) >= .9 * length ? style : 0;
}

// A stair head or a plant room stays inside one continuous area of roof,
// including on narrow wings and buildings surrounding an open courtyard.
function roofRoom(b,area,seed,skylight) {
  if(!skylight && (b.height<18 || area<240 || (seed<.35 && !b.interpreted)))return;
  const ring=b.rings[0];
  let length=0, angle=0;
  for(let i=0;i<ring.length;i++){
    const a=ring[i],c=ring[(i+1)%ring.length];
    const dx=c[0]-a[0], dz=c[1]-a[1], size=dx*dx+dz*dz;
    if(size>length){length=size;angle=Math.atan2(dz,dx);}
  }
  const x=b.x*.81+ring[0][0]*.19, z=b.z*.81+ring[0][1]*.19;
  if(!inRing(x,z,ring) || b.rings.slice(1).some(hole=>inRing(x,z,hole)))return;
  let distanceSq=Infinity;
  for(const boundary of b.rings)for(let i=0;i<boundary.length;i++){
    const a=boundary[i],c=boundary[(i+1)%boundary.length];
    const dx=c[0]-a[0], dz=c[1]-a[1], len=dx*dx+dz*dz;
    const t=len?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/len)):0;
    distanceSq=Math.min(distanceSq,(x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2);
  }
  const width=Math.min(skylight?31:17,Math.sqrt(area)*.32,Math.sqrt(distanceSq)*1.42);
  if(width<4.8)return;
  return ringRect(x,z,width,width*(.48+.21*seed),angle);
}

// The four long roofs south of Xiamen Bridge have open sides. The first
// edge runs along the bays. Posts sit inside the eaves on both sides.
function openCanopy(batch, b, geo, level, bottom, top) {
  const [ring] = b.rings;
  const red = b.roofTone === 1;
  prism(batch, ring, bottom, top, red ? '#965843' : '#939da0', red ? '#b6684e' : '#deddd0');
  if (level === 'far') return;

  // prism only caps the upper face. Give the soffit a downward normal.
  const [a, end, , side] = ring;
  batch.face(ring.map(([x, z]) => [x, bottom, z]), '#888d88');
  const angle = Math.atan2(end[1] - a[1], end[0] - a[0]);
  const width = Math.hypot(side[0] - a[0], side[1] - a[1]);
  const count = b.roof.openBays;
  for (let i = 0; i <= count; i++) {
    const u = .02 + .96 * i / count;
    const x = a[0] + u * (end[0] - a[0]), z = a[1] + u * (end[1] - a[1]);
    const dx = side[0] - a[0], dz = side[1] - a[1];
    for (const v of [.095, .905]) {
      const px = x + dx * v, pz = z + dz * v;
      const y = geo.heightAt(px, pz);
      box(batch, px, pz, .42, .42, y - .42, bottom, '#9ca6a8', null, 0, 0, angle);
      if (level === 'near') {
        box(batch, px, pz, .68, .68, y - .32, y + .55, '#898677', '#b5af9e', 0, 0, angle);
      }
    }
    if (level === 'near') {
      box(batch, x + dx / 2, z + dz / 2, .34, width - .6, bottom - .38, bottom,
        '#768586', null, 0, 0, angle);
    }
  }
}

export function drawCityVolume(batch,b,geo,index,level='near') {
  const [ring,...holes]=b.rings, area=Math.abs(signedArea(ring)), h=b.height;
  const seed=appearanceSeed(b.x,b.z);
  let lowest=Infinity;
  const ground=level!=='near' && b.ground ? b.ground : ring.map(([x,z])=>{
    const y=geo.heightAt(x,z);
    lowest=Math.min(lowest,y);
    return y;
  }).sort((a,c)=>a-c);
  const base=b.datum??ground[ground.length>>1];
  const top=base+h, bottom=b.base>0?base+b.base:Math.min(lowest,ground[0])-.65;
  if(top<=bottom)return;
  if (b.roof?.passageWall) {
    // At distance the skyline packer needs both a wall and a cap.
    prism(batch,ring,bottom,top,'#978f82',level==='far'?'#928e83':null,
      level==='far'?0:litSurface.graniteFacing,seed,0,0,holes);
    index.add(ring,top,holes);
    return;
  }
  if (b.roof?.soffit && level!=='far') {
    // Extruding only side walls leaves the inside of a passage open to
    // the sky. Earcut's positive X/Z winding gives the underside a -Y normal.
    const vectors = points => points.map(([x,z]) => new Vector2(x,z));
    const triangles = ShapeUtils.triangulateShape(vectors(ring), holes.map(vectors));
    const lower = b.rings.flat().map(([x,z]) => [x,bottom,z]);
    for (const tri of triangles) batch.face(tri.map(i => lower[i]), '#8b877f');
  }
  if (b.roof?.crown) {
    const curved = b.roof.crown === 'balcony' || b.roof.crown === 'fan';
    const draw = curved ? curvedResidence : drawCoastalTower;
    draw(batch, b, bottom, base, top, level, seed);
    index.add(ring, top);
    return;
  }
  if (b.roof?.openBays) {
    openCanopy(batch, b, geo, level, bottom, top);
    index.add(ring, top);
    return;
  }
  if(level==='near' && b.lot) {
    drawSiliHome(batch,b,bottom,base,index);
    return;
  }
  const island=inIslandBounds(b.x,b.z)&&inRing(b.x,b.z,geo.islands.gulangyu);
  const tile=appearanceSeed(b.x+5.25,b.z-20);
  if(level==='near' && island && !b.base && !b.roof) {
    const roof=pick(!holes.length && h<28 && area<1300?islandTiles:greyRoofs,tile);
    islandHouse(batch,ring,b.x,b.z,bottom,top,base,h,area,pick(villaWalls,seed),roof,seed,index,holes,b.neicuoaoRoof,geo.heightAt);
    return;
  }
  const industrial=b.use===4 || (!b.use && area>2600 && h<17);
  const retail=b.use===2 && area>525 && h<49;
  const residential=b.use===1 || (!b.use && h<72 && area<1100);
  const office=b.use===5 || (!industrial && !residential && !retail && h>=64);
  const wallPalette=office?glass:residential?(b.residentialFinish?.walls??homes):plaster;
  const roofPalette=b.roofTone===1?redTiles:b.roofTone===2?steel:b.residentialFinish?.roofs??greyRoofs;
  const wall=b.interpreted && residential && h>80 ? pick(['#a7afb0','#aeb5b5'],seed) : pick(wallPalette,seed);
  const roof=pick(roofPalette,tile);
  if (b.roof) {
    const {kind,axisDeg,rise:roofRise}=b.roof;
    const rise=level==='far' || kind==='flat' ? 0 : roofRise;
    const eaves=top-rise;
    let style=residential ? (island?litSurface.islandHouse:residentialWindowStyle) : industrial?3:0;
    let wallUvHeight;
    if (level !== 'far' && b.facade) {
      if (b.facade.kind === 'residential') {
        const profile = b.facade.profile;
        style = ordinaryResidentialStyle(b, area, profile) ?? style;
        wallUvHeight = residentialWallUvHeight(style, profile);
      } else {
        style = surveyedWallStyle(b.facade);
      }
    }
    // Keep the measured silhouette across levels, with the lift overrun
    // inside the surveyed roof instead of an extra storey above it.
    if(level!=='far' && !rise && b.terrace && b.roofCore && h>=50 && !holes.length) {
      drawIslandHighrise(batch,b,bottom,base,top,level,seed);
      if(level==='near') {
        index.add(b.roofCore,top);
        index.add(ring,top-2.85+.48,[b.terrace]);
        index.add(ring,top-2.85,holes);
      }
      return;
    }
    if(level==='near' && !rise && b.terrace && b.roofCore) {
      const deck=top-2.85;
      prism(batch,ring,bottom,base+3.35,'#9b9487',null,litSurface.graniteFacing);
      prism(batch,ring,base+3.35,deck,wall,roof,style,seed,0,22,holes,0,wallUvHeight);
      prism(batch,ring,deck,deck+.48,wall,'#d7d4ca',0,0,0,22,[b.terrace]);
      prism(batch,b.roofCore,deck,top,'#b4b1a7','#cecac0',0,0,0,22);
      index.add(b.roofCore,top);
      index.add(ring,deck+.48,[b.terrace]);
      index.add(ring,deck,holes);
      return;
    }
    if (rise && b.roof.gallery) {
      galleryWing(batch,b,bottom,base,eaves,level,seed);
    } else if (level==='near' && rise && b.facade?.porch) {
      drawPorch(batch,b,bottom,base,eaves,roof,seed,style,wallUvHeight);
    } else {
      prism(batch,ring,bottom,eaves,wall,rise?null:roof,style,seed,0,22,holes,0,wallUvHeight);
    }
    if (rise) {
      const polygon=signedArea(ring)<0?ring.toReversed():ring;
      const angle=axisDeg*Math.PI/180;
      tiledRoof(batch,polygon,b.x,b.z,Math.cos(angle),Math.sin(angle),eaves,rise,
        roof,seed,kind==='hip',false,false);
    }
    index.add(ring,top,holes);
    return;
  }
  if (level!=='near') {
    if(island && drawDistantNeicuoHome(batch,b,geo,seed))return;
    const ridge = level==='mid' && !b.base && !holes.length &&
      (b.roofTone===1 || island || b.lot) && h<25 && supportsHipRoof(ring)
      ? Math.min(h*.20,Math.sqrt(area)*.13,4) : 0;
    const islandRoof = island && h<28 ? pick(islandTiles,tile) : roof;
    const simpleStyle = level==='mid' ? (residential ? residentialWindowStyle : office ? litSurface.office : 0) : 0;
    prism(batch,ring,bottom,top-ridge,wall,islandRoof,simpleStyle,seed,ridge,0,holes,0);
    return;
  }
  if (b.surveyedVolume) {
    drawCourtyardVolume(batch,b,bottom,top,wall,roof,seed,index);
    return;
  }
  const pitched=!holes.length && !b.base && !industrial && !retail && !office && h<21 && area<850 && b.roofTone===1 && supportsHipRoof(ring);
  const rise=pitched?Math.min(h*.20,Math.sqrt(area)*.13,4):0;
  const facadeProfile = b.residentialProfile;
  const facade = residential && !industrial && !retail && !office && geo.islands.xiamen &&
    inRing(b.x,b.z,geo.islands.xiamen) ? ordinaryResidentialStyle(b,area,facadeProfile) : null;
  const style=facade ?? (industrial?3:office?litSurface.office:retail?litSurface.shopfront:residential&&h>=17?residentialWindowStyle:1);
  // These footprints describe a roof envelope; they do not locate a core.
  // A separate estimated stair head on each image fragment duplicates cores.
  const plainHome = b.residentialFinish && !b.interpreted && residential && !industrial && !retail && !office;
  const room=pitched || b.base || plainHome || b.correctedResidentialFootprint ? undefined : roofRoom(b,area,seed,retail);
  const slab=room?top-Math.min(3.5,h*(retail?.12:.07)):top;
  // On a slope the stepped masonry foundation meets the ground before the
  // first row of facade windows. Detached elevated building parts retain their base.
  const sill=!b.base && base-lowest>1.2 ? Math.min(base+0.49,slab-rise-.32) : bottom;
  if(sill>bottom)prism(batch,ring,bottom,sill,'#a79e91',null,0,seed,0,0,holes);
  const wallUvHeight = residentialWallUvHeight(style,facadeProfile);
  prism(batch,ring,sill,slab-rise,wall,roof,style,seed,rise,industrial?21:22,holes,
    b.correctedResidentialFootprint ? 0 : undefined,wallUvHeight);
  index.add(ring,slab,holes);
  if(room){
    if(retail){
      prism(batch,room,slab,slab+.38,'#ada99e','#b1ad9f');
      prism(batch,room,slab+.38,top-.55,'#84969b','#8da4a5',0,seed,.55,22);
    }else{
      prism(batch,room,slab,top,wall,pick(greyRoofs,seed),0,seed,0,22);
    }
    index.add(room,top);
  }
}

