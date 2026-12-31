import ground from './minzu-courts.json' with {type:'json'};
import lawn from './minzu-lawn.json' with {type:'json'};
import tile from './minzu-tile.json' with {type:'json'};
import edge from './minzu-edge.json' with {type:'json'};
import { drawCourtSurfaces } from './xiagang-courts.js';
import { westWalkLevel, xiagangPavingLevel, xiagangStreets, xiagangWalks } from './xiagang-layout.js';
import { xiagangRailSeam } from './parks/south/rail-layout.js';
import { drawLandmarkPart, landmarkTier } from './landmark-detail.js';
import { cylinder, prism } from './scenery-mesh.js';
import { localFrame, rect, up } from './landmark-forms.js';
import { ribbon } from './measured-path.js';

const rail = xiagangRailSeam.approach;
const approaches = [
  ...xiagangStreets.filter(r => r.name !== '大学路' && r.name !== '蜂巢山路坡脚'),
  ...xiagangWalks.map(w => ({...w,walk:true,path:w.name===xiagangRailSeam.name ? rail : w.path})),
];

// The custom streets stand higher than the normal street batches. Ease each
// entrance onto the finished paving, including the lowered pedestrian crossing.
export function minzuGrade(geo,x,z,y,key) {
  if (key==='median' || key==='lawn' || key==='tile') return y;
  let gap=4, target=y;
  for (const {path,width,walk} of approaches) {
    const {s,distance}=path.nearest(x,z);
    const d=distance-width/2;
    if (d>=gap) continue;
    gap=d;
    target=path===rail ? westWalkLevel(geo,x,z,s) : xiagangPavingLevel(geo,x,z)-(walk ? .035 : 0);
  }
  const t=1-Math.max(0,gap)/4;
  const offset=key==='edge' ? -.06 : key==='side' ? .07 : -.022;
  return y+(target+offset-y)*t*t*(3-2*t);
}

function streetFurniture(batch,geo,lights,tier) {
  const bronze='#575c56', oak='#ab7951';
  for (const [kind,x,z,angle] of ground.fixtures) {
    const xy=localFrame([x,z],angle);
    if (kind===2) {
      if (!tier) continue;
      const y=geo.roadTerrainAt(x,z)+.158;
      for (const u of [-.69,.69]) {
        prism(batch,rect(xy,u,0,.15,.48),y-.27,y+.42,bronze,bronze);
        prism(batch,rect(xy,u,-.23,.085,.08),y+.36,y+.84,bronze,bronze);
      }
      for (const v of [-.18,0,.18]) prism(batch,rect(xy,0,v,1.83,.153),y+.42,y+.48,oak,oak);
      for (const h of [.55,.72]) prism(batch,rect(xy,0,-.17,1.83,.068),y+h,y+h+.15,oak,oak);
      continue;
    }
    const y=minzuGrade(geo,x,z,geo.roadTerrainAt(x,z)+.268,'side');
    const h=y+(kind ? 3.88 : 5.78), reach=kind ? .36 : 1.12;
    cylinder(batch,x,z,y-.25,h,.103,.066,bronze,6);
    if (tier) {
      cylinder(batch,x,z,y-.1,y+.61,.185,.147,bronze,8);
      prism(batch,rect(xy,0,reach/2,.13,reach+.13),h-.045,h+.075,bronze,bronze);
    }
    const [a,b]=xy(0,reach);
    prism(batch,rect(xy,0,reach,.37,.62),h-.21,h+.04,'#c4bba8',bronze);
    lights?.add(a,h-.24,b,'#ffe0ae',kind ? .62 : .88);
  }
}

