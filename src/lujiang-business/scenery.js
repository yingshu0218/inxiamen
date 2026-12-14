import { cylinder, groundY, litSurface, prism, signedArea } from '../scenery-mesh.js';
import { localFrame, paveFootprint, rect, up } from '../landmark-forms.js';
import { drawLandmarkPart, landmarkTier } from '../landmark-detail.js';
import { constructionBank, fortune, haibin, internationalBank, lujiangBusinessPlants } from './layout.js';

const glass = '#6f929e';
const stone = '#b7ac98';
const cap = '#bcc3bd';
const scaleRing = (ring, [x,z], sx, sz = sx) => ring.map(([a,b]) => [x + (a-x)*sx, z + (b-z)*sz]);
const average = ring => ring.reduce(([x,z],[a,b]) => [x+a/ring.length,z+b/ring.length],[0,0]);

function shell(batch, lower, upper, low, high, color, style, tint) {
  const flipped = signedArea(lower) < 0;
  for (let i=0; i<lower.length; i++) {
    const j = (i+1)%lower.length;
    const face = [up(lower[i],low),up(upper[i],high),up(upper[j],high),up(lower[j],low)];
    batch.face(flipped ? face.reverse() : face, tint?.(i) ?? color, style);
  }
}

function horizontalTrim(batch, ringAt, base, lo, hi, floors, color) {
  if (!landmarkTier(batch)) return;
  for (let i=1; i<=floors; i++) {
    const y = lo + i*(hi-lo)/(floors+1);
    const ring = ringAt(y);
    prism(batch,scaleRing(ring,average(ring),1.013),base+y,base+y+.17,color,null);
  }
}

function roof(batch, ring, low, top, color = cap) {
  prism(batch,ring,low,top,color,color,litSurface.crownMetal,0,0,litSurface.railRoof);
}

function drawFortune(batch, site, base, index) {
  const {shaft,anchor,height} = site;
  const ringAt = y => scaleRing(shaft,anchor,1-.085*y/height,1-.06*y/height);
  const mid = ringAt(75), upper = ringAt(186.7);
  shell(batch,shaft,mid,base+8,base+75,'#879d9c',litSurface.office);
  shell(batch,mid,upper,base+75,base+186.7,'#879d9c',litSurface.office);
  horizontalTrim(batch,ringAt,base,8,186.7,42,'#b3b0a4');
  roof(batch,upper,base+186.7,base+189.8,'#777f7a');
  const helipad = average(upper);
  cylinder(batch,...helipad,base+189.8,base+192,12.2,12.2,'#b4bdb4',28,0,'#a8b2a1');
  const frame = localFrame(helipad,.02);
  for (const [u,v,w,d] of [[-1.6,0,.37,4.6],[1.6,0,.37,4.6],[0,0,3.2,.37]])
    prism(batch,rect(frame,u,v,w,d),base+192,base+192.02,'#dde3ca','#dde3ca');
  index?.add(shaft,base+186.7);
  index?.add(upper,base+height);
}

function drawConstructionBank(batch, site, base, index) {
  const {shaft,anchor,height} = site;
  const mainRoof = scaleRing(shaft,anchor,.95,.94);
  shell(batch,shaft,mainRoof,base+14.5,base+172.5,glass,litSurface.office,
    i => i<4 || i===10 ? '#a89f90' : null);
  horizontalTrim(batch,y => scaleRing(shaft,anchor,1-.05*y/173,1-.06*y/173),base,14.5,172.5,39,'#9babae');
  roof(batch,mainRoof,base+172.5,base+174.8,'#a3aca9');
  const penthouse = scaleRing(mainRoof,anchor,.68,.65);
  prism(batch,penthouse,base+174.8,base+184.8,'#818d8a','#abb3ae',litSurface.office);
  const p = [-5787.5,2208];
  cylinder(batch,...p,base+175.1,base+height,.47,.16,'#a7b2af',8);
  index?.add(shaft,base+174.8);
  index?.add(penthouse,base+184.8);
}

function drawHaibin(batch, site, base, index) {
  const {shaft,anchor,height} = site;
  prism(batch,shaft,base+13,base+82.5,'#c7bfaa',null,litSurface.hallWindow);
  if (landmarkTier(batch)) {
    const facade = signedArea(shaft)<0 ? shaft.toReversed() : shaft;
    for (let i=0; i<facade.length; i++) {
      const [x,z] = facade[i], [a,b] = facade[(i+1)%facade.length];
      const length = Math.hypot(a-x,b-z);
      if (length<6) continue;
      const n = Math.round(length/3.5);
      const frame = localFrame([x,z],Math.atan2(b-z,a-x));
      for (let j=0; j<n; j++) {
        const post = rect(frame,(j+.18)*length/n,-.09,.44,.28);
        prism(batch,post,base+13,base+82.5,'#dfd2b3',null,litSurface.paleStone);
      }
    }
  }
  const cornice = scaleRing(shaft,anchor,1.08);
  roof(batch,cornice,base+82.5,base+87.6,'#42312d');
  roof(batch,scaleRing(shaft,anchor,.62),base+87.6,base+height,'#575652');
  index?.add(cornice,base+87.6);
  index?.add(scaleRing(shaft,anchor,.62),base+height);
}

