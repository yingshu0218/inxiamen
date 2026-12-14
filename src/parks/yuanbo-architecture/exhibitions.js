import { ellipse, foundation, rect, up } from '../../landmark-forms.js';
import { drawLandmarkPart, landmarkTier } from '../../landmark-detail.js';
import { measuredPath, ribbon } from '../../measured-path.js';
import { groundY, litSurface, mix, prism, TAU } from '../../scenery-mesh.js';
import { expoGroundRoutes, expoPavedRuns } from '../yuanbo-ground/layout.js';
import { goldExhibition, wetExhibition } from './exhibition-layout.js';

function wall(batch,a,b,low,high,color,style=0) {
  batch.face([up(a,low),up(a,high),up(b,high),up(b,low)],color,style);
}

function joinGardenPath(geo,path,width,rows,routeId,atStart) {
  const receiving=expoGroundRoutes.find(route=>route.id===routeId);
  const line=measuredPath(receiving.points);
  const end=path.sample(atStart?0:path.length);
  const landingStation=line.nearest(end.x,end.z).s;
  const landing=line.sample(landingStation);
  const other=path.sample(atStart?6:path.length-6);
  const side=Math.sign(line.nearest(other.x,other.z).side);
  const nx=-landing.uz*side,nz=landing.ux*side;
  const edgeX=landing.x+nx*receiving.width/2,edgeZ=landing.z+nz*receiving.width/2;
  const outside=(x,z)=>(x-edgeX)*nx+(z-edgeZ)*nz;
  const direction=end.ux*nx+end.uz*nz;
  const shift=-outside(end.x,end.z)/direction;
  const skew=(-end.uz*nx+end.ux*nz)/direction;
  const joint={
    x:end.x+end.ux*shift,z:end.z+end.uz*shift,
    rx:-end.uz-end.ux*skew,rz:end.ux-end.uz*skew,
    s:(atStart?0:path.length)+shift,
  };
  // Use the surface of the receiving road, including its cross-section lift.
  const run=expoPavedRuns(geo,receiving).find(r=>r[0].s<=landingStation && r.at(-1).s>=landingStation);
  const pavement=(x,z)=>{
    const s=line.nearest(x,z).s;
    const i=run.findIndex(row=>row.s>=s);
    if(i<=0)return run[i===0?0:run.length-1].y;
    return mix(run[i-1].y,run[i].y,(s-run[i-1].s)/(run[i].s-run[i-1].s));
  };
  const kept=rows.filter(({x,z,rx,rz})=>outside(x,z)>Math.abs(nx*rx+nz*rz)*width/2+.001);
  return {rows:atStart?[joint,...kept]:[...kept,joint],height:(x,z,s,grade)=>
    mix(grade,pavement(x,z),Math.max(0,1-Math.abs(s-joint.s)/4))};
}

function approach(batch,geo,path,width,color,style,{threshold,join}={}) {
  const rows=path.sections(2);
  const connection=join&&joinGardenPath(geo,path,width,rows,...join);
  const y=(x,z,s)=>{
    const grade=groundY(geo,x,z)+.13;
    const surface=threshold===undefined?grade:mix(grade,threshold,Math.max(0,1-(path.length-s)/7));
    return connection?connection.height(x,z,s,surface):surface;
  };
  ribbon(batch,connection?.rows??rows,-width/2,width/2,y,color,style);
}

function drawJinbei(batch,geo,obstacles,register) {
  const {frame,radii,footprints,walk,walkWidth}=goldExhibition;
  const tier=landmarkTier(batch), steps=[16,24,36][tier];
  const floor=2.45, eave=floor+2.65, peak=eave+2.76;
  const wood='#4d352b', fascia='#654a3b';
  const around=(angle,factor)=>frame(Math.cos(angle)*radii[0]*factor,Math.sin(angle)*radii[1]*factor);
  const axis=frame(.18,-.12);
  const sill=ellipse(frame,0,0,radii[0]*.94,radii[1]*.94,steps);
  foundation(batch,geo,sill,floor,wood,'#745440',litSurface.portico);
  for(let i=0;i<steps;i++){
    const angle=i*TAU/steps, next=(i+1)*TAU/steps;
    const a=around(angle,1),b=around(next,1);
    const c=around(angle,.53),d=around(next,.53);
    const p=around(angle,.94),q=around(next,.94);
    const lake=Math.cos((angle+next)*.5+.29)>-.12;
    const roof=i%3===0?'#ab715c':'#b47761';
    const shoulder=eave+1.48;
    batch.top([up(a,eave),up(b,eave),up(d,shoulder),up(c,shoulder)],roof,litSurface.glazedTile);
    batch.top([up(c,shoulder),up(d,shoulder),up(axis,peak)],roof,litSurface.glazedTile);
    wall(batch,a,b,eave-.27,eave,fascia);
    wall(batch,p,q,floor,floor+.64,wood,litSurface.portico);
    wall(batch,p,q,floor+.64,eave-.22,lake?'#527283':wood,lake?litSurface.ferryGlass:litSurface.portico);
    if(tier===2&&lake&&i%2===0){
      const rail=around(angle,.953);
      const from=around(angle-.011,.953),to=around(angle+.011,.953);
      wall(batch,from,to,floor+.59,eave-.22,'#946d4d');
      wall(batch,rail,around(next,.953),floor+.63,floor+.73,fascia);
    }
  }
  const door=rect(frame,-7.39,0,.16,2.1);
  prism(batch,door,floor,floor+2.12,'#42362e');
  approach(batch,geo,walk,walkWidth,'#9b795a',litSurface.portico,{threshold:floor+.015,join:['corner-27',true]});
  if(register)obstacles.add(footprints[0],peak);
}

