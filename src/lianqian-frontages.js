import { buildRuijingJunction } from './ruijing-junction.js';
import { buildMingfaRoofAndEntry } from './landmark-mingfa.js';
import ruijing from './ruijing-survey.json' with { type:'json' };
import survey from './lianqian-survey.json' with { type: 'json' };
import { ellipse, localFrame, paveFootprint } from './landmark-forms.js';
import { litSurface, prism, signedArea } from './scenery-mesh.js';

// Preserve unaffected wings when a native footprint straddles a surveyed building.
const footprintKey = rings => rings.map(ring => ring.join(';')).join('|');
const replacements = [...Object.values(survey),ruijing].map(({ bounds, retire }) => ({
  bounds, byFootprint: new Map(retire.map(r => [footprintKey(r.rings), r.keep ?? []])),
}));
export function lianqianFootprintPieces({ rings }) {
  const [x,z] = rings[0][0];
  for (const { bounds:[west,north,east,south], byFootprint } of replacements) {
    if (x >= west && x <= east && z >= north && z <= south) return byFootprint.get(footprintKey(rings));
  }
}

const finishes = {
  mall: ['#bdab90','#b6ab97',litSurface.shopfront],
  terracotta: ['#c0aba0','#a66e56',litSurface.hallWindow],
  campus: ['#d5c7b7','#c1b2a4',litSurface.hallWindow],
  market: ['#b09e83','#abaa9e',litSurface.shopfront],
  hall: ['#baafa1','#bab6a9',litSurface.hallWindow],
  pavilion: ['#bcaa90','#b9a08a',0],
  civic: ['#bbb8ab','#848983',litSurface.hallWindow],
  water: ['#82949b','#cad2d0',litSurface.office],
  stone: ['#aba697','#bdb7a9',litSurface.graniteFacing],
  arc: ['#9aa7a6','#b6bbb7',litSurface.office],
  court: ['#a49c91','#a09587',0],
};

function terrain(geo, ring) {
  const y = ring.map(p => geo.heightAt(...p)).sort((a,b) => a-b);
  return { ground:y[0]-.4, floor:y[y.length >> 1] };
}

function slab(batch, index, rings, bottom, top, wall, roof, style) {
  const [ring,...holes] = rings;
  prism(batch,ring,bottom,top,wall,roof,style,.43,0,22,holes);
  index.add(ring,top,holes);
}

// A narrow upstand or glazing bar on a horizontal plane.
function strip(batch, a, b, y, width, color) {
  const dx = b[0]-a[0], dz = b[1]-a[1], length = Math.hypot(dx,dz);
  if (length < .1) return;
  const u = -dz*width/(2*length), v = dx*width/(2*length);
  batch.top([[a[0]+u,y,a[1]+v],[b[0]+u,y,b[1]+v],
    [b[0]-u,y,b[1]-v],[a[0]-u,y,a[1]-v]],color);
}

function drawFront(batch, geo, index, { rings, height, finish, roofDrums }) {
  const [ring,...holes] = rings, { ground,floor } = terrain(geo,ring);
  const top = floor+height;
  const [wall,roof,style] = finishes[finish];
  slab(batch,index,rings,ground,top,wall,roof,style);
  if (finish==='mall' || finish==='campus' || finish==='arc' || finish==='civic' || finish==='water') {
    // Draw bands on the actual walls, including the concave faces of the arcades.
    const spacing = finish==='mall' ? 4.5 : finish==='campus' ? 4 : 3.6;
    for (const [i,boundary] of [ring,...holes].entries()) {
      const side=Math.sign(signedArea(boundary))*(i===0?1:-1);
      for (let i=0;i<boundary.length;i++) {
        const a=boundary[i], b=boundary[(i+1)%boundary.length];
        const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
        if (length<.2) continue;
        const nx=dz/length*.09, nz=-dx/length*.09;
        for (let y=floor+spacing; y<top-.45; y+=spacing) {
          const ax=a[0]+nx*side, az=a[1]+nz*side, bx=b[0]+nx*side, bz=b[1]+nz*side;
          batch.face([[ax,y,az],[ax,y+.29,az],[bx,y+.29,bz],[bx,y,bz]],'#c1beb2');
        }
      }
    }
  }
  for (const [x,z,r] of roofDrums ?? []) {
    const point=localFrame([x,z]);
    const drum=ellipse(point,0,0,r,r,20), cap=ellipse(point,0,0,r*.80,r*.80,20);
    slab(batch,index,[drum],top,top+3,'#8e9a99','#d4d0ba',litSurface.railGlass);
    slab(batch,index,[cap],top+3,top+3.5,'#c6c2b0','#a3adab',litSurface.crownMetal);
  }
  if (finish==='court') {
    // The circular space at Mingfa has stepped edges and an open centre.
    const xy=localFrame([-764,-65]), count=40;
    for (let i=0;i<count;i++) {
      const a=i*Math.PI*2/count,b=(i+1)*Math.PI*2/count;
      const pt=(r,t)=>xy(r*Math.cos(t),r*Math.sin(t));
      for (let j=0;j<3;j++) {
        const r=48+j*2.5, rim=[pt(r,a),pt(r,b),pt(r+2.5,b),pt(r+2.5,a)];
        slab(batch,index,[rim],top,top+.45*(j+1),'#a99d8e','#c1b5a3',0);
      }
    }
  }
}

