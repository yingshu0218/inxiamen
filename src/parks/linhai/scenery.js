import {isShangliLawn} from '../south/shangli-layout.js';
import { cylinder, litSurface, prism } from '../../scenery-mesh.js';
import { pathTube } from '../../landmark-haicang.js';
import { drawLandmarkPart } from '../../landmark-detail.js';
import { drawLinhaiStructures, onRoad } from './structures.js';
import { guanhuMinimumDeckHeight, yunhaiBridges } from '../yunhai/bridges.js';
import { tracks, survey, nearTrail, canopyPatch, inTerrace, watchTower, coastLanding, existingGround } from './layout.js';
import crowns from './crowns.json' with {type:'json'};

const steel='#a7aaa7', rail='#d7d4c9';
const nodeKey=(x,z)=>Math.round(x*10)+','+Math.round(z*10);
const widthOf=k=>k==='crest'?3.15:k==='park'?2.8:k==='spiral'?2.1:k==='stairs'?1.9:3.2;
const stationKey=nodeKey(...coastLanding);
const profiles=new WeakMap();
const guanhu=yunhaiBridges.guanhu;

// Each piece samples the displayed terrain. Shared vertices take the same level,
// including where a side branch meets an interior point on the main alignment.
export function trailProfile(geo) {
  const cached=profiles.get(geo);
  if(cached)return cached;
  const terrain=(x,z)=>Math.max(geo.heightAt(x,z),geo.roadTerrainAt(x,z));
  const crest=tracks.find(w=>w.kind==='crest');
  const crestY=Math.max(...crest.points.map(p=>terrain(...p)))+.45;
  const bottom=terrain(311,4264.5)+2.1, top=bottom+19;
  const groundNodes=new Set([stationKey,nodeKey(2650.3,-1514.2)]);
  for(const w of tracks)if(w.kind==='path'||w.kind==='park')for(const p of w.points)groundNodes.add(nodeKey(...p));
  const joints=new Map();
  const paths=tracks.map(w=>{
    const width=widthOf(w.kind);
    const sharedCrossing=w.source===guanhu.way;
    const rows=w.path.sections(w.kind==='stairs'?.34:sharedCrossing?1.5:w.kind==='park'||w.kind==='path'?2.8:6);
    if(w.kind==='stairs')return {...w,rows,width};
    for(const r of rows){
      if(sharedCrossing){
        const distance=Math.max(0,guanhu.main[0]-r.s,r.s-guanhu.main[1]);
        const widen=1+Math.max(0,1-distance/15)*(guanhu.width/width-1);
        r.rx*=widen;
        r.rz*=widen;
      }
      const k=nodeKey(r.x,r.z),hx=r.rx*width/2,hz=r.rz*width/2;
      const ground=Math.max(terrain(r.x,r.z),terrain(r.x+hx,r.z+hz),terrain(r.x-hx,r.z-hz));
      let y=ground+(existingGround.has(w.source)?.29:.50);
      if(w.kind==='viaduct'){
        const lake=geo.waterAt(r.x,r.z);
        let lift=lake?2.35:r.z<0?6.2:4.3;
        // Transition from a girder to the ground at the mapped abutment.
        for(const [p,d] of [[w.points[0],r.s],[w.points.at(-1),w.path.length-r.s]]){
          if(groundNodes.has(nodeKey(...p)))lift=Math.min(lift,.50+d*.10);
        }
        if (r.s>12 && w.path.length-r.s>12 && onRoad(r.x,r.z)) lift=Math.max(lift,5.6);
        y=ground+lift;
        // Keep a tolerance for lateral road profile and the cable radius in the rendered mesh.
        if(sharedCrossing)y=Math.max(y,guanhuMinimumDeckHeight(geo,r)+.32);
      }
      if(w.kind==='crest')y=crestY;
      if(w.kind==='spiral')y=bottom+(top-bottom)*r.s/w.path.length;
      if(k===stationKey)y=terrain(...coastLanding)+.18;
      r.y=y;
      const shared=joints.get(k);
      if(shared)shared.push(r);else joints.set(k,[r]);
    }
    return {...w,rows,width};
  });
  const joins=[...joints.values()].filter(a=>a.length>1);
  function join(){
    for(const group of joins){
      const y=Math.max(...group.map(r=>r.y));
      for(const r of group)r.y=y;
    }
  }
  // Raise adjacent deck stations over local high ground; do not cut the mountain.
  // The same relaxation eases a park path onto the level stone crest.
  for(let pass=0;pass<4;pass++){
    join();
    for(const w of paths){
      if(w.kind==='spiral'||w.kind==='crest'||w.kind==='stairs')continue;
      const slope=w.kind==='viaduct'?.12:.45,rows=w.rows;
      for(let i=1;i<rows.length;i++)rows[i].y=Math.max(rows[i].y,rows[i-1].y-slope*(rows[i].s-rows[i-1].s));
      for(let i=rows.length-1;i>0;i--)rows[i-1].y=Math.max(rows[i-1].y,rows[i].y-slope*(rows[i].s-rows[i-1].s));
    }
  }
  join();
  const crestRows=paths.find(w=>w.kind==='crest').rows;
  const crestLevel=Math.max(...crestRows.map(r=>r.y));
  for(const r of crestRows)r.y=crestLevel;
  join();
  // The ring decks are level. Let the short spur carry the grade back to
  // the already joined shore route; both rings close on the penultimate point.
  for(const id of ['1231732651','1231732604']){
    const w=paths.find(p=>p.source===id);
    const close=w.rows.findLastIndex(r=>nodeKey(r.x,r.z)===nodeKey(...w.points[0]));
    const ring=w.rows.slice(0,close+1), last=w.rows.at(-1);
    const level=Math.max(...ring.map(r=>r.y)), end=ring.at(-1).s;
    for(const r of w.rows){
      if(r.s<=end)r.y=level;
      else r.y=level+(last.y-level)*(r.s-end)/(last.s-end);
    }
  }
  // Match the ground height and +0.18 m landing of XM-012's two footways.
  const end=paths.find(w=>w.source==='1236365801');
  const landing=terrain(...coastLanding)+.18;
  const offset=end.rows[0].y-landing;
  for(const r of end.rows)r.y-=offset*Math.max(0,1-r.s/28);
  for(const stair of paths.filter(w=>w.kind==='stairs')){
    const host=paths.find(w=>w.source===stair.anchor);
    const head=stair.points.at(stair.joinEnd), base=stair.points.at(stair.joinEnd===0?-1:0);
    const top=host.rows.find(r=>nodeKey(r.x,r.z)===nodeKey(...head)).y;
    const ground=terrain(...base)+.26;
    for(const r of stair.rows){
      const t=stair.joinEnd===0?1-r.s/stair.path.length:r.s/stair.path.length;
      const left=terrain(r.x-r.rx*stair.width/2,r.z-r.rz*stair.width/2);
      const right=terrain(r.x+r.rx*stair.width/2,r.z+r.rz*stair.width/2);
      r.y=Math.max(ground+(top-ground)*t,Math.max(left,right,terrain(r.x,r.z))+.22);
    }
    stair.rows.at(stair.joinEnd).y=top;
  }
  profiles.set(geo,paths);
  return paths;
}