function oldTrack(batch,geo,tier) {
  const deck=(x,z,s)=>westWalkLevel(geo,x,z,s);
  // Continue the two traces towards the old station. Leave the junction
  // and both halves of Siming South Road clear of rails and sleepers.
  const rows=rail.sections(2);
  for (const [start,end] of [[12,402],[434,rail.length]]) {
    const section=rows.filter(p=>p.s>=start && p.s<=end);
    for (const v of [-.72,.72]) {
      ribbon(batch,section,v-.062,v+.062,(x,z,s)=>deck(x,z,s)+.085,'#645849');
    }
    if (!tier) continue;
    for (let s=start+1;s<end-.28;s+=1.9) {
      const {x,z,ux,uz}=rail.sample(s);
      const xy=localFrame([x,z],Math.atan2(uz,ux));
      batch.top(rect(xy,0,0,.19,2.19).map(p=>up(p,deck(...p,s)+.022)),'#887663');
    }
  }
}

// Each flight sits inside an uphill footpath. Sample the high side of
// every tread so the cross slope cannot cut through the outer corner.
export function hillSteps(batch,geo) {
  for (const [[x,z],[ex,ez],width,count] of ground.stairs) {
    const xy=localFrame([x,z],Math.atan2(ez-z,ex-x));
    const run=Math.hypot(ex-x,ez-z)/count;
    for (let i=0;i<count;i++) {
      const pad=rect(xy,(i+.5)*run,0,run+.006,width);
      const heights=pad.map(([u,v])=>geo.roadTerrainAt(u,v)+.235);
      const y=Math.max(...heights)+.048;
      prism(batch,pad,Math.min(...heights)-.07,y,'#9f9483',i%5 ? '#d2c6ae' : '#c4b59d');
    }
  }
}

function streetMarkings(batch,geo) {
  // Stripes follow the skew of the two one-way roads. The tracks stop
  // before the crossing on both sides of the central strip.
  for (const s of [412.55,422.28]) {
    const {x,z}=rail.sample(s);
    const xy=localFrame([x,z],56*Math.PI/180);
    for (let i=-2;i<=2;i++) {
      const stripe=rect(xy,0,.704*i,2.72,.362);
      batch.top(stripe.map(([u,v])=>[u,geo.roadTerrainAt(u,v)+.438,v]),'#dcd7c6');
    }
  }
  const mark=(path,s,w,d,color,offset=0) => {
    const {x,z,ux,uz}=path.sample(s);
    const xy=localFrame([x,z],Math.atan2(uz,ux));
    batch.top(rect(xy,0,offset,w,d).map(p=>up(p,xiagangPavingLevel(geo,...p)+.039)),color);
  };
  for (const road of xiagangStreets) {
    if (!['民族路','寿山路'].includes(road.name)) continue;
    const {path,width}=road;
    const limit=Math.min(510,path.length-9);
    const stops=road.name==='民族路' ? [16,206,326] : [19,139,290];
    for (const s of stops) for (let v=-width/2+.53;v<width/2-.34;v+=.78) {
      mark(path,s,2.75,.41,'#ded9c7',v);
    }
    for (let s=26;s<limit;s+=6.44) {
      if (stops.every(t=>Math.abs(t-s)>5.1)) mark(path,s,2.72,.107,'#d6bd80');
    }
  }
}

export function buildMinzuStreets(batch,geo,lamps,_obstacles,_signs,plantings) {
  const options={deltaIndices:true,grade:(x,z,y,key)=>minzuGrade(geo,x,z,y,key)};
  drawCourtSurfaces(batch,geo,{...ground.paving,lawn},options);
  for (const [x,z,size,form] of ground.trees)
    plantings?.push([x,geo.roadTerrainAt(x,z)+.12,z,size,form,.57]);
  drawLandmarkPart(batch,'民族路 · 沿街铺装和铁路旧线',(part,first)=>{
    const tier=landmarkTier(part);
    if (tier) {
      drawCourtSurfaces(part,geo,tier===2 ? {tile,edge} : {tile},options);
      streetMarkings(part,geo);
      hillSteps(part,geo);
    }
    oldTrack(part,geo,tier);
    streetFurniture(part,geo,first ? lamps : null,tier);
  },1.12,{shadows:false});
}