function drawInternationalBank(batch, site, base, index) {
  const {shaft,roundTower,serviceWing,height} = site;
  prism(batch,shaft,base+17.5,base+136.5,'#729cae',null,litSurface.office);
  prism(batch,roundTower,base+13.5,base+143.1,'#7899a6',null,litSurface.office);
  prism(batch,serviceWing,base+17.5,base+138.5,'#8e9ba3','#a7adb0',litSurface.hallWindow);
  horizontalTrim(batch,()=>shaft,base,17.5,136.5,30,'#9aafb4');
  horizontalTrim(batch,()=>roundTower,base,13.5,143.1,31,'#b1bdbb');
  roof(batch,scaleRing(shaft,average(shaft),1.045),base+136.5,base+138.4,'#62797f');
  roof(batch,scaleRing(roundTower,average(roundTower),1.11),base+143.1,base+height,'#70868a');
  index?.add(shaft,base+138.4);
  index?.add(serviceWing,base+138.5);
  index?.add(roundTower,base+height);
}

const buildings = [
  [fortune,drawFortune,8,'#788d8d'],
  [constructionBank,drawConstructionBank,14.5,'#96938b'],
  [haibin,drawHaibin,13,'#986f5c'],
  [internationalBank,drawInternationalBank,17.5,'#7c9097'],
];

function drawApproach(batch, geo, site, lamps) {
  const {approach, entrance} = site;
  const [startX,startZ] = approach[0];
  const width = site===internationalBank ? 2.4 : site===constructionBank || site===fortune ? 3 : 4.2;
  // Match the existing avenue curb at the sidewalk edge, then meet the forecourt.
  const height = (x,z) => groundY(geo,x,z)+.44+.38*Math.max(0,1-Math.hypot(x-startX,z-startZ)/5);
  if (site.sidewalkLink) {
    // The existing sidewalk mesh begins south of the forecourt entrance.
    // Join along its inland edge and keep the lightly overlapping mesh below it.
    const joinHeight = (x,z) => {
      const curbWeight = Math.max(0,Math.min(1,(z-2149.25)/1.6));
      const y = height(x,z) - .008;
      return y + (groundY(geo,x,z)+.819-y)*curbWeight;
    };
    paveFootprint(batch,site.sidewalkLink,joinHeight,'#b4ad9e',3,litSurface.railPlaza);
  }
  for (let n=1; n<approach.length; n++) {
    const [x,z] = approach[n-1], [a,b] = approach[n];
    const frame = localFrame([(x+a)/2,(z+b)/2],Math.atan2(b-z,a-x));
    paveFootprint(batch,rect(frame,0,0,Math.hypot(a-x,b-z)+.22,width),
      height,'#b4ad9e',2,litSurface.railPlaza);
  }
  const [a,b] = entrance;
  const p = [(a[0]+b[0])/2,(a[1]+b[1])/2];
  const frame = localFrame(p,Math.atan2(b[1]-a[1],b[0]-a[0]));
  const y = height(...p);
  const outward = site===internationalBank ? 1 : -1;
  prism(batch,rect(frame,0,.28*outward,5.6,.16),y,y+3.68,'#547176',null,litSurface.railGlass);
  prism(batch,rect(frame,0,1.05*outward,Math.min(11,Math.hypot(b[0]-a[0],b[1]-a[1])),2.5),y+3.75,y+4.2,
    '#a9aaa0','#b8c2bd',litSurface.portico);
  lamps?.add(p[0],y+3.7,p[1],'#ffe0b0',.7);
}

export function buildLujiangBusiness(batch,geo,lamps,obstacles,_signs,plantings) {
  for (const [site,draw,podiumHeight,podiumColor] of buildings) {
    drawLandmarkPart(batch,site.name,(part,first) => {
      const base = groundY(geo,...site.anchor);
      const sill = Math.min(...site.podium.map(p=>groundY(geo,...p))) - .35;
      prism(part,site.podium,sill,base+podiumHeight-.6,podiumColor,null,litSurface.shopfront);
      prism(part,site.podium,base+podiumHeight-.6,base+podiumHeight,stone,'#a9afaa',litSurface.paleStone);
      if (first) obstacles.add(site.podium,base+podiumHeight);
      draw(part,site,base,first ? obstacles : undefined);
      drawApproach(part,geo,site,first ? lamps : undefined);
    },5);
  }
  for (const [x,z,hedge,width,seed] of lujiangBusinessPlants) {
    plantings?.push([x,groundY(geo,x,z),z,hedge,width,seed]);
  }
}
