import { cylinder, groundY, litSurface, mix, prism, ringRect } from '../../scenery-mesh.js';
import { localFrame, rect, sweptRoof } from '../../landmark-forms.js';
import { measuredPath, ribbon } from '../../measured-path.js';
import { drawLandmarkPart, landmarkTier } from '../../landmark-detail.js';
import { drawTrailSections, trailTerrain } from '../trail-structures.js';
import { pathTube } from '../../landmark-haicang.js';
import { nanhuCrossing } from '../../downtown-landmark-layout.js';
import { residentialWindowStyle } from '../../residential-courts.js';
import { parkWalks, housingPaths, eastGate, southGate, streetBridgeHeads, streetBridgeFlights, housingGate, nanhuHousing } from './layout.js';

const stone = '#b7b1a1', red = '#a0544c', wood = '#756758', metal = '#b2b6ab';
const dry = (geo,x,z) => Math.max(.96, groundY(geo,x,z)+.19);
const at = (p, side, height) => [p.x+p.rx*side, height, p.z+p.rz*side];
const terrain = (geo,x,z) => Math.max(.34, trailTerrain(geo,x,z));

function paving(batch, geo, walk) {
  const {path,width,tone,points} = walk;
  const tier = landmarkTier(batch);
  const start = nanhuCrossing.find(end=>points[0]===end);
  const bridgeHeight = start ? Math.max(.96,groundY(geo,...start)+.1)+.16 : 0;
  const span = (x,z,s) => {
    const y = dry(geo,x,z);
    if(tone==='boardwalk'){
      const t=s/path.length;
      return mix(dry(geo,...points[0]),dry(geo,...points.at(-1)),t)+.20*Math.sin(Math.PI*t);
    }
    return start ? mix(bridgeHeight,y,Math.min(1,s/7)) : y;
  };
  const rows = path.sections(tier ? 1.65 : 3.2);
  const top = tone==='track'?red:tone==='boardwalk'?'#9b856c':stone;
  const half=width/2;
  const material=tone==='track'?0:litSurface.paleStone;
  ribbon(batch, rows, -half, 0, span, top, material);
  ribbon(batch, rows, 0, half, span, top, material);
  for(let i=1;i<rows.length;i++){
    const [a,b]=[rows[i-1],rows[i]];
    for(const side of [-half,half]){
      const edge=p=>at(p,side,span(p.x+side*p.rx,p.z+side*p.rz,p.s));
      const base=([x,y,z])=>[x,tone==='boardwalk'?y-.27:Math.min(y-.06,geo.heightAt(x,z)-.06),z];
      const p=edge(a),q=edge(b),face=[p,q,base(q),base(p)];
      batch.face(side<0?face:face.toReversed(),tone==='boardwalk'?wood:'#929081');
    }
  }
  if(tier===0 || tone!=='track')return;
  for(const side of [-1,1]){
    const edge = side*(width/2-.14);
    ribbon(batch,rows,edge-.023,edge+.023,(x,z,s)=>span(x,z,s)+.014,'#c7a390');
  }
}

// The retaining face follows just the photographed lakefront, above the
// existing Yundang water mesh and its soft terrain grade.
const rim = measuredPath([[-2772,114],[-2754,94],[-2725,75],[-2700,50],[-2689,26],[-2682,-10],
  [-2664,-48],[-2647,-78],[-2633,-90],[-2617,-95]]);
function lakeEdge(batch, geo) {
  const rows = rim.sections(landmarkTier(batch) ? 2.2 : 5);
  const wall = row => [row.x,row.z,Math.max(.49,groundY(geo,row.x+row.rx*.7,row.z+row.rz*.7)+.08)];
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1], b=rows[i], [x,z,y]=wall(a), [ex,ez,ey]=wall(b);
    const top=(r,h,side)=>at(r,side,h);
    batch.face([[x,-.32,z],[ex,-.32,ez],[ex,ey,ez],[x,y,z]],'#909184',litSurface.graniteFacing);
    batch.face([[x,y,z],[ex,ey,ez],[ex,-.32,ez],[x,-.32,z]],'#909184',litSurface.graniteFacing);
    batch.top([top(a,y,-.15),top(b,ey,-.15),top(b,ey,.57),top(a,y,.57)],'#b9b8a5',litSurface.paleStone);
  }
}

