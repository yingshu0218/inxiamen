import plan from './gulangyu-museums.json' with {type:'json'};
import { groundY, inRing, prism } from './scenery-mesh.js';
import { foundation, localFrame, paveFootprint, rect, up } from './landmark-forms.js';

export const museumFootprints=[plan.organBuilding,...plan.palaceBuildings];
export const museumBuildingReserved=(x,z)=>(
  ((x>-6410&&x<-6320&&z>2855&&z<2921)||(x>-6213&&x<-6163&&z>3195&&z<3234)) &&
  museumFootprints.some(({ring})=>inRing(x,z,ring))
);
const bearing=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const granite='#9b9180', mortar='#d6cdb9', white='#e6dfcc';

function opening(batch,xy,u,v,y,w,h,tint) {
  batch.face([up(xy(u-w/2,v),y),up(xy(u-w/2,v),y+h),
    up(xy(u+w/2,v),y+h),up(xy(u+w/2,v),y)],tint,0);
}

function arcade(batch,xy,w,base,level,rows) {
  const bay=w/rows;
  for(let i=0;i<rows;i++){
    const u=(i+.5)*bay;
    const floor=base+level, radius=bay*.39, spring=floor+1.79, top=spring+radius+.33;
    opening(batch,xy,u,1.42,floor,bay*.83,top-floor,'#3f3934');
    for(let j=0;j<8;j++){
      const sector=(i,r)=>{
        const angle=i*Math.PI/8;
        return up(xy(u+r*Math.cos(angle),.10),spring+r*Math.sin(angle));
      };
      const a=sector(j,radius+.18), b=sector(j+1,radius+.18);
      batch.face([sector(j,radius),a,b,sector(j+1,radius)],white,13);
      batch.face([a,[a[0],top,a[2]],[b[0],top,b[2]],b],'#c9bdab',13);
    }
    prism(batch,rect(xy,i*bay,.22,.38,.44),floor,top,white,mortar,13);
    opening(batch,xy,u,.10,top-.18,bay,.20,white);
  }
  prism(batch,rect(xy,w,.22,.38,.44),base+level,base+level+1.79+bay*.39+.33,white,mortar,13);
}

function palace(batch,geo,obstacles,signs) {
  for(const [i,{ring}] of plan.palaceBuildings.entries()){
    const low=Math.min(...ring.map(p=>groundY(geo,...p)));
    const grade=Math.max(low+.45,Math.max(...ring.map(p=>groundY(geo,...p)))-1.9);
    const [a,b]=[ring[1],ring[2]], angle=bearing(a,b);
    const facade=localFrame(a,angle);
    const w=length(a,b), gallery=i!==1, levels=i===0?2:1, eave=grade+(i===0?8.2:i===1?4.65:7.3);
    foundation(batch,geo,ring,grade,granite,mortar);
    const body=gallery?ring.map(p=>{
      if(p!==a&&p!==b)return p;
      return [p[0]-Math.sin(angle)*1.65,p[1]+Math.cos(angle)*1.65];
    }):ring;
    prism(batch,body,grade,eave,i===0?'#d7cdb7':'#d0c0a9','#a76550',14,.24,2.4,16);
    if(gallery){
      for(let j=0;j<levels;j++)arcade(batch,facade,w,grade,3.55*j,i===0?5:3);
      prism(batch,rect(facade,w*.5,.78,w,1.55),eave-.44,eave-.18,mortar,white,13);
    }
    obstacles.add(ring,eave+2.4);
  }
  // The mapped footway starts on Yanping Road. Keep its existing paving
  // between the two wings of the entrance wall.
  const [street,inside]=plan.palaceDoor, frame=localFrame(street,bearing(street,inside));
  for(const [u,w] of [[-5.5,6.6],[5.5,6.6]]){
    const wall=rect(frame,4,u,.35,w), [x,z]=frame(4,u),ground=groundY(geo,x,z);
    prism(batch,wall,ground-1.6,ground+2.28,'#9b5042','#b18971',13);
    obstacles.add(wall,ground+2.28);
  }
  const front=frame(3.81,5.5);
  signs.push({label:'鼓浪屿故宫文物馆',a:frame(3.81,8.35),b:frame(3.81,2.65),
    y:groundY(geo,...front)+1.21,height:.58,ink:'#e6c997'});
}

function organCentre(batch,geo,obstacles,signs) {
  const ring=plan.organBuilding.ring;
  const door=plan.organPath.at(-1), south=ring[2], north=ring[1];
  const facade=localFrame(door,bearing(north,south));
  const grade=groundY(geo,...door)+.18, wall='#a79479';
  const low=Math.min(...ring.map(p=>groundY(geo,...p)))-.15;
  // The short street end exposes masonry fins around a glazed entrance.
  // Long shallow roof strips rise into the slope behind that front.
  for(const [u,width,top] of [[-7.18,3.15,7.2],[-3.72,3.77,10.05],[-.2,3.27,10.05],[3.25,3.63,9.3],[6.71,3.29,6.4]]){
    const footprint=rect(facade,u,19.65,width,39.3);
    const eave=grade+top;
    prism(batch,footprint,low,eave,wall,'#606d4c',13,.30);
    for(const edge of [u-width/2+.18,u+width/2-.18]){
      const parapet=rect(facade,edge,19.65,.35,39.3);
      prism(batch,parapet,eave,eave+.42,mortar,mortar,13);
      prism(batch,rect(facade,edge,.54,.42,1.08),grade,eave+.42,'#a69882',mortar,13);
    }
    if(u!==-.2&&Math.abs(u)<5)opening(batch,facade,u,-.015,grade+2.0,.95,Math.min(top-3,5.8),'#485355');
    obstacles.add(footprint,eave+.42);
  }
  opening(batch,facade,-.20,-.018,grade,3.15,8.74,'#3b555a');
  for(const u of [-1.22,-.2,.82])
    prism(batch,rect(facade,u,-.04,.075,.08),grade,grade+8.74,'#9ca8a3',white);
  for(const y of [grade+2.8,grade+5.8])
    prism(batch,rect(facade,-.2,-.048,3.15,.095),y,y+.08,'#9ca8a3',white);
  prism(batch,rect(facade,-.2,-.65,3.4,1.4),grade+2.74,grade+2.85,'#535b57','#839694');
  // Lettering runs left to right as seen from the street side of the facade.
  signs.push({label:'鼓浪屿管风琴艺术中心',a:facade(7.25,-.018),b:facade(1.7,-.018),
    y:grade+1.23,height:.49,ink:'#483c2e'});
}

