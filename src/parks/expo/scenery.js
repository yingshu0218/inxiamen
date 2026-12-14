import {drawCatalogForm} from './catalog-forms.js';
import { ShapeUtils, Vector2 } from 'three';
import { drawLandmarkPart, landmarkTier } from '../../landmark-detail.js';
import { localFrame, paveFootprint, rect, sweptRoof, up } from '../../landmark-forms.js';
import { pathTube } from '../../landmark-haicang.js';
import { measuredPath, ribbon } from '../../measured-path.js';
import { cylinder, litSurface, prism } from '../../scenery-mesh.js';
import { buildExpoArchitecture } from '../yuanbo-architecture/scenery.js';
import {expoFeatures as features,expoSites as sites} from './catalog.js';

const grade=(geo,x,z)=>Math.max(geo.heightAt(x,z),geo.roadTerrainAt(x,z));
const surface={
  plaza:['#bbb29e',.17],court:['#b8b0a1',.18],grove:['#627d49',.11],lawn:['#87a45d',.21],
  meadow:['#969d60',.16],garden:['#75945b',.15],parterre:['#8e9b60',.29],pond:['#517d74',.16],
  playsand:['#d4b28b',.19],playblue:['#78b6c1',.2],playred:['#c57868',.205],
};

function yard(batch,geo,feature) {
  const {type,points}=feature;
  const [color,lift]=surface[type];
  const extent=Math.max(...[0,1].map(axis=>Math.max(...points.map(p=>p[axis]))-Math.min(...points.map(p=>p[axis]))));
  const tier=landmarkTier(batch);
  const cell=type==='grove'?(tier===2?18:32):(tier===2?10:20);
  const depth=type==='pond'?0:Math.max(0,Math.min(tier===2?4:3,Math.ceil(Math.log2(extent/cell))));
  // The southeast lake belongs to the native bay water. A second flat cover would hide the shore.
  if(type==='pond' && feature.nativeWater)return;
  const level=type==='pond'?Math.max(...points.map(p=>grade(geo,...p)))+lift:null;
  const height=(x,z)=>level??grade(geo,x,z)+lift;
  paveFootprint(batch,points,height,color,depth,['court','plaza'].includes(type)?litSurface.stone:0);
  if(type==='pond'){
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      batch.face([up(a,grade(geo,...a)-.1),up(a,level),up(b,level),up(b,grade(geo,...b)-.1)],'#847f64');
    }
  }
}

