import { ShapeUtils, Vector2 } from 'three';
import { cylinder, litSurface } from '../../scenery-mesh.js';
import { ribbon } from '../../measured-path.js';
import { trailProfile } from '../linhai/scenery.js';
import { buildWetlandBoardwalks } from './wetland-boardwalks.js';
import { wetland, wetlandCrossing, wetlandSlowRoute, wetlandMainBank, onWetlandIslet, hubian, hubianPaths, hubianEntry } from './layout.js';

const ground = (geo,x,z)=>Math.max(geo.roadTerrainAt(x,z),geo.heightAt(x,z));
const sea = .12;
const crossingWidth=3.6;
const position=(row,offset,lift=0)=>[row.x+row.rx*offset,row.y+lift,row.z+row.rz*offset];

export function crossingProfile(geo) {
  const route=wetlandCrossing;
  const rows=route.sections(2.6);
  const west=rows[0], east=rows.at(-1);
  const westHeight=geo.roadTerrainAt(west.x,west.z)+.39;
  const eastHeight=ground(geo,east.x,east.z)+.24;
  for(const row of rows){
    const nearLanding=Math.min(1,row.s/29,(route.length-row.s)/29);
    const ramp=westHeight+(eastHeight-westHeight)*row.s/route.length;
    const high=Math.max(...[-crossingWidth/2,0,crossingWidth/2].map(side=>
      ground(geo,row.x+row.rx*side,row.z+row.rz*side)));
    row.y=Math.max(ramp*(1-nearLanding)+2.52*nearLanding,high+.24,sea+1.05);
  }
  return {rows,width:crossingWidth};
}

function railSegment(batch,a,b,side,height,color) {
  const lo=side-.035,hi=side+.035,base=height-.07;
  batch.face([position(b,lo,base),position(a,lo,base),position(a,lo,height),position(b,lo,height)],color);
  batch.face([position(a,hi,base),position(b,hi,base),position(b,hi,height),position(a,hi,height)],color);
  batch.top([position(a,lo,height),position(a,hi,height),position(b,hi,height),position(b,lo,height)],color);
}

function crossBay(batch,geo) {
  const {rows,width}=crossingProfile(geo), half=width/2;
  let rail=0,pier=5;
  const wood=['#b0a08a','#b4a28b','#aa9a85'];
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    batch.top([position(a,-half),position(a,half),position(b,half),position(b,-half)],wood[i%wood.length]);
    if(i%2===0)batch.top([position(b,-half,.012),position(b,half,.012),
      position({...b,x:b.x+(a.x-b.x)*.012,z:b.z+(a.z-b.z)*.012},half,.012),
      position({...b,x:b.x+(a.x-b.x)*.012,z:b.z+(a.z-b.z)*.012},-half,.012)],'#847663');
    batch.face([position(a,half,-.36),position(a,-half,-.36),position(b,-half,-.36),position(b,half,-.36)],'#7d7d71');
    for(const side of [-half,half]){
      const fascia=[position(a,side),position(b,side),position(b,side,-.36),position(a,side,-.36)];
      batch.face(side<0?fascia:fascia.toReversed(),'#958a7a');
      if(b.s<7 || b.s>rows.at(-1).s-12)continue;
      railSegment(batch,a,b,side,.94,'#b3a89a');
      railSegment(batch,a,b,side,.52,'#a69d8e');
      if(b.s>=rail){
        const [x,y,z]=position(b,side);
        cylinder(batch,x,z,y-.04,y+.95,.075,.071,'#a59887',5);
      }
    }
    if(b.s>=rail)rail=b.s+2.7;
    if(b.s>=pier&&geo.coastDistance(b.x,b.z)<-2){
      for(const side of [-half*.6,half*.6]){
        const [x,y,z]=position(b,side);
        cylinder(batch,x,z,Math.min(-.8,geo.roadTerrainAt(x,z))-.4,y-.24,.19,.18,'#898b7c',6);
      }
      pier=b.s+11.5;
    }
  }
}

function wetlandPath(batch,geo) {
  const rows=wetlandMainBank.sections(2.4), half=wetland.slowWidth/2;
  const at=([x,z])=>rows.findIndex(row=>Math.hypot(row.x-x,row.z-z)<.01);
  const from=at(wetland.slowRoute[0]),to=at(wetland.slowRoute.at(-1));
  const blue=rows.slice(from,to+1);
  const height=(x,z)=>ground(geo,x,z)+.24;
  ribbon(batch,rows.slice(0,from+1),-half,half,height,'#bbaf96',litSurface.stone);
  ribbon(batch,blue,-half,half,height,'#6685a0');
  ribbon(batch,rows.slice(to),-half,half,height,'#bbaf96',litSurface.stone);
  for(const side of [-half+.14,half-.14]){
    ribbon(batch,blue,side-.045,side+.045,(x,z)=>height(x,z)+.014,'#e8e1cc');
  }
}

