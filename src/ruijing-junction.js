import site from './ruijing-survey.json' with { type: 'json' };
import { ellipse, localFrame, paveFootprint, rect } from './landmark-forms.js';
import { litSurface, prism, supportsHipRoof } from './scenery-mesh.js';

const frontAngle = .238;
const street = localFrame([3047,153],.25);

function slab(batch,index,ring,base,top,wall,roof,material) {
  prism(batch,ring,base,top,wall,roof,material,.39,0,22);
  index.add(ring,top);
}

function californiaRoof(batch,index,roof) {
  // Seven facets meet a short, off-centre ridge above the main sales floor.
  const outline=[[2861,6],[2869,-14],[2894,-29],[2916,-20],[2910,1],[2898,12],[2876,22]];
  const peak=[2888,roof+6,0];
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length];
    batch.top([[a[0],roof+.2,a[1]],[b[0],roof+.2,b[1]],peak],i%2?'#efe7d3':'#d9dacb',litSurface.railRoof);
  }
  index.add(outline,roof+6);
  const cap=localFrame([2925,-27],frontAngle);
  slab(batch,index,rect(cap,0,0,18,10),roof,roof+1.2,'#abada4','#6f7e7d',litSurface.crownMetal);
}

function ruijingRoof(batch,index,top) {
  for(const [x,z,width] of [[2936,211,106],[3113,254,120]]) {
    const xy=localFrame([x,z],frontAngle);
    slab(batch,index,rect(xy,0,0,width,12),top,top+1.5,'#c1beb1','#ded8c8',litSurface.crownMetal);
    for(const side of [-1,1]){
      slab(batch,index,rect(xy,side*width*.23,0,width*.43,7.5),top+1.5,top+1.82,'#849195','#7d9298',litSurface.railGlass);
    }
  }
  for (const [x,z] of [[2881,189],[3172,256]]) {
    const frame=localFrame([x,z],frontAngle);
    slab(batch,index,ellipse(frame,0,0,6.3,6.5,18),top,top+1.9,'#b8b4a5','#cecaba',litSurface.crownMetal);
  }
}

function retailFront(batch,a,b,bottom,top,color,style) {
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  batch.face([[a[0],bottom,a[1]],[a[0],top,a[1]],[b[0],top,b[1]],[b[0],bottom,b[1]]],
    color,style,.34,[[0,0],[0,top-bottom],[length,top-bottom],[length,0]]);
}

function californiaEntry(batch,index,floor,top) {
  const xy=localFrame([2874,72.4],.251);
  retailFront(batch,xy(-46,.15),xy(46,.15),floor+4.2,floor+8.1,'#819494',litSurface.shopfront);
  for(const u of [-29,-13,17,33]){
    retailFront(batch,xy(u-3.3,.19),xy(u+3.3,.19),floor+8.3,top-1.2,'#93594d',litSurface.graniteFacing);
  }
  slab(batch,index,rect(xy,-7,2.1,34,3.7),floor+4.1,floor+4.55,'#8a8172','#bbad99',litSurface.crownMetal);
}

function ruijingFronts(batch,index,floor) {
  // Both long shopfronts address the BRT. The glass lobby is recessed between them.
  for (const [x,z,span] of [[2937,193.1,110],[3116,235.1,124]]) {
    const xy=localFrame([x,z],frontAngle);
    retailFront(batch,xy(-span/2,-.18),xy(span/2,-.18),floor+5.1,floor+11,'#859695',litSurface.office);
    for(let u=-span/2+4;u<span/2;u+=12) {
      retailFront(batch,xy(u,-.24),xy(u+1.6,-.24),floor+4.2,floor+12.1,'#d0c4a7',litSurface.graniteFacing);
    }
    slab(batch,index,rect(xy,0,-.85,span,1.45),floor+4.2,floor+4.66,'#a49c88','#cbbfa8',litSurface.crownMetal);
  }
}

function rearPlant(batch,index,roof) {
  const xy=localFrame([3003,294],frontAngle);
  slab(batch,index,rect(xy,-31,2,16,58),roof,roof+1.2,'#879292','#788887',litSurface.crownMetal);
  for(let v=-22;v<29;v+=6){
    slab(batch,index,rect(xy,-31,v,15,.55),roof+1.2,roof+1.36,'#bac0b4','#b8b8ae',0);
  }
  for(let u=0;u<27;u+=8){
    slab(batch,index,rect(xy,u,-13,5.5,12),roof,roof+1.65,'#9d9b8c','#c4c1aa',litSurface.crownMetal);
  }
}

const finishes = {
  california:['#ab6251','#b7afa1',litSurface.graniteMall],
  ruijing:['#c4ad92','#c4bbad',litSurface.graniteMall],
  annex:['#bcae99','#b4ab95',litSurface.graniteFacing],
  glass:['#819ba0','#9aa8a4',litSurface.railGlass],
  corner:['#d0c9b6','#bcbbaa',litSurface.office],
  formerHotel:['#b9b6a2','#93998e',litSurface.office],
  street:['#b1aa9a','#aca997',litSurface.hallWindow],
  home:['#c1af99','#a0755e',1],
  neighbour:['#b9af9d','#9c9488',1],
};

