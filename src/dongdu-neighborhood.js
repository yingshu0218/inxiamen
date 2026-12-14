import survey from './dongdu-neighborhood-survey.json' with {type:'json'};
import { surveyedFootprintFilter } from './survey-footprints.js';
import { inRing, litSurface, mix, prism, ringRect, signedArea } from './scenery-mesh.js';
import { residentialFacades } from './residential-facades.js';

const knownFootprints = surveyedFootprintFilter(survey);
const footprintKey = (rings) => rings.map(ring=>ring.join(';')).join('|');
const trims = new Map(survey.trim.map(({rings,keep})=>[footprintKey(rings),keep]));
export function dongduNeighborhoodFootprintPieces({rings}) {
  const [x,z]=rings[0][0];
  if (x>=-5420 && x<=-4830 && z>=-895 && z<=-655) return trims.get(footprintKey(rings));
}
const buildings = Object.values(survey.groups).flat();
const extents = buildings.map(({rings:[ring]}) => [ring,
  Math.min(...ring.map(p=>p[0])), Math.min(...ring.map(p=>p[1])),
  Math.max(...ring.map(p=>p[0])), Math.max(...ring.map(p=>p[1]))]);

export function dongduNeighborhoodReserved(x,z,ring) {
  if (!ring || x< -5560 || x> -4740 || z< -1080 || z> -445) return false;
  if (knownFootprints({rings:[ring]})) return true;
  // Additional footprints may arrive from the ordinary city supplements.
  // A centre alone is insufficient at shared walls between adjoining lots.
  return extents.some(([outer,x0,z0,x1,z1]) => x>=x0 && x<=x1 && z>=z0 && z<=z1 &&
    inRing(x,z,outer) && ring.filter(([px,pz])=>inRing(mix(px,x,.18),mix(pz,z,.18),outer)).length>ring.length*.58);
}

const finishes = {
  office: ['#63838b','#a7aba7',litSurface.office],
  retail: ['#b3aaa0','#b6b3a6',litSurface.shopfront],
  'base-office': ['#969c95','#aba99d',litSurface.office],
  highrise: ['#c3bbac','#b7b3a6',residentialFacades.tower],
  home: ['#b7afa2','#a7a69d',residentialFacades.walkup],
  annex: ['#b6aaa0','#b2aba0',litSurface.shopfront],
};
const average = (ring,k) => ring.reduce((sum,p)=>sum+p[k],0)/ring.length;
const scaled = (ring, centre, sx, sz, shift=0) => ring.map(([x,z])=>
  [centre[0]+(x-centre[0])*sx+shift,centre[1]+(z-centre[1])*sz]);

function portTower(batch, obstacles, ring, ground, low, height) {
  const centre=[average(ring,0),average(ring,1)];
  const level=(t) => scaled(ring,centre,1-.21*t*t,1-.33*t*t,3*t*t);
  const oriented=(r) => signedArea(r)<0?r.toReversed():r;
  prism(batch,ring,low,ground+3,'#677477',null);
  const upperFloors=32;
  for (let floor=0; floor<upperFloors; floor++) {
    const t=floor/upperFloors, next=(floor+1)/upperFloors;
    const a=oriented(level(t)), b=oriented(level(next));
    const bottom=ground+3+(height-3)*t, top=ground+3+(height-3)*next;
    const belt=floor===12 || floor===27 || floor===upperFloors-1;
    for (let j=0;j<a.length;j++) {
      const k=(j+1)%a.length, length=Math.hypot(a[k][0]-a[j][0],a[k][1]-a[j][1]);
      const lift=(p,y)=>[p[0],y,p[1]];
      const lip=(p,q)=>[mix(p[0],q[0],.89),mix(p[1],q[1],.89)];
      const h=top-bottom, glassTop=top-h*.11;
      batch.face([lift(a[j],bottom),lift(lip(a[j],b[j]),glassTop),
        lift(lip(a[k],b[k]),glassTop),lift(a[k],bottom)],
      belt?'#a0a9a6':'#64818c',litSurface.office,.61,[[0,0],[0,h],[length,h],[length,0]]);
      batch.face([lift(lip(a[j],b[j]),glassTop),lift(b[j],top),lift(b[k],top),
        lift(lip(a[k],b[k]),glassTop)],'#819da3');
    }
  }
  const cap=level(1);
  prism(batch,cap,ground+height-.04,ground+height+.32,'#a4b3b1','#b3bcb6',0);
  prism(batch,scaled(cap,centre,.48,.54),ground+height,ground+height+3.8,'#899c9f','#c0c4b9');
  obstacles.add(ring,ground+height+3.8);
}