const corner=(p,d,h=0)=>[p.x+p.rx*d,p.y+h,p.z+p.rz*d];
// April 2026 acceptance photo shows semicircular openings, a projecting coping
// and a narrow cornice just below the crest on the upstream face.
function damParapet(batch,level){
  const stone='#bdb8ae', cap='#cbc4b9',outline=survey.damFootprint;
  for(let i=1;i<outline.length;i++){
    if(i===6)continue; // Open ends of the walk
    const [x,z]=outline[i-1],[ex,ez]=outline[i];
    const length=Math.hypot(ex-x,ez-z),count=Math.ceil(length/2.05);
    const nx=(ez-z)/length,nz=(x-ex)/length;
    const at=(t,h,d)=>[x+(ex-x)*t+d*nx,level+h,z+(ez-z)*t+d*nz];
    for(let j=0;j<count;j++){
      const a=j/count,b=(j+1)/count;
      const ledge=(bottom,top,width,tone)=>{
        for(const d of [-width,width])batch.face([at(a,bottom,d),at(b,bottom,d),at(b,top,d),at(a,top,d)],tone);
        batch.top([at(a,top,-width),at(b,top,-width),at(b,top,width),at(a,top,width)],tone);
      };
      ledge(-.12,.18,.16,stone);
      ledge(.98,1.14,.23,cap);
      if(i<=5)ledge(-.75,-.53,.24,cap);
      for(let k=0;k<10;k++){
        const soffit=k=>{
          const u=(k-5)/3.9;
          return Math.abs(u)>1?.16:.25+.57*Math.sqrt(1-u*u);
        };
        const left=a+(b-a)*k/10,right=a+(b-a)*(k+1)/10;
        for(const d of [-.13,.13])batch.face([at(left,soffit(k),d),at(right,soffit(k+1),d),at(right,1,d),at(left,1,d)],stone);
        batch.face([at(left,soffit(k),-.13),at(left,soffit(k),.13),at(right,soffit(k+1),.13),at(right,soffit(k+1),-.13)],stone);
      }
    }
  }
}
function landmarks(batch,geo,paths){
  const shade='#dfdfd5';
  drawLandmarkPart(batch,'五缘湾观海亭',batch=>{
    const start=paths.find(w=>w.source==='348206548').rows[0];
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,x=start.x+7*Math.cos(a),z=start.z+7*Math.sin(a);
      cylinder(batch,x,z,geo.roadTerrainAt(x,z)-.2,start.y+4.3,.18,.16,steel,6);
    }
    cylinder(batch,start.x,start.z,start.y+4.2,start.y+4.65,10.5,10.5,shade,32);
    const skylights=['#9cbaa4','#91afc2','#c6b17c','#96b4ae','#afa2b2','#91adbc'];
    for(let i=0;i<skylights.length;i++){
      const a=i*Math.PI/3;
      cylinder(batch,start.x+5.65*Math.cos(a),start.z+5.65*Math.sin(a),start.y+4.65,start.y+4.69,1.08,1.08,skylights[i],12);
    }
  },2.2);
  drawLandmarkPart(batch,'莲湖台与侯卿观湖',batch=>{
    // The two lake lookouts stand on separate spurs. Lianhu has an upper
    // observation floor and the Y-shaped pedestrian bridge below its disc roof.
    const lakeLookout=paths.find(w=>w.source==='1231732566').rows.at(-1);
    const lotus=paths.find(w=>w.source==='1231732571').rows[0];
    for(const [x,z,lower,radius,upper] of [
      [lakeLookout.x,lakeLookout.z,lakeLookout.y,4.8,lakeLookout.y],
      [2512,-1365,lotus.y,7.5,geo.roadTerrainAt(2512,-1365)+13.6],
    ]){
      cylinder(batch,x,z,geo.roadTerrainAt(x,z)-.25,upper+3.15,1.5,1.55,'#acaeaa',16);
      cylinder(batch,x,z,lower-.42,lower,radius,radius,rail,32);
      if(upper>lower+.5)cylinder(batch,x,z,upper-.4,upper,radius,radius,rail,32);
      cylinder(batch,x,z,upper+3.05,upper+3.55,radius*.88,radius,'#d8d7cb',32);
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
        const on=(t,h)=>[x+radius*Math.cos(t),h,z+radius*Math.sin(t)];
        batch.face([on(a,upper+.88),on(b,upper+.88),on(b,upper+1.02),on(a,upper+1.02)],rail);
        const [px,,pz]=on(a,upper);
        cylinder(batch,px,pz,upper,upper+1.02,.06,.06,rail,4);
      }
    }
  },2.4);
  drawLandmarkPart(batch,'梅海花台梯田',batch=>{
    // Narrow, curving cultivated rows visible on the terrace beside the switchback.
    for(let band=0;band<6;band++){
      for(let x=439;x<476;x+=2){
        const row=x=>3590+band*3.1-.51*(x-439)+.008*(x-456)**2;
        if(!inTerrace(x+1,row(x+1)+.6))continue;
        const edge=(x,d,h)=>[x,geo.roadTerrainAt(x,row(x)+d)+h,row(x)+d];
        batch.top([edge(x,0,.32),edge(x,1.25,.34),edge(x+2,1.25,.34),edge(x+2,0,.32)],band%2?'#817b59':'#7c805b');
        batch.face([edge(x,1.25,.34),edge(x,1.25,0),edge(x+2,1.25,0),edge(x+2,1.25,.34)],'#9d8d77');
      }
    }
  },1.8);
  drawLandmarkPart(batch,'东山环廊屋盖',batch=>{
    const gallery=paths.find(w=>w.source==='1231732651');
    const close=gallery.rows.findLastIndex(r=>nodeKey(r.x,r.z)===nodeKey(...gallery.points[0]));
    let nextColumn=0;
    for(let i=1;i<=close;i++){
      const a=gallery.rows[i-1],b=gallery.rows[i],hw=1.15;
      batch.top([corner(a,-hw,3.1),corner(a,hw,3.1),corner(b,hw,3.1),corner(b,-hw,3.1)],shade);
      for(const side of [-hw,hw]){
        batch.face([corner(a,side,2.93),corner(a,side,3.1),corner(b,side,3.1),corner(b,side,2.93)],rail);
        if(b.s>=nextColumn){
          const [x,y,z]=corner(b,side);
          cylinder(batch,x,z,y,y+3.1,.1,.1,steel,5);
        }
      }
      if(b.s>=nextColumn)nextColumn=b.s+5;
    }
  },2.3);
  drawLandmarkPart(batch,'万石苍海塔心与支臂',batch=>{
    const helix=paths.find(w=>w.kind==='spiral'),top=helix.rows.at(-1).y;
    const [x,z]=watchTower;
    cylinder(batch,x,z,geo.roadTerrainAt(x,z)-1,top+2.65,1.85,1.85,'#b7c1bc',20);
    cylinder(batch,x,z,top+2.65,top+3.1,2,1.2,'#e6e7db',20);
    // Radial arms connect the expanding ramp to its lift core.
    for(let i=7;i<helix.rows.length;i+=9){
      const p=helix.rows[i];
      pathTube(batch,[[x,p.y-1.05,z],[p.x,p.y-.36,p.z]],.22,steel,5);
    }
  },2.5);
  drawLandmarkPart(batch,'盼归塔斜塔与索',batch=>{
    const ring=paths.find(w=>w.source==='1231732604');
    const platform=ring.rows[0].y;
    const mastBase=[700.3,geo.roadTerrainAt(700.3,5970.5)-.35,5970.5];
    const tip=[706.0,platform+14,5977.0];
    pathTube(batch,[mastBase,tip],t=>1.5*(1-t)+.14,'#f0ecd9',10);
    for(let i=0;i<11;i+=2){
      const [px,pz]=ring.points[i];
      pathTube(batch,[tip,[px,platform+.2,pz]],.07,'#d7d6cd',4);
    }
  },2.6);
  drawLandmarkPart(batch,'上李水库坝体',batch=>{
    const crest=paths.find(w=>w.kind==='crest'),level=crest.rows[0].y;
    const pool=geo.waterAt(-162,3712).h;
    prism(batch,survey.damFootprint,pool-5,level-.08,'#9f9488','#b1a79b',litSurface.graniteFacing);
    damParapet(batch,level);
    // The reservoir face carries a damp band close to the game's normal pool.
    for(let i=1;i<=5;i++){
      const a=survey.damFootprint[i-1],b=survey.damFootprint[i];
      const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
      const face=(p,y)=>[p[0]+.08*dz/d,y,p[1]-.08*dx/d];
      batch.face([face(a,pool-.1),face(b,pool-.1),face(b,pool+.55),face(a,pool+.55)],'#807c6d');
    }
  },2.4);
}
export function buildLinhai(batch,geo,lamps,obstacles,signs,plantings){
  const paths=trailProfile(geo);
  drawLinhaiStructures(batch,geo,paths);
  landmarks(batch,geo,paths);
  for(const [x,z,h] of crowns){
    if(!canopyPatch(x,z)||isShangliLawn(x,z)||nearTrail(x,z,6.2)||geo.waterAt(x,z)||obstacles.heightAt(x,z)>geo.heightAt(x,z)+2)continue;
    plantings.push([x,geo.roadTerrainAt(x,z),z,h,(Math.abs(x+z)%4),.38+((x*x+z*z)%11)*.015]);
  }
}
