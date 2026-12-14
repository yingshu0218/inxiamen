import { drawLandmarkPart } from '../../landmark-detail.js';
import { measuredPath } from '../../measured-path.js';
import { cylinder, groundY, litSurface } from '../../scenery-mesh.js';
import { drawTrailSections, trailTerrain } from '../trail-structures.js';
import { expoGardenPlantingGap } from '../expo/layout.js';
import { drawExpoBridgeForm, expoArchSpans } from './bridge-forms.js';
import { expoBridgeProfile, expoBridges, expoEarthworksAt, expoFence, expoGround, expoGroundRoutes, expoIslandAt,
  expoLegacy, expoLegacyRoutes, expoPavedRuns, expoWorkAt } from './layout.js';

const ground=(geo,x,z)=>groundY(geo,x,z);
const stone='#c1b59a';
function renderGroundPaths(batch,geo,profiles) {
  const landings=profiles.flatMap(({rows})=>[rows[0],rows.at(-1)]);
  const paths=expoGroundRoutes.flatMap(route=>expoPavedRuns(geo,route,landings)
    .map((rows,index)=>({id:`${route.id}.${index+1}`,type:'ground',width:route.width,rows,
      spec:{surface:'#b9ad95',girder:'#9b8a73',style:litSurface.stone}})));
  drawTrailSections(batch, paths, (x,z)=>trailTerrain(geo,x,z));
}

function bridges(batch,geo,profiles) {
  for(const {bridge,rows} of profiles){
    const wide=bridge.width>8;
    const spans=expoArchSpans(bridge);
    const arch=spans.length>0;
    const paved=bridge.form==='harp'||bridge.form==='inclined-y';
    const spec={depth:bridge.depth,surface:paved?'#8f9188':wide?'#aaa79a':'#bcad93',girder:'#b4aa95',
      rail:'#d3c7ac',pierSpacing:arch||bridge.form==='inclined-y'?0:bridge.kind==='causeway'?18:28,
      pierPair:wide,pierRadius:wide?.56:.35, pierFoot:(x,z)=>Math.min(.02,geo.rawHeightAt(x,z)),
      style:litSurface.stone};
    const deck={...bridge,type:'bridge',rows,spec};
    let runs=[deck];
    if(bridge.archVertices){
      const start=rows.findIndex(p=>p.s>=spans[0][0]-.001);
      const end=rows.findIndex(p=>p.s>=spans.at(-1)[1]-.001);
      const approach={...deck,type:'ground',spec:{...spec,railing:'none'}};
      runs=[
        {...approach,id:`${bridge.id}-west-approach`,rows:rows.slice(0,start+1)},
        {...deck,rows:rows.slice(start,end+1)},
        {...approach,id:`${bridge.id}-east-approach`,rows:rows.slice(end)},
      ];
    }
    drawTrailSections(batch,runs,(x,z)=>trailTerrain(geo,x,z));
    if(bridge.form&&bridge.form!=='yunzhen-walk')drawLandmarkPart(batch,`${bridge.id} · 桥体`,
      detail=>drawExpoBridgeForm(detail,bridge,rows,geo.rawHeightAt),2.7);
  }
  for(const route of expoLegacyRoutes.filter(path=>path.raised)){
    const line=measuredPath(route.points),bridge={...route,line,rise:.95,depth:.46,kind:'girder'};
    const rows=expoBridgeProfile(geo,bridge);
    drawTrailSections(batch,[{...bridge,type:'bridge',rows,spec:{depth:.46,surface:stone,girder:'#a69a86',pierSpacing:14}}],
      (x,z)=>trailTerrain(geo,x,z));
  }
}

function workFence(batch,geo,ring) {
  const fence=measuredPath([...ring,ring[0]]);
  const rows=fence.sections(6);
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    if(!expoIslandAt((a.x+b.x)/2,(a.z+b.z)/2))continue;
    const y=ground(geo,a.x,a.z),h=ground(geo,b.x,b.z);
    const face=[[a.x,y+.12,a.z],[b.x,h+.12,b.z],[b.x,h+1.93,b.z],[a.x,y+1.93,a.z]];
    batch.face(face,'#8e9ca1');batch.face(face.toReversed(),'#8e9ca1');
    cylinder(batch,a.x,a.z,y-.04,y+2,.065,.065,'#657c80',4);
  }
}

export function buildGardenExpoGround(batch,geo,_lamps,_obstacles,_signs,plantings){
  const profiles=expoBridges.map(bridge=>({bridge,rows:expoBridgeProfile(geo,bridge)}));
  renderGroundPaths(batch,geo,profiles);
  bridges(batch,geo,profiles);
  drawLandmarkPart(batch,'主展岛东南 · 灯会施工围挡',part=>workFence(part,geo,expoFence),1.6);
  for(const [x,z,height] of expoLegacy.trees){
    // The dated overhead image shows bare paving at this legacy Minwu landing tree.
    if(x===-6558 && z===-12275)continue;
    if(geo.rawHeightAt(x,z)<.40||expoEarthworksAt(x,z)||expoGardenPlantingGap(x,z))continue;
    plantings.push([x,ground(geo,x,z),z,height,Math.abs(x+z)%4,.57+height*.009]);
  }
  const newPaths=expoGroundRoutes.filter(path=>!path.id.startsWith('corner-')).map(path=>measuredPath(path.points));
  for(const zone of expoGround.groves){
    const [cx,cz,rx,rz,seed,count]=zone;
    for(let i=0;i<count;i++){
      const theta=(i+seed)*2.399963, spread=Math.sqrt((i+.5)/count);
      const x=cx+Math.cos(theta)*rx*spread,z=cz+Math.sin(theta)*rz*spread;
      if(geo.rawHeightAt(x,z)<.5 || expoWorkAt(x,z) || expoGardenPlantingGap(x,z) ||
        newPaths.some(path=>path.nearest(x,z).distance<5))continue;
      const height=4.5+3.1*(.5+.5*Math.sin(i*12.23+seed));
      plantings.push([x,ground(geo,x,z),z,height,i%4,.65]);
    }
  }
}