function schoolField(batch, geo) {
  const xy=localFrame([425,38],-.035);
  const edge=(radius)=>{
    const points=[];
    for (const side of [-1,1]) for (let i=0;i<=20;i++) {
      const angle=(side<0?Math.PI:0)+i*Math.PI/20;
      points.push(xy(radius*Math.cos(angle),side*30+radius*Math.sin(angle)));
    }
    return points;
  };
  const level = (x,z)=>geo.heightAt(x,z)+.28;
  paveFootprint(batch,edge(19.8),level,'#789666',2);
  // Paint each lane as adjacent ribbons. Ground sampling is shared at every edge.
  const radii=[19.8,20.94,21.09,22.12,22.27,23.30,23.45,24.5];
  const rims=radii.map(r=>edge(r).map(([x,z])=>[x,level(x,z),z]));
  for (let lane=1;lane<rims.length;lane++) {
    const inner=rims[lane-1], outer=rims[lane];
    for(let i=0;i<inner.length;i++) {
      const j=(i+1)%inner.length;
      batch.top([inner[i],outer[i],outer[j],inner[j]],lane%2?'#ab6a56':'#dbbcaa');
    }
  }
}

export function buildLianqianFrontages(batch, geo, lamps, index, signs=[]) {
  buildRuijingJunction(batch,geo,index,signs);
  for (const building of survey.road.buildings) drawFront(batch,geo,index,building);
  const mingfa=survey.road.buildings[0];
  buildMingfaRoofAndEntry(batch,geo,index,signs,mingfa,terrain(geo,mingfa.rings[0]).floor+mingfa.height);
  schoolField(batch,geo);
  for (const court of survey.road.forecourts) {
    paveFootprint(batch,court.ring,(x,z)=>geo.heightAt(x,z)+.22,court.color,2);
  }
}

// Four sides of the completed towers face the same diagonal street grid.
// Interpolate their measured plan corners to place glazing fins and roof frames.
function towerFrame(ring) {
  return (u,v) => [0,1].map(k => ring[0][k]+(ring[1][k]-ring[0][k])*u+(ring[3][k]-ring[0][k])*v);
}

function frameRing(point,u0,v0,u1,v1) {
  return [point(u0,v0),point(u1,v0),point(u1,v1),point(u0,v1)];
}

function towerBay(batch, index, point, area, bottom, top, hotel) {
  const [u0,v0,u1,v1] = area, ring = frameRing(point,...area);
  slab(batch,index,[ring],bottom,top,hotel?'#78878d':'#597684','#9a9e9c',litSurface.office);
  // The hotel has rows of deep bay-window heads; the office has two darker refuge bands.
  const spacing=hotel ? 4.15 : 37;
  for (let y=bottom+spacing; y<top-.7; y+=spacing) {
    const reveal=frameRing(point,u0-.002,v0-.002,u1+.002,v1+.002);
    prism(batch,reveal,y,y+(hotel?.30:.95),hotel?'#9b8271':'#445760',null,litSurface.crownMetal);
  }
  const ribs=hotel?6:4;
  for (let k=0;k<=ribs;k++) {
    const u=u0+(u1-u0)*k/ribs;
    for (const v of [v0,v1]) {
      const band=frameRing(point,u-.009,v-.006,u+.009,v+.006);
      prism(batch,band,bottom,top,'#ac8666','#b5a793',litSurface.crownMetal);
    }
  }
  for (const u of [u0,u1]) for (let k=1;k<4;k++) {
    const v=v0+(v1-v0)*k/4;
    prism(batch,frameRing(point,u-.006,v-.01,u+.006,v+.01),bottom,top,'#a7866c','#b5a793',litSurface.crownMetal);
  }
  // The architect's completed roof has a screened plant deck and radial metalwork.
  const centre=point((u0+u1)/2,(v0+v1)/2);
  for (const p of [...ring,...ring.map((a,i)=>a.map((n,k)=>(n+ring[(i+1)%4][k])/2))]) {
    strip(batch,centre,p,top+.025,.68,'#7b7068');
  }
}

export function buildXiamenairHQ(batch, geo, lamps, index) {
  const [office,hotel,garden]=survey.hq.buildings;
  const samples=[...office.rings[0],...hotel.rings[0]];
  const { floor }=terrain(geo,samples);
  const bed = terrain(geo,garden.rings[0]);
  slab(batch,index,garden.rings,bed.ground,floor+garden.height,'#888e87','#99a192',litSurface.shopfront);
  const planting=[[5521,-3602],[5534,-3610],[5543,-3594],[5531,-3587]];
  prism(batch,planting,floor+24,floor+24.38,'#898d7f','#768965');
  for (const tower of [office,hotel]) {
    const ring=tower.rings[0], point=towerFrame(ring);
    const { ground }=terrain(geo,ring);
    const isHotel=tower===hotel;
    if (isHotel) {
      towerBay(batch,index,point,[0,0,1,1],ground,floor+tower.height,true);
    } else {
      towerBay(batch,index,point,[0,0,1,1],ground,floor+115,false);
      towerBay(batch,index,point,[0,0,1,.71],floor+115,floor+149,false);
      towerBay(batch,index,point,[0,0,1,.45],floor+149,floor+tower.height,false);
      // The glass observation lift projects from the north face of the shaft.
      slab(batch,index,[frameRing(point,.39,-.09,.61,0)],ground,floor+tower.height-1.2,
        '#3d6274','#afb6ac',litSurface.railGlass);
    }
  }
}