function gable(batch,frame,piece,base) {
  const {u,v,width,depth,eave,rise}=piece;
  const left=u-width/2,right=u+width/2,peak=base+eave+rise;
  const a=up(frame(left,v),peak),b=up(frame(right,v),peak);
  for(const side of [-1,1]){
    const front=v+side*depth/2;
    const p=frame(left,front),q=frame(right,front);
    batch.top([up(p,base+eave),up(q,base+eave),b,a],side<0?'#505458':'#626469',litSurface.glazedTile);
    wall(batch,...(side<0?[p,q]:[q,p]),base+eave-.19,base+eave,'#b4afa4');
  }
  for(const side of [-1,1]){
    const uu=u+side*width/2;
    batch.face([
      up(frame(uu,v+side*depth/2),base+eave),up(frame(uu,v-side*depth/2),base+eave),up(frame(uu,v),peak),
    ],'#a6a29a');
  }
}

function wetEntrance(batch,frame,base,front,frontHalf,eave,tier) {
  const plaster='#e1ddd2', post='#ddd8cd';
  const doorHalf=1.27, back=front-.56;
  const lintel=base+2.62;
  wall(batch,frame(doorHalf,front),frame(-doorHalf,front),lintel,base+eave,plaster);
  wall(batch,frame(doorHalf,back),frame(-doorHalf,back),base,lintel,'#363734');
  for(const side of [-1,1]){
    const a=frame(side*doorHalf,front), b=frame(side*frontHalf,front);
    wall(batch,...(side<0?[a,b]:[b,a]),base,base+eave,plaster);
    const recess=frame(side*doorHalf,back);
    wall(batch,...(side<0?[recess,a]:[a,recess]),base,lintel,'#665a4d');
    prism(batch,rect(frame,side*3.25,front+.7,.35,.37),base,base+eave,post);
    if(tier===0)continue;
    for(const [low,high,palette] of [[.22,.72,'#78a4a8'],[.72,1.35,'#9fb5a7'],[1.35,1.90,'#e1ac78'],[1.90,2.38,'#b4c9c4']]){
      const a=frame(side*1.35,front+.012),b=frame(side*5.92,front+.012);
      wall(batch,...(side<0?[a,b]:[b,a]),base+low,base+high,palette);
    }
    if(tier===2)for(let i=0;i<6;i++){
      const u=side*(1.55+i*.68),h=.39+(i%3)*.17;
      const tip=up(frame(u+side*.18,front+.021),base+.29+h);
      batch.face([up(frame(u-.075,front+.02),base+.29),up(frame(u+.095,front+.02),base+.29),tip],'#71845a');
    }
  }
  prism(batch,rect(frame,0,front+.045,4.2,.085),lintel+.14,lintel+.62,'#805332');
}

function drawWetland(batch,geo,obstacles,signs,register) {
  const {frame,pieces,footprints,walk,walkWidth,spur,spurWidth}=wetExhibition;
  const [main,wing]=pieces, tier=landmarkTier(batch);
  const base=Math.max(...footprints.flat().map(p=>groundY(geo,...p)))+.17;
  const front=main.depth/2-1.08, side=main.width/2-.42;
  const plaster='#d8d5ca';
  foundation(batch,geo,footprints[0],base,'#9d9688','#b7aea0');
  foundation(batch,geo,footprints[1],base,'#9d9688','#b7aea0');
  const rear=-main.depth/2+.38;
  wall(batch,frame(-side,rear),frame(side,rear),base,base+main.eave,plaster);
  for(const s of [-1,1]){
    const a=frame(s*side,rear),b=frame(s*side,front);
    wall(batch,...(s<0?[b,a]:[a,b]),base,base+main.eave,plaster);
  }
  wetEntrance(batch,frame,base,front,side,main.eave,tier);
  prism(batch,rect(frame,wing.u,wing.v,wing.width-.35,wing.depth-.57),base,base+wing.eave,plaster);
  for(const piece of pieces)gable(batch,frame,piece,base);
  approach(batch,geo,walk,walkWidth,'#85827a',litSurface.stone,{join:['corner-23',false]});
  approach(batch,geo,spur,spurWidth,'#b2a898',litSurface.stone,{threshold:base+.01});
  if(register){
    obstacles.add(rect(frame,0,(rear+front)/2,side*2,front-rear),base+main.eave+main.rise);
    obstacles.add(footprints[1],base+wing.eave+wing.rise);
    signs.push({label:'厦门园林博览苑湿地科普馆',a:frame(-1.96,front+.095),b:frame(1.96,front+.095),
      y:base+2.81,height:.36,ink:'#e3bf75'});
  }
}

export function buildExpoExhibitions(batch,geo,obstacles,signs,selected) {
  if (!selected || selected.has(goldExhibition.id)) drawLandmarkPart(batch,goldExhibition.name,(part,register)=>drawJinbei(part,geo,obstacles,register),1.12);
  if (!selected || selected.has(wetExhibition.id)) drawLandmarkPart(batch,wetExhibition.name,(part,register)=>drawWetland(part,geo,obstacles,signs,register),1.13);
}
