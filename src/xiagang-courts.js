import ground from './xiagang-courts.json' with {type:'json'};
import tile from './xiagang-tile.json' with {type:'json'};
import edge from './xiagang-edge.json' with {type:'json'};
import {buildXiagangPortals} from './xiagang-portals.js';
import {buildSchoolGrounds} from './xiagang-schools.js';
import {drawLandmarkPart, landmarkTier} from './landmark-detail.js';
import {apron, garden} from './residential/court-finish.js';
import {litSurface as mat, cylinder, prism, inRing} from './scenery-mesh.js';
import {xiagangStreets, xiagangPavingLevel} from './xiagang-layout.js';
import {localFrame, rect, up} from './landmark-forms.js';

const finish={
  joint:['#b7ab94',mat.graniteMall,.264],
  drive:['#777975',mat.streetAsphalt,.315],
  median:['#646762',mat.streetAsphalt,.318],
  walk:['#b5aa93',mat.graniteMall,.235],
  side:['#ada590',mat.graniteMall,.268],
  edge:['#d4c7ae',apron,.192],
  tile:['#a0998c',apron,.118],
  lawn:['#7b935f',garden,.158],
};

// The planar mesh is cut offline at the same grid lines and diagonals as
// the DEM. Sample each shared vertex once, including the school terrace.
export function courtPaving(batch,geo) {
  drawCourtSurfaces(batch,geo,{...ground.paving,tile,edge});
}

export function drawCourtSurfaces(batch,geo,layers,options) {
  for(const [key,[deltas,faces,ceiling]] of Object.entries(layers)) {
    let index=0;
    const indices=options?.deltaIndices ? faces.map(step=>index+=step) : faces;
    const [color,style,lift]=finish[key];
    const points=[], uv=[], normal=[0,1,0];
    let east=0,south=0;
    for(let i=0;i<deltas.length;i+=2) {
      east+=deltas[i];
      south+=deltas[i+1];
      const x=east/100,z=south/100;
      const level=geo.roadTerrainAt(x,z)+lift;
      const y=ceiling ? Math.min(level,ceiling[i/2]/1000) : level;
      points.push([x,options?.grade ? options.grade(x,z,y,key) : y,z]);
      uv.push([(x+z)*Math.SQRT1_2,(z-x)*Math.SQRT1_2]);
    }
    batch.indexedSurface(points,Array(points.length).fill(normal),indices,color,style,0,uv);
  }
}

const onSidewalk=([x,z])=>ground.sidewalks.some(([ring,...holes])=>
  inRing(x,z,ring) && holes.every(h=>!inRing(x,z,h)));

function streetFurniture(batch,geo,lamps) {
  const {path,width}=xiagangStreets.find(street=>street.name==='蜂巢山路坡脚');
  const tier=landmarkTier(batch);
  const at=distance=>{
    const {x,z,ux,uz}=path.sample(path.length-distance);
    return localFrame([x,z],Math.atan2(uz,ux));
  };
  for(let i=0;i<7;i++) {
    const xy=at(27+i*23);
    for(const side of [-1,1]) {
      const v=side*(width/2+1.24), p=xy(0,v);
      if(!onSidewalk(p))continue;
      const [x,z]=p, y=geo.roadTerrainAt(x,z)+.268;
      const [a,b]=xy(0,v-side*1.04);
      lamps?.add(a,y+5.64,b,'#ffdaa0',.82);
      cylinder(batch,x,z,y-.12,y+5.82,.104,.074,'#52615c',6);
      if(!tier)continue;
      prism(batch,rect(xy,0,v-side*.54,.12,1.18),y+5.68,y+5.83,'#657470','#87918a');
      prism(batch,rect(xy,0,v-side*1.03,.43,.7),y+5.57,y+5.73,'#7e8c85','#9fa89e');
    }
  }
  if(!tier)return;
  const paint=([x,z])=>up([x,z],xiagangPavingLevel(geo,x,z)+.043);
  const crossing=at(21.8);
  for(let i=-3;i<=3;i++)batch.top(rect(crossing,0,i*.728,3.1,.39).map(paint),'#e0dcc7');
  for(let s=31;s<164;s+=6){
    const xy=at(s);
    batch.top(rect(xy,0,0,2.7,.118).map(paint),'#cfc19b');
  }
}

export function buildXiagangCourts(batch,geo,lamps,obstacles,signs,plantings) {
  courtPaving(batch,geo);
  for(const [x,z,size,form] of ground.trees)
    plantings?.push([x,geo.roadTerrainAt(x,z)+.132,z,size,form,.56]);
  drawLandmarkPart(batch,'蜂巢山路 · 街灯和巷口',(part,first)=>
    streetFurniture(part,geo,first?lamps:null),1.2);
  buildSchoolGrounds(batch,geo,obstacles);
  buildXiagangPortals(batch,geo,lamps,obstacles);
}