function drawBlocks(batch, geo, obstacles) {
  for (const [i,{rings:[ring,...holes],kind,height,roof}] of buildings.entries()) {
    const ground=ring.map(([x,z])=>Math.max(.7,geo.heightAt(x,z))).sort((a,b)=>a-b);
    const base=ground[ground.length>>1], low=ground[0]-.55;
    if (kind==='port-office') {
      portTower(batch,obstacles,ring,base,low,height);
      continue;
    }
    const [wall,cap,style]=finishes[kind];
    const seed=(i*.61803398875)%1;
    const roofColor=roof==='red' ? (seed<.5?'#a77561':'#b1846d') : cap;
    prism(batch,ring,low,base+.95,'#a19b8b',null,0,seed,0,0,holes);
    if (kind==='highrise') {
      // Flat podium with repeated balcony-window bays in the two residential bodies.
      prism(batch,ring,base+.95,base+6.4,'#9c9d90',null,litSurface.shopfront);
    }
    const eave=base+height;
    prism(batch,ring,kind==='highrise'?base+6.4:base+.95,eave,wall,roofColor,style,seed,0,22,holes);
    obstacles.add(ring,eave,holes);
  }
}

function walk(batch,geo,points,width) {
  const ground=(x,z)=>Math.max(.75,geo.heightAt(x,z),geo.roadTerrainAt(x,z))+.17;
  for (let j=1;j<points.length;j++) {
    const a=points[j-1], b=points[j], dx=b[0]-a[0], dz=b[1]-a[1];
    const length=Math.hypot(dx,dz), count=Math.ceil(length/5.5);
    if (length<.15) continue;
    const point=(t, side)=>{
      const x=mix(a[0],b[0],t)-dz/length*side, z=mix(a[1],b[1],t)+dx/length*side;
      return [x,ground(x,z),z];
    };
    for (let i=0;i<count;i++) {
      const p=i/count, q=(i+1)/count, half=width/2;
      batch.top([point(p,-half),point(p,half),point(q,half),point(q,-half)],'#bdb6a6',litSurface.stone);
    }
  }
}

const bridgeEnds = [[-5138.7,-667.5],[-5106.3,-657.5]];
const steps = [
  [[-5134.5,-681.1],[-5143.8,-650.6]],
  [[-5102.4,-670.5],[-5110.9,-642.7]],
];

function eastRoadBridge(batch, geo) {
  const roadHeight = ([x,z])=>Math.max(geo.roadTerrainAt(x,z),geo.heightAt(x,z));
  const [a,b]=bridgeEnds;
  const mid=[mix(a[0],b[0],.5),mix(a[1],b[1],.5)];
  const deck=Math.max(...[a,mid,b].map(roadHeight))+6.5;
  const straight=(start,end,y0,y1,width,stair=false)=>{
    const dx=end[0]-start[0], dz=end[1]-start[1], length=Math.hypot(dx,dz);
    const count=stair?Math.ceil(Math.abs(y1-y0)/.16):1;
    const p=(t,side,y)=>[mix(start[0],end[0],t)-dz/length*side,y,mix(start[1],end[1],t)+dx/length*side];
    for (let i=0;i<count;i++) {
      const s=i/count,t=(i+1)/count, y=mix(y0,y1,t), before=mix(y0,y1,s);
      const u=p(s,-width/2,y), v=p(s,width/2,y), w=p(t,width/2,y), q=p(t,-width/2,y);
      batch.top([u,v,w,q],'#b2b6aa',litSurface.graniteFacing);
      batch.face([p(s,-width/2,before-(stair?0:.55)),u,v,p(s,width/2,before-(stair?0:.55))],'#969b93');
      for (const side of [-width/2,width/2]) {
        batch.face([p(s,side,before-.34),p(t,side,y-.34),p(t,side,y),p(s,side,y)],'#8c938c');
      }
    }
    for (const side of [-width/2,width/2]) {
      batch.face([p(0,side,y0+.84),p(1,side,y1+.84),p(1,side,y1+.95),p(0,side,y0+.95)],'#d2d4c9');
      const rails=Math.ceil(length/2.8);
      for (let j=0;j<=rails;j++) {
        const t=j/rails, h=mix(y0,y1,t), halfPost=.037/length;
        batch.face([p(t-halfPost,side,h),p(t+halfPost,side,h),p(t+halfPost,side,h+.95),p(t-halfPost,side,h+.95)],'#b5beb7');
      }
    }
  };
  straight(a,b,deck,deck,3.2);
  for (const [i,top] of bridgeEnds.entries()) {
    const [x,z]=top, y=roadHeight(top);
    prism(batch,ringRect(x,z,.72,1.1),y-.3,deck-.35,'#9a9d93',null);
    for (const bottom of steps[i]) straight(bottom,top,roadHeight(bottom)+.17,deck,2.4,true);
  }
}

export function buildDongduNeighborhood(batch,geo,lamps,obstacles,signs) {
  drawBlocks(batch,geo,obstacles);
  eastRoadBridge(batch,geo);
  for (const {points,width} of survey.paths) walk(batch,geo,points,width);
  const x=-5305.2, z=-802.5, y=Math.max(geo.heightAt(x,z),geo.roadTerrainAt(x,z));
  const shelter=ringRect(x,z,7.7,3.5,-.22);
  prism(batch,shelter,y-.25,y+2.9,'#809494',null,litSurface.railGlass);
  prism(batch,shelter,y+2.9,y+3.25,'#aeb6ad','#d4d5c8',litSurface.railEave);
  lamps.add(x,y+2.6,z,'#ffe3b5',.38);
  signs.push({label:'邮轮中心',a:[x-3.0,z+1.77],b:[x+2.9,z+.46],y:y+2.61,height:.44,ink:'#e9efdf'});
}