function building(batch,geo,f,obstacles,register) {
  const [x,z]=f.points[0],[width,depth]=f.size;
  const xy=localFrame([x,z],f.angle*Math.PI/180);
  const water=f.style==='water-pavilion';
  const base=water?2.45:Math.max(...f.ring.map(p=>grade(geo,...p))),eave=base+f.height;
  const red=f.style==='red',arcade=f.style==='arcade';
  const open=water||f.style==='gallery'||f.style==='pavilion';
  const wall=red?'#aa705a':arcade?'#ccb69f':'#ddd8c9';
  const tile=f.tileColor??(red?'#ad664d':'#616766');
  const tier=landmarkTier(batch);
  const foot=rect(xy,0,0,width*.93,depth*.9);
  prism(batch,foot,base-(water?.32:.8),base+(water?0:.24),'#aaa392','#bbb5a2');
  if(f.style==='shore-room'||f.style==='putian-waterfront'){
    const terrace=f.style==='putian-waterfront';
    const wall=terrace?'#a97952':'#c6c5b6';
    prism(batch,rect(xy,0,-depth*.10,width*.94,depth*.66),base+.24,eave,wall,wall);
    if(tier===2){
      for(let u=-width*.44;u<=width*.45;u+=3.1){
        const support=xy(u,depth*.39);
        cylinder(batch,...support,base+.24,eave,.13,.13,terrace?'#6e5040':'#bdb9ac',6);
      }
    }
    if(terrace)sweptRoof(batch,xy,0,0,width,depth,eave,1.3,tile,'#aa8e73',.22);
    else {
      for(const side of [-1,1])batch.top([up(xy(-width/2,0),eave+.85),
        up(xy(width/2,0),eave+.85),up(xy(width/2,side*depth/2),eave),
        up(xy(-width/2,side*depth/2),eave)],tile);
    }
    if(register)obstacles.add(f.ring,eave+(terrace?1.3:.85));
    return;
  }
  if(!open){
    prism(batch,rect(xy,0,arcade?-.7:0,width*.94,Math.max(1,depth*.90-(arcade?1.5:0))),base+.24,eave,wall,wall,arcade?litSurface.qilou:litSurface.paleStone);
  }
  if(open||arcade){
    const pairs=Math.max(2,Math.round(width/(arcade?5:6)));
    for(let j=0;j<=pairs;j++){
      const u=(j/pairs-.5)*width*.9;
      for(const v of (arcade?[depth*.42]:[-depth*.39,depth*.39])){
        const p=xy(u,v);cylinder(batch,...p,base+.24,eave,.28,.25,f.woodColor??(arcade?'#cebca7':'#82574a'),tier===2?8:4);
      }
    }
  }
  if(f.style==='service'||arcade)prism(batch,f.ring,eave-.25,eave+.42,'#c6b8a4',arcade?'#99988d':'#bcb9ac');
  else if(tier===2)sweptRoof(batch,xy,0,0,width,depth,eave,Math.min(3.2,depth*.22),tile,red?'#d8a481':'#929490',open?.35:.18);
  else prism(batch,f.ring,eave-.21,eave,tile,tile,0,0,Math.min(3.2,depth*.22));
  if(f.crossRoof&&tier===2){
    const across=localFrame([x,z],f.angle*Math.PI/180+Math.PI/2);
    sweptRoof(batch,across,0,0,depth+1.6,width*.61,eave+.13,depth*.29,tile,'#ac6748',.22);
  }
  if(register&&!open)obstacles.add(f.ring,eave+(arcade?.42:Math.min(3.2,depth*.22)));
}

function waterwheel(batch,geo,f) {
  const xy=localFrame(f.points[0],f.angle*Math.PI/180),r=f.radius,base=grade(geo,...f.points[0]);
  const centre=base+r+.8,near=landmarkTier(batch)===2;
  for(const side of [-.85,.85]){
    const rims=[];
    for(let j=0;j<=32;j++){
      const a=j*Math.PI/16,p=up(xy(r*Math.cos(a),side),centre+r*Math.sin(a));
      rims.push(p);
      if(j<32&&j%(near?2:4)===0)pathTube(batch,[up(xy(0,side),centre),p],.13,'#987150',4);
      if(j<32&&j%2===0)pathTube(batch,[p,up(xy(r*Math.cos(a),-side),centre+r*Math.sin(a))],.25,'#9b7955',4);
    }
    pathTube(batch,rims,.22,'#74583f',5);
  }
  for(const v of [-1.6,1.6]){
    for(const u of [-2.7,2.7])pathTube(batch,[up(xy(u,v),base),up(xy(0,v),centre+.25)],.3,'#81664b',5);
  }
}

function flowerGate(batch,geo,f){
  const xy=localFrame(f.points[0],f.angle*Math.PI/180),y=grade(geo,...f.points[0]);
  const at=(u,depth)=>up(xy(u,depth),y+.3+17.6*(1-(u/32)**2));
  for(const depth of [-.9,.9])pathTube(batch,Array.from({length:41},(_,i)=>at(-32+64*i/40,depth)),.56,'#e5e3d5',7);
  const count=landmarkTier(batch)===2?28:15;
  for(const side of [-1,1])for(let i=0;i<count;i++){
    const t=i/(count-1),u=side*(8+23*t);
    const reach=2.2+6.6*Math.sin(Math.PI*t);
    const a=at(u,-.9),b=at(u,.9);
    a[1]+=(1-2*t)*2.1;b[1]-=(1-2*t)*2.1;
    const end=up(xy(u+side*2.7,reach),b[1]+1.8);
    pathTube(batch,[up(xy(u-side*2.7,-reach),a[1]-1.8),a,b,end],.18,'#d7d9d3',4);
  }
}