function gate(batch, geo, point, angle, width, housing = false) {
  const height=dry(geo,...point), xy=localFrame(point,angle), pale=housing?'#b5a68e':'#c6c1ae';
  const post=housing?.50:.67;
  for(const side of [-1,1]){
    const col = side*(width/2+.24);
    prism(batch,rect(xy,col,0,post,1.04),height-.18,height+2.55,pale,'#b1aa96',litSurface.graniteFacing);
    prism(batch,rect(xy,col,0,post+.21,1.24),height+2.53,height+2.71,'#a4a091','#b5b4a1');
    if(!housing)for(const d of [-1,1]) {
      const extension=rect(xy,side*(width/2+2.22),d*.2,3.54,.21);
      prism(batch,extension,height-.27,height+.66,pale,'#aca893',litSurface.graniteFacing);
    }
  }
  if(housing){
    prism(batch,rect(xy,0,0,width+1,.89),height+2.51,height+2.82,'#a29785','#bcb7a5');
    prism(batch,rect(xy,width/2+1.6,1.4,2.4,2.3),height-.2,height+2.4,'#aaa28f','#b7b2a1',litSurface.paleStone);
  }
}

function pavilion(batch,geo,spot,angle,width,depth,style){
  const xy=localFrame(spot,angle),y=dry(geo,...spot),tier=landmarkTier(batch),gray=style==='west'?'#777e72':'#7b7264';
  prism(batch,rect(xy,0,0,width+1.4,depth+1.3),y-.24,y+.19,'#9b9480','#c3b9a1',litSurface.paleStone);
  const cols=style==='west'?[-width/2+.7,0,width/2-.7]:[-width/2+.55,width/2-.55];
  for(const x of cols)for(const z of [-depth/2+.58,depth/2-.58]){
    prism(batch,rect(xy,x,z,.32,.36),y+.18,y+2.84,wood,null);
    if(tier>1)prism(batch,rect(xy,x,z,.51,.55),y+.17,y+.52,'#a49e8c',null);
  }
  sweptRoof(batch,xy,0,0,width+.78,depth+.72,y+2.78,1.38,gray,'#9b8b72',.18);
  if(tier>0)for(const side of [-1,1]){
    prism(batch,rect(xy,0,side*(depth/2-.66),width-1.42,.34),y+.64,y+.76,wood,'#a8997f');
    prism(batch,rect(xy,side*(width/2-.6),0,.28,depth-1.06),y+.66,y+.79,wood,'#a8997f');
  }
}

const westShelter=[-2719.5,145];
const shoreGallery=[-2636.8,-73.8];
const eastApron=[[-2273,-251],[-2260,-258],[-2243,-258],[-2234,-251],
  [-2238,-245],[-2251,-240],[-2263,-245]];