const islandCrowns=[
  [4696,-4839,6.3],[4705,-4835,8.0],[4714,-4825,7.7],[4719,-4839,7.6],
  [4726,-4823,6.9],[4731,-4842,9.1],[4737,-4828,7.6],[4745,-4841,6.4],
  [4741,-4854,7.2],[4750,-4862,7.8],[4760,-4849,6.5],[4758,-4878,6.9],
  [4771,-4869,6.4],[4741,-4876,7.6],[4750,-4870,7.0],[4768,-4859,6.2],
];

export function buildWetlandWaterfront(batch,geo,plantings) {
  crossBay(batch,geo);
  wetlandPath(batch,geo);
  buildWetlandBoardwalks(batch,geo);
  for(const [x,z,height] of islandCrowns){
    if(onWetlandIslet(x,z))plantings.push([x,ground(geo,x,z),z,height,Math.abs(Math.floor(x+z))%4,.54]);
  }
}

export function hubianProfile(geo) {
  const shared=trailProfile(geo).find(track=>track.source==='1231732572');
  const entrance=shared.rows.find(row=>Math.hypot(row.x-hubianEntry[0],row.z-hubianEntry[1])<.02);
  const joints=new Map();
  const paths=hubianPaths.map(track=>{
    const rows=track.line.sections(2.25);
    for(const row of rows){
      const {x,z,rx,rz}=row, half=track.width/2;
      row.y=Math.max(ground(geo,x,z),ground(geo,x+rx*half,z+rz*half),ground(geo,x-rx*half,z-rz*half))+.3;
    }
    if(track.id==='entry'){
      const adjust=entrance.y-rows[0].y;
      for(const row of rows)row.y+=adjust*Math.max(0,1-row.s/16);
    }
    for(const row of rows){
      const key=row.x.toFixed(1)+','+row.z.toFixed(1);
      if(!joints.has(key))joints.set(key,[]);
      joints.get(key).push(row);
    }
    return {...track,rows};
  });
  for(const group of joints.values()){
    if(group.length<2)continue;
    const height=Math.max(...group.map(row=>row.y));
    for(const row of group)row.y=height;
  }
  return paths;
}

function parkCourt(batch,geo) {
  const outline=hubian.court;
  const top=p=>[p[0],ground(geo,...p)+.267,p[1]];
  const midpoint=(a,b)=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
  function triangle(a,b,c,depth){
    if(!depth){batch.top([top(a),top(b),top(c)],'#c4baaa',litSurface.stone);return;}
    const u=midpoint(a,b),v=midpoint(b,c),w=midpoint(a,c);
    triangle(a,u,w,depth-1);triangle(u,b,v,depth-1);triangle(w,v,c,depth-1);triangle(u,v,w,depth-1);
  }
  for(const [a,b,c] of ShapeUtils.triangulateShape(outline.map(p=>new Vector2(...p)),[]))
    triangle(outline[a],outline[b],outline[c],3);
}

export function buildHubianWaterfront(batch,geo) {
  parkCourt(batch,geo);
  for(const {id,rows,width} of hubianProfile(geo)){
    const half=width/2;
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i];
      batch.top([position(a,-half),position(a,half),position(b,half),position(b,-half)],'#96958e');
      for(const side of [-half,half]){
        const inner=side-Math.sign(side)*.12;
        batch.top([position(a,side,.012),position(a,inner,.012),position(b,inner,.012),position(b,side,.012)],'#c2b9a9');
        const skirt=row=>{
          const [x,,z]=position(row,side);
          return [x,ground(geo,x,z)-.04,z];
        };
        const face=[position(a,side),position(b,side),skirt(b),skirt(a)];
        batch.face(side<0?face:face.toReversed(),'#a5a094');
      }
    }
    // The public promenade is outside the reservoir boundary fence.
    if(id==='bank'){
      let post=17;
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i];
        if(a.s<15 || b.s>rows.at(-1).s-10)continue;
        const side=1.56;
        const onBank=row=>{
          const [x,,z]=position(row,side);
          return {...row,y:ground(geo,x,z)+.04};
        };
        railSegment(batch,onBank(a),onBank(b),side,1.07,'#687269');
        railSegment(batch,onBank(a),onBank(b),side,.23,'#687269');
        if(b.s>=post){
          const [x,y,z]=position(onBank(b),side);
          cylinder(batch,x,z,y-.13,y+1.08,.055,.055,'#73796c',4);
          post=b.s+2.4;
        }
      }
    }
  }
}