export function buildIslandMuseums(batch,geo,obstacles,signs) {
  palace(batch,geo,obstacles,signs);
  organCentre(batch,geo,obstacles,signs);
}

export const filmStairFoot=[-6215.8,3066.3];
const [filmCourtX,filmCourtZ]=filmStairFoot;
const filmCourt=[[filmCourtX-2.9,filmCourtZ-2.9],[filmCourtX+5.9,filmCourtZ-2.8],
  [-6198.4,3080.3],[-6202.2,3083.5],[filmCourtX-3.1,filmCourtZ+2.9]];
const filmCourtHeight=(geo,x,z)=>groundY(geo,x,z)+.13;

const filmStairResolvers=new WeakMap();
export function registerFilmStair(geo,top,width,tread,landing,landingHeight) {
  const [x,z]=filmStairFoot;
  const span=length(top,filmStairFoot), ux=(x-top[0])/span, uz=(z-top[1])/span;
  const station=(x,z)=>(x-top[0])*ux+(z-top[1])*uz;
  const offset=(x,z)=>(z-top[1])*ux-(x-top[0])*uz;
  function floorAt(x,z,s){
    // The exact end sections belong to the adjoining slab, as a vertical
    // ray can miss the stair's last triangle on the shared edge.
    const height=s>=-.001 && s<span-.001 ? tread(s/span) : -Infinity;
    const upper=inRing(x-ux*.001,z-uz*.001,landing)?landingHeight:-Infinity;
    const lower=inRing(x,z,filmCourt)?filmCourtHeight(geo,x,z):-Infinity;
    return Math.max(height,upper,lower);
  }
  function moveOnStair(from,to){
    if(from.y!==to.y || Math.abs(from.x-top[0])>span+width || Math.abs(from.z-top[1])>span+width)return;
    const dx=to.x-from.x,dz=to.z-from.z;
    const along=dx*ux+dz*uz, across=dz*ux-dx*uz;
    if(Math.abs(along)<=2*Math.abs(across))return;
    const first=station(from.x,from.z), last=first+along;
    if(Math.min(first,last)>span || Math.max(first,last)<0 ||
      Math.abs(offset(from.x,from.z))>width/2 || Math.abs(offset(to.x,to.z))>width/2)return;
    const base=floorAt(from.x,from.z,first), next=floorAt(to.x,to.z,last);
    if(!Number.isFinite(base)||!Number.isFinite(next))return;
    const clearance=from.y-base;
    if(clearance<-.01 || clearance>2.2)return;
    return {x:to.x,y:Math.max(next,geo.heightAt(to.x,to.z))+Math.max(.45,clearance),z:to.z};
  }
  if(!filmStairResolvers.has(geo)){
    const previous=geo.resolveFreeCameraStep;
    geo.resolveFreeCameraStep=(from,to)=>filmStairResolvers.get(geo)(from,to)??previous?.(from,to);
  }
  filmStairResolvers.set(geo,moveOnStair);
}

export function buildFilmForecourt(batch,geo,obstacles,signs) {
  paveFootprint(batch,filmCourt,(x,z)=>filmCourtHeight(geo,x,z),'#bdb4a4',4,13);
  // The opening photograph identifies a standing record beside the
  // stair plaza. Its exact position and scale are estimated from the photo.
  const disc=localFrame([-6208.2,3070],1.28);
  const base=groundY(geo,...disc(0,0))+.16;
  const plinth=rect(disc,0,0,3.8,1.35);
  prism(batch,plinth,base-.17,base+.24,'#59493e','#795d46',13);
  const face=(angle,r,v)=>up(disc(Math.cos(angle)*r,v),base+1.91+Math.sin(angle)*r);
  for(let i=0;i<32;i++){
    const a=2*Math.PI*i/32, b=2*Math.PI*(i+1)/32;
    batch.face([face(a,1.71,-.25),face(a,1.71,.25),face(b,1.71,.25),face(b,1.71,-.25)],'#201f20');
    for(const side of [-1,1]){
      const v=side*.25;
      for(const [inner,outer,tint] of [[0,.78,'#694631'],[.78,1.19,'#2a2524'],[1.19,1.49,'#272426'],[1.49,1.71,'#242123']]){
        batch.face([face(a,inner,v),face(a,outer,v),face(b,outer,v),face(b,inner,v)],tint);
      }
    }
  }
  obstacles.add(plinth,base+3.62);
  signs.push({label:'中国电影音乐馆',a:disc(.64,-.255),b:disc(-.64,-.255),y:base+1.72,height:.27,ink:'#e9d8b7'});
}