function eastGatePaving(batch,geo) {
  const y=(x,z)=>dry(geo,x,z)-.057;
  const [cx,cz]=[-2253,-249];
  const point=([x,z])=>[x,y(x,z),z];
  for(let i=0;i<eastApron.length;i++){
    const [x,z]=eastApron[i],[ex,ez]=eastApron[(i+1)%eastApron.length];
    // Sample the surface inside the outline, keeping the entrance flush with
    // the local terrain as it meets the public sidewalk.
    const edge=(u,v)=>[mix(cx,mix(x,ex,u),v),mix(cz,mix(z,ez,u),v)];
    for(let sector=0;sector<5;sector++)for(let ring=0;ring<7;ring++){
      const a=sector/5,b=(sector+1)/5,c=ring/7,d=(ring+1)/7;
      const vertices=[edge(a,c),edge(a,d),edge(b,d)];
      if(ring>0)vertices.push(edge(b,c));
      batch.top(vertices.map(point),'#c0b9a8',litSurface.paleStone);
    }
  }
}
function plantBanks(batch,geo) {
  const tier=landmarkTier(batch);
  for(const [x,z,h] of [[-2477,-23,10],[-2494,-28,11],[-2508,-27,9.5],[-2518,-20,11],[-2531,-15,10.5],
    [-2329,-67,8],[-2335,-55,9],[-2345,-44,8.5],[-2357,-38,10]]) {
    const y=dry(geo,x,z), stem=tier?7:4;
    cylinder(batch,x,z,y-.12,y+h*.89,.21,.115,'#7f705c',stem);
    for(const [v,r,c] of [[.46,1.55,'#8e925d'],[.64,1.83,'#a48b56'],[.8,1.36,'#aa8c59'],[.96,.79,'#a18152']]){
      cylinder(batch,x+v*.32,z-v*.12,y+h*v-.68,y+h*v+1.24,r,.12,c,tier?7:5,v,'#a8935a');
    }
  }
  for(const [x,z] of [[-2635,-77],[-2638,-74],[-2641,-70],[-2633,-71],[-2637,-68]]){
    const y=dry(geo,x,z)+2.05;
    cylinder(batch,x,z,y-.48,y+.32,.42,.8,'#a34262',tier?7:5,0,'#bc5279');
  }
}

function streetProfile(geo) {
  const axis=measuredPath(streetBridgeHeads);
  const floors=streetBridgeHeads.map(p=>terrain(geo,...p));
  const deck=Math.max(...floors)+6.65;
  const bridge={id:'湖滨东路 · 南湖公园人行天桥',type:'bridge',width:3.55,
    rows:axis.sections(2.4).map(row=>({...row,y:deck})),
    spec:{surface:red,girder:'#a69c89',rail:'#9e6152',depth:.68,pierSpacing:0,detailScale:2.2}};
  const flights=streetBridgeFlights.map((points,i)=>{
    const path=measuredPath(points),foot=dry(geo,...points[0]);
    return {id:'湖滨东路 · '+(i?'槟榔侧':'公园侧')+'梯道',type:'stairs',width:2.9,
      rows:path.sections(.32).map(r=>({...r,y:foot+(deck-foot)*r.s/path.length})),
      spec:{surface:red,rail:'#9e6152',detailScale:2.2}};
  });
  return {bridge,flights,deck};
}

function streetBridge(batch,geo,obstacles) {
  const {bridge,flights,deck}=streetProfile(geo);
  drawTrailSections(batch,[bridge,...flights],(x,z)=>terrain(geo,x,z));
  const a=bridge.rows[0], b=bridge.rows.at(-1);
  obstacles.add([at(a,-1.77,0),at(a,1.77,0),at(b,1.77,0),at(b,-1.77,0)].map(([x,,z])=>[x,z]),deck+1.1);
  for(const flight of flights){
    for(let i=16;i<flight.rows.length-9;i+=26){
      const p=flight.rows[i],base=terrain(geo,p.x,p.z);
      if(p.y-base<2.1)continue;
      drawLandmarkPart(batch,flight.id+'支承'+i,part=>cylinder(part,p.x,p.z,base-.17,p.y-.17,.25,.23,'#a79c86',8),1.25);
    }
  }
  drawLandmarkPart(batch,'天桥花槽及栏端',part=>{
    const tier=landmarkTier(part);
    for(const side of [-1,1]){
      const line=bridge.rows.map(p=>at(p,side*1.72,p.y+.83));
      pathTube(part,line,.094,'#827365',5);
      if(tier)for(let i=1;i<bridge.rows.length;i+=2){
        const [x,y,z]=at(bridge.rows[i],side*1.72,deck+.71);
        cylinder(part,x,z,y,y+.23,.27,.39,'#68774b',6,.28,'#ae476b');
      }
    }
  },1.8);
}