function playDeck(batch,geo,f) {
  const centre=f.points.reduce(([x,z],p)=>[x+p[0]/f.points.length,z+p[1]/f.points.length],[0,0]);
  const base=grade(geo,...centre),y=base+3.45;
  const rings=[f.points,...f.holes.map(([x,z,r])=>Array.from({length:28},(_,i)=>
    [x+r*Math.cos(i*Math.PI/14),z+r*Math.sin(i*Math.PI/14)]))];
  const vectors=rings.map(ring=>ring.map(([x,z])=>new Vector2(x,z)));
  const points=rings.flat();
  for(const tri of ShapeUtils.triangulateShape(vectors[0],vectors.slice(1))){
    batch.top(tri.map(i=>up(points[i],y)),'#95ad48');
  }
  for(const [j,ring] of rings.entries()){
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length];
      batch.face([up(a,y),up(b,y),up(b,y-.38),up(a,y-.38)],'#cfcdad');
      if(i%(j?7:4)===0)cylinder(batch,...a,grade(geo,...a),y-.32,.22,.22,'#b7b9ac',5);
    }
    pathTube(batch,[...ring,ring[0]].map(p=>up(p,y+.62)),.09,'#ddd7be',4);
  }
}

function playFeature(batch,geo,f){
  const [x,z]=f.points[0],base=grade(geo,x,z),tier=landmarkTier(batch);
  const frame=localFrame([x,z],(f.angle??0)*Math.PI/180);
  if(f.type==='canopy'){
    cylinder(batch,x,z,base,base+f.height,.18,.12,'#b9aa89',6);
    for(let j=0;j<3;j++){
      const a=j*2*Math.PI/3;
      const tip=up(frame(Math.cos(a)*2.65,Math.sin(a)*2.65),base+f.height+1.85);
      const side=s=>up(frame(Math.cos(a+s)*1.6,Math.sin(a+s)*1.6),base+f.height+.9);
      batch.top([up([x,z],base+f.height),side(-.58),tip,side(.58)],['#c76891','#cf79a2','#b75d86'][j]);
    }
  }else if(f.type==='booktower'){
    for(const u of [-1.12,1.12])for(const v of [-1,1]){
      const p=frame(u,v);cylinder(batch,...p,base,base+f.height,.12,.12,'#927058',4);
    }
    prism(batch,rect(frame,0,0,2.7,2.5),base+f.height-2,base+f.height-1.6,'#ab7e4f','#ddab63');
    const ridge=[up(frame(-1.75,0),base+f.height+1.05),up(frame(1.75,0),base+f.height+1.05)];
    for(const v of [-1.5,1.5])batch.top([up(frame(-1.75,v),base+f.height),up(frame(1.75,v),base+f.height),ridge[1],ridge[0]],'#d6a858');
  }else{
    const n=tier===2?60:32,sections=[];
    for(let j=0;j<=n;j++){
      const a=2*Math.PI*j/n;sections.push(up(frame(f.radius*Math.cos(a),f.radius*.92*Math.sin(a)),base+3.55));
    }
    pathTube(batch,sections,.46,'#dbc789',6);
    for(let j=0;j<n;j+=tier===2?3:4){
      const p=sections[j];cylinder(batch,p[0],p[2],base,p[1],.17,.17,'#c7ab7b',4);
    }
    prism(batch,rect(frame,0,0,10.5,8),base+.20,base+.47,'#bd8364','#d4a84e');
  }
}