function placeBuilding(batch,geo,index,signs,building) {
  const [ring,...holes]=building.rings;
  const h=ring.map(p=>geo.heightAt(...p)).sort((a,b)=>a-b);
  const floor=h[h.length>>1],top=floor+building.height;
  const [wall,roof,style]=finishes[building.kind];
  const retail=['california','ruijing','annex','glass','street'].includes(building.kind);
  const sill=retail?floor+4.2:h[0]-.35;
  if(retail)prism(batch,ring,h[0]-.4,sill,'#829899',null,litSurface.shopfront,.44,0,0,holes);
  const hip=building.kind==='home' && !holes.length && supportsHipRoof(ring)?1.5:0;
  prism(batch,ring,sill,top,wall,roof,style,.57,hip,hip?litSurface.pantile:22,holes);
  index.add(ring,top+hip,holes);
  if(building.kind==='california'){
    californiaRoof(batch,index,top);
    californiaEntry(batch,index,floor,top);
    signs.push({label:'加州商业广场',a:[2864,69.2],b:[2894,77.0],y:top-2.8,height:2.3,ink:'#f2dfc4'});
  }
  if(building.kind==='ruijing'){
    ruijingRoof(batch,index,top);
    ruijingFronts(batch,index,floor);
    signs.push({label:'瑞景商业广场',a:[2932,191.9],b:[2901,184.5],y:top-3.4,height:2.8,ink:'#86492e'});
  }
  if(building.kind==='annex')rearPlant(batch,index,top);
  if(building.kind==='glass'){
    const entry=localFrame([3025,199],frontAngle);
    slab(batch,index,rect(entry,0,0,38,3.85),floor+4.4,floor+4.8,'#6f8589','#aebbb7',litSurface.railGlass);
  }
}

function groundPatch(batch,geo,ring,color,lift,subdivisions=1) {
  paveFootprint(batch,ring,(x,z)=>geo.heightAt(x,z)+lift,color,subdivisions);
}

function crossing(batch,geo,index) {
  // Honglian ends on the north side. The mall forecourt south of the crossing stays pedestrian.
  groundPatch(batch,geo,rect(street,0,0,22,4.7),'#777b75',.54);
  for(const [u,v] of [[-13,8.0],[22,-8.0]])groundPatch(batch,geo,rect(street,u,v,.38,10.6),'#dcdbce',.67,0);
  const southEnd=street(16,17.8),northEnd=street(16,-17.8);
  for(let v=-15;v<=15;v+=1.5)groundPatch(batch,geo,rect(street,16,v,4.5,.62),'#dedbd0',.67,0);
  for(let u=-3.1;u<4;u+=1.37)groundPatch(batch,geo,rect(street,u,-20,.57,3.6),'#dedbd0',.67,0);
  for (const [point,heading,sideLength] of [[northEnd,.25+Math.PI,11.5],[southEnd,.25,11.5],[street(-10,-20),.25+Math.PI/2,4.8]]) {
    const [x,z]=point,frame=localFrame(point,heading),base=geo.heightAt(x,z);
    slab(batch,index,rect(frame,0,0,.26,.26),base,base+6.2,'#838b86','#9b9f96',0);
    slab(batch,index,rect(frame,0,-sideLength/2,.17,sideLength),base+5.8,base+5.96,'#889290','#aab0a5',0);
    for(const offset of [-sideLength,-sideLength*.46]) {
      const head=localFrame(frame(0,offset),heading);
      slab(batch,index,rect(head,0,0,.39,.53),base+5.24,base+6.36,'#3d4846','#4d5651',0);
      for(const [i,color] of ['#974f48','#927d52','#65906c'].entries()){
        const [ax,az]=head(-.22,-.13),[bx,bz]=head(-.22,.13),y=base+6.03-i*.32;
        batch.face([[ax,y,az],[ax,y+.19,az],[bx,y+.19,bz],[bx,y,bz]],color);
      }
    }
  }
  // Two low planted strips stop either side of the turn and pedestrian opening.
  for(const [lo,hi] of [[-57,-13],[21,54]]) {
    groundPatch(batch,geo,rect(street,(lo+hi)/2,0,hi-lo,1.6),'#a8a79a',.47,2);
    groundPatch(batch,geo,rect(street,(lo+hi)/2,0,hi-lo-.8,1.10),'#737f62',.55,2);
  }
  const leftTurn=[[-23,4.0],[-22.5,4.0],[-22.5,6.3],[-28,6.3],[-28,6.9],[-22,6.9],[-22,4.0],[-21.4,4.0],[-22.2,2.7]];
  groundPatch(batch,geo,leftTurn.map(([u,v])=>street(u,v)),'#dedbd0',.67,0);
  for(const [lo,hi,v] of [[-104,-10,-18.6],[11,73,-18.6],[-85,90,18.6]]){
    groundPatch(batch,geo,rect(street,(lo+hi)/2,v,hi-lo,2.4),'#b7b1a3',.33,3);
  }
  // Taper the plaza paving towards the glass entrance; station stairs remain independently selectable.
  groundPatch(batch,geo,[[3008,176],[3059,188],[3054,201],[3003,189]],'#c2b9a7',.31,2);
}

export function buildRuijingJunction(batch,geo,index,signs) {
  for (const b of site.buildings)placeBuilding(batch,geo,index,signs,b);
  crossing(batch,geo,index);
}