function house(batch, geo, building, order) {
  const [ring,...holes]=building.rings;
  const floors=ring.map(p=>terrain(geo,...p)).sort((a,b)=>a-b);
  const floor=floors[floors.length>>1],roof=floor+building.height,tier=landmarkTier(batch);
  const color=['#c5b4a0','#bcac99','#c6b7a3','#b7a58d'][order%4];
  prism(batch,ring,floors[0]-.36,roof,color,'#b0a290',tier?residentialWindowStyle:0,order/7,0,22,holes);
  if(tier>0)for(let i=0;i<ring.length;i++){
    const a=ring[i], b=ring[(i+1)%ring.length];
    if(Math.hypot(b[0]-a[0],b[1]-a[1])<2)continue;
    pathTube(batch,[[a[0],roof+.16,a[1]],[b[0],roof+.16,b[1]]],.14,'#c5b7a3',4);
  }
  return {ring,holes,roof};
}

function housing(batch,geo,lamps,obstacles) {
  for(const [i,b] of nanhuHousing.entries()){
    const add=drawLandmarkPart(batch,b.label,part=>house(part,geo,b,i),2.6);
    if(add)obstacles.add(add.ring,add.roof,add.holes);
  }
  for(const walk of housingPaths)drawLandmarkPart(batch,walk.label,part=>paving(part,geo,walk),1.55);
  drawLandmarkPart(batch,'南湖豪苑院门与街边绿化',part=>{
    gate(part,geo,housingGate,-.32,5,true);
    const edge=housingPaths[0].path;
    for(let s=5;s<edge.length;s+=9.5){
      const p=edge.sample(s);
      if(Math.hypot(p.x-housingGate[0],p.z-housingGate[1])<6)continue;
      const x=p.x+p.uz*2.03,z=p.z-p.ux*2.03,y=dry(geo,x,z);
      cylinder(part,x,z,y-.03,y+.59,.47,.45,'#687951',landmarkTier(part)?9:5,.3,'#7f8e5e');
    }
  },2);
  lamps.add(housingGate[0],dry(geo,...housingGate)+2.36,housingGate[1],'#ffe9c3',.48);
}

export function buildNanhuDistrict(batch,geo,lamps,obstacles) {
  for(const walk of parkWalks)drawLandmarkPart(batch,walk.label,part=>paving(part,geo,walk),1.7);
  drawLandmarkPart(batch,'西园岸边石驳岸',part=>lakeEdge(part,geo),1.4);
  drawLandmarkPart(batch,'南门与东门',part=>{
    gate(part,geo,southGate,-.291,8.6);
    gate(part,geo,eastGate,1.06,12.2);
  },2);
  drawLandmarkPart(batch,'东门开敞铺装',part=>eastGatePaving(part,geo),1.6);
  drawLandmarkPart(batch,'西园闽南亭廊',part=>pavilion(part,geo,westShelter,-.34,13.4,4.7,'west'),2.1);
  drawLandmarkPart(batch,'滨水廊架与落羽杉',part=>{
    pavilion(part,geo,shoreGallery,-.38,16.3,4.2,'water');
    plantBanks(part,geo);
  },2.1);
  for(const [point,w,d,a] of [[westShelter,13.4,4.7,-.34],[shoreGallery,16.3,4.2,-.38]]){
    obstacles.add(ringRect(...point,w+.6,d+.6,a),dry(geo,...point)+4.2);
    lamps.add(point[0],dry(geo,...point)+2.38,point[1],'#ffe7b4',.58);
  }
  streetBridge(batch,geo,obstacles);
  housing(batch,geo,lamps,obstacles);
}