function shoreDeck(batch,geo,f){
  const rows=measuredPath(f.points).sections(2.5),half=f.width/2;
  // Open-water spurs and the attached pavilions share a single platform elevation.
  const floor=(x,z)=>Math.max(2.45,grade(geo,x,z)+.24);
  const edge=(row,k)=>{const x=row.x+row.rx*k,z=row.z+row.rz*k;return [x,floor(row.x,row.z),z];};
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],al=edge(a,-half),ar=edge(a,half),bl=edge(b,-half),br=edge(b,half);
    batch.top([al,ar,br,bl],'#ae9b7c',litSurface.stone);
    for(const [p,q] of [[al,bl],[ar,br]]){
      const low=v=>[v[0],v[1]-.29,v[2]];
      batch.face([p,q,low(q),low(p)],'#897f6c');
      if(landmarkTier(batch)>0)pathTube(batch,[[p[0],p[1]+1,p[2]],[q[0],q[1]+1,q[2]]],.06,'#99846e',4);
      if(i%3===1){
        cylinder(batch,p[0],p[2],Math.min(geo.rawHeightAt(p[0],p[2]),p[1]-.34),p[1]+1,.14,.12,'#9b8b73',5);
      }
    }
  }
}

function stoneFeature(batch,geo,f){
  const [x,z]=f.points[0],y=grade(geo,x,z);
  if(f.type==='trunk'){
    cylinder(batch,x,z,y,y+f.height,f.radius,f.radius*.54,'#b3a68a',7,f.height,'#c7baa0');
    return;
  }
  cylinder(batch,x,z,y,y+f.height*.72,f.radius,f.radius*.68,'#e1ddc9',12);
  cylinder(batch,x,z,y+f.height*.72,y+f.height*.77,f.radius*.88,f.radius*.88,'#adab9e',12);
  cylinder(batch,x,z,y+f.height*.77,y+f.height*.93,f.radius*.6,f.radius*.6,'#8e9da0',10);
  cylinder(batch,x,z,y+f.height*.93,y+f.height,f.radius*.77,.12,'#d7c6a4',12);
}

function drawFeature(batch,geo,f,obstacles,register){
  if(f.type==='exhibit')return drawCatalogForm(batch,geo,f);
  if(surface[f.type])return yard(batch,geo,f);
  if(f.type==='building')return building(batch,geo,f,obstacles,register);
  if(f.type==='path'){
    const rows=measuredPath(f.points).sections(4);
    return ribbon(batch,rows,-f.width/2,f.width/2,(x,z)=>grade(geo,x,z)+.245,'#c4b8a1',litSurface.stone);
  }
  if(f.type==='wheel')return waterwheel(batch,geo,f);
  if(f.type==='petal')return flowerGate(batch,geo,f);
  if(f.type==='platform')return prism(batch,f.points,2.13,2.45,'#8e8067','#b2a183');
  if(f.type==='boatplay'){
    const frame=localFrame(f.points[0],f.angle*Math.PI/180),y=grade(geo,...f.points[0]);
    const hull=[[-6,0],[-3.9,-1.15],[4.4,-1.15],[6.3,0],[4.4,1.15],[-3.9,1.15]].map(p=>frame(...p));
    prism(batch,hull,y+.18,y+1.04,'#aa7855','#d1ad79');
    for(const u of [-2.7,-.9,.9,2.7])prism(batch,rect(frame,u,0,.33,1.85),y+1.04,y+1.24,'#ad885a','#dbb269');
    return;
  }
  if(f.type==='skydeck')return playDeck(batch,geo,f);
  if(['canopy','booktower','rainbow'].includes(f.type))return playFeature(batch,geo,f);
  if(f.type==='boardwalk')return shoreDeck(batch,geo,f);
  if(f.type==='trunk'||f.type==='lookout')return stoneFeature(batch,geo,f);
  if(f.type==='forecourt'){
    const xy=localFrame(f.points[0]),base=grade(geo,...f.points[0]);
    for(let i=0;i<3;i++)prism(batch,rect(xy,0,0,f.size[0]-i,f.size[1]-i),base-.05+i*.13,base+(i+1)*.13,'#a49d90','#bfb7a8');
  }
}

export function buildExpoGardens(batch,geo,lamps,obstacles,signs,plantings,selection){
  buildExpoArchitecture(batch,geo,lamps,obstacles,signs,plantings,selection?.buildings);
  for(const site of sites){
    if(!site.assets.length || (selection && !selection.gardens.has(site.id)))continue;
    for (const id of site.assets) {
      drawLandmarkPart(batch, site.name, (part, register) => drawFeature(part, geo, features[id], obstacles, register), 1.2);
    }
  }
}
