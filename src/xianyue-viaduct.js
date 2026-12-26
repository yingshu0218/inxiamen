import { measuredPath, ribbon } from './measured-path.js';
import { haicangMouth } from './haicang-layout.js';
import { pavementHeightAt } from './road-pavement.js';
import { box, litSurface, MeshBatch } from './scenery-mesh.js';

const rampEnds = new Map([
  [129281183,[true,false]], // Westbound main line to the north frontage
  [129281192,[false,true]], // Eastbound south frontage to the main line
  [474164510,[false,true]], // Lianyue Road frontage to the westbound deck
  [761103015,[false,true]], // Chenggong approach to the eastbound upper deck
]);
const clamp = (n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const mix = (a,b,t)=>a+(b-a)*t;
const smooth = (a,b,v)=>{
  const t=clamp((v-a)/(b-a),0,1);
  return t*t*(3-2*t);
};

// Same longitudinal datum for both carriageways. The eastern part contains a
// real surface section between the Fanghu viaduct and the Jinshan overpass.
function liftAt(x) {
  const west=6.45*(1-smooth(2950,3174,x));
  const upper=6.05*smooth(430,760,x)*(1-smooth(1430,1820,x));
  const east=6.45*smooth(4373,4510,x)*(1-smooth(4685,4800,x));
  return west+upper+east;
}

export function createXianyueDesign(ways) {
  const main=ways.filter(way=>way.name==='仙岳路' && way.kind===5);
  const ids=new Set(main.filter(way=>way.flags&1).map(way=>way.id));
  const profiles=new Map(), interchangeMouths=new Map(), mainJoints=new Map();
  const spans=main.flatMap(way=>way.points.slice(1).map(([endX,endZ],i)=>{
    const [startX,startZ]=way.points[i];
    return {startX,startZ,endX,endZ,lo:Math.min(startX,endX),hi:Math.max(startX,endX)};
  }));
  for(const way of ways){
    if(ids.has(way.id) || rampEnds.has(way.id))profiles.set(way.id,measuredPath(way.points));
    if (!(way.flags&2)) continue;
    for (const [i,node] of way.joins){
      const point=way.points[i===0?1:i-1];
      if (!interchangeMouths.has(node))interchangeMouths.set(node,[]);
      if (point)interchangeMouths.get(node).push(point);
    }
  }
  for(const way of main){
    for(const start of [true,false]) {
      const [,node]=start?way.joins[0]:way.joins.at(-1);
      const [x,z]=start?way.points[0]:way.points.at(-2);
      const [ex,ez]=start?way.points[1]:way.points.at(-1);
      const dx=ex-x,dz=ez-z,length=Math.hypot(dx,dz);
      if(!mainJoints.has(node))mainJoints.set(node,[]);
      if(length>0)mainJoints.get(node).push({start,ux:dx/length,uz:dz/length,width:way.width});
    }
  }
  const sectionFrames=new Map(), widthTransitions=new Map();
  for(const [node,arms] of mainJoints) {
    if(arms.length!==2 || arms[0].start===arms[1].start)continue;
    const [a,b]=arms;
    if(a.ux*b.ux+a.uz*b.uz<.72)continue;
    const dx=a.ux+b.ux,dz=a.uz+b.uz,length=Math.hypot(dx,dz);
    sectionFrames.set(node,{ux:dx/length,uz:dz/length,width:Math.max(a.width,b.width)});
  }
  for(const way of main){
    const start=sectionFrames.get(way.joins[0][1]),end=sectionFrames.get(way.joins.at(-1)[1]);
    if(start || end)widthTransitions.set(way.id,{start,end,length:measuredPath(way.points).length});
  }
  // The original eastbound approach started at the inland seam. The
  // westbound one overshot the landmark. Regrade only their outer spans.
  const ties=new Map();
  for (const way of main) if (way.haicangEnd) {
    const east=way.haicangEnd>0;
    const seam=way.points[1], end=way.points[east ? 0 : way.points.length-1];
    const length=Math.hypot(seam[0]-end[0],seam[1]-end[1]);
    const total=profiles.get(way.id).length;
    ties.set(way.id,{x:seam[0],fraction:s=>clamp((east?s:total-s)/length,0,1)});
  }

  const merges=new Map();
  for(const way of main){
    if(!ids.has(way.id))continue;
    const path=profiles.get(way.id), openings=[];
    for(const [i,node] of way.joins){
      const adjacent=interchangeMouths.get(node);
      if(!adjacent)continue;
      const [x,z]=way.points[i], s=path.nearest(x,z).s;
      const {ux,uz}=path.sample(s);
      for(const [px,pz] of adjacent){
        const side=(pz-z)*ux-(px-x)*uz;
        if(Math.abs(side)>.7)openings.push({s,side:Math.sign(side)});
      }
    }
    merges.set(way.id,openings);
  }

  const cache=new WeakMap();
  function longitudinalGrade(geo) {
    if(cache.has(geo))return cache.get(geo);
    const x0=-4270,step=12;
    const floor=Array.from({length:785},(_,i)=>{
      const x=x0+i*step;
      let y=-Infinity;
      for(const {startX,startZ,endX,endZ,lo,hi} of spans){
        if(x<lo || x>hi || lo===hi)continue;
        const z=mix(startZ,endZ,(x-startX)/(endX-startX));
        for(const lateral of [-4,0,4])y=Math.max(y,geo.roadTerrainAt(x,z+lateral));
      }
      return (Number.isFinite(y)?y:14)+liftAt(x)+.39;
    });
    // Fill small DEM sags without dragging the deck up and down over each cell.
    // Limit gradients to 5.2% on the raised parts, then ease to the ground ties.
    const grade=floor.slice();
    for(let i=1;i<grade.length;i++)grade[i]=Math.max(grade[i],grade[i-1]-.052*step);
    for(let i=grade.length-2;i>=0;i--)grade[i]=Math.max(grade[i],grade[i+1]-.052*step);
    const sample=x=>{
      const at=clamp((x-x0)/step,0,grade.length-1.001),i=Math.floor(at);
      return mix(grade[i],grade[i+1],at-i);
    };
    cache.set(geo,sample);
    return sample;
  }
  function deckHeight(geo,way,s) {
    const path=profiles.get(way.id);
    if(!path)return undefined;
    const grade=longitudinalGrade(geo);
    const approach=ties.get(way.id);
    if (approach && approach.fraction(s)<1) {
      // The street builder adds 26 mm for the asphalt layer. Match the
      // landmark deck itself at its last cross section.
      const {x,z}=haicangMouth;
      const end=Math.max(.75,geo.heightAt(x,z)+.16)-.026;
      return mix(end,grade(approach.x),approach.fraction(s));
    }
    if(ids.has(way.id)) {
      const center=path.sample(s);
      const [first,last]=[way.points[0],way.points.at(-1)];
      const [west,east]=first[0]<last[0]?[first,last]:[last,first];
      function surfaceTie(at,inside) {
        const t=clamp((center.x-at[0])/(inside-at[0]),0,1);
        return mix(geo.roadTerrainAt(...at)+.39,grade(inside),t);
      }
      // Each bridge lands at the height of its own visible carriageway. An
      // elevation tied at the endpoint avoids applying two superimposed tapers.
      if(east[0]>3150 && east[0]<3200 && center.x>2980)return surfaceTie(east,2980);
      if(west[0]>4350 && west[0]<4400 && center.x<4520)return surfaceTie(west,4520);
      if(east[0]>4780 && east[0]<4820 && center.x>4640)return surfaceTie(east,4640);
      return grade(center.x);
    }
    const [raisedStart,raisedEnd]=rampEnds.get(way.id);
    const tie=(at,raised)=>raised?grade(at[0]):geo.roadTerrainAt(...at)+.39;
    const start=tie(way.points[0],raisedStart),end=tie(way.points.at(-1),raisedEnd);
    return mix(start,end,clamp(s/path.length,0,1));
  }
  function barrier(way,s,side) {
    if(rampEnds.has(way.id))return s>11 && s<profiles.get(way.id).length-11;
    return !merges.get(way.id)?.some(open=>open.side===side && Math.abs(open.s-s)<25);
  }
  function width(way,s) {
    const approach=ties.get(way.id);
    if (approach) return mix(haicangMouth.width,way.width,approach.fraction(s));
    const tie=widthTransitions.get(way.id);
    if(!tie)return way.width;
    const allowance=Math.min(42,tie.length/2);
    if(tie.start && s<allowance)return mix(tie.start.width,way.width,smooth(0,allowance,s));
    if(tie.end && s>tie.length-allowance)return mix(way.width,tie.end.width,smooth(tie.length-allowance,tie.length,s));
    return way.width;
  }
  function endFrame(way,isStart,isEnd) {
    if ((isStart && way?.haicangEnd===1) || (isEnd && way?.haicangEnd===-1)) {
      const {ux,uz}=haicangMouth;
      return {ux:ux*way.haicangEnd,uz:uz*way.haicangEnd};
    }
    const tie=widthTransitions.get(way?.id);
    if(isStart)return tie?.start;
    if(isEnd)return tie?.end;
  }
  return {has:way=>profiles.has(way?.id),deckHeight,barrier,width,endFrame};
}

export function xianyueBridgeSection(batch,style,way,a,b,part='all') {
  if (Math.min(a.clearance,b.clearance)<.24) return;
  const down=p=>[p[0],p[1]-.90,p[2]];
  if(part!=='barriers') batch.face([down(a.hi),down(a.lo),down(b.lo),down(b.hi)],'#8e9895');
  if(part==='deck')return;
  for(const [side,key,inside] of [[-1,'lo','a'],[1,'hi','b']]){
    if(!style.barrier(way,(a.station+b.station)/2,side))continue;
    const edge=section=>section[key], inset=section=>section[inside];
    const wall=(section,t,height)=>[
      mix(edge(section)[0],inset(section)[0],t),
      edge(section)[1]+height,
      mix(edge(section)[2],inset(section)[2],t),
    ];
    const outer=[wall(a,0,0),wall(b,0,0),wall(b,.02,1.05),wall(a,.02,1.05)];
    const inner=[wall(b,.83,0),wall(a,.83,0),wall(a,.52,1.05),wall(b,.52,1.05)];
    batch.face(side<0?outer.toReversed():outer,'#9da8a5');
    batch.face(side<0?inner.toReversed():inner,'#b4bcb5');
    batch.top([wall(a,.02,1.05),wall(b,.02,1.05),wall(b,.52,1.05),wall(a,.52,1.05)],'#c6c9bb');
    const [x,z]=b.p;
    // Upgraded barriers at Hubin Middle Road and the SM/Jiahe frontage.
    if (side!==1 || !((x>-3795 && x<-3490) || (x>-690 && x<-300))) continue;
    const glass=[wall(a,.16,1.15),wall(b,.16,1.15),wall(b,.16,2.68),wall(a,.16,2.68)];
    batch.face(glass,'#759192',litSurface.railGlass);
    batch.face(glass.toReversed(),'#759192',litSurface.railGlass);
    const [px,y,pz]=wall(b,.16,1.02);
    box(batch,px,pz,.12,.14,y,y+1.72,'#646f6e','#899696');
  }
}

export function xianyuePier(batch,x,z,bottom,deck,width,heading) {
  const top=deck-.90;
  if(top-bottom<1.2)return;
  box(batch,x,z,Math.max(1.6,width*.20),1.75,bottom,top-.54,'#9da8a4','#b0b9b2',0,0,heading);
  box(batch,x,z,width*.78,1.93,top-.55,top,'#929d9b','#acb4af',0,0,heading);
}

export function addFanghuFrontageMarkings(parent,geo,material,way) {
  const path=measuredPath(way.points);
  // From the junction westwards, right-turn traffic stays in the curb
  // lane. The dashed side serves traffic already in the inside lane.
  const start=path.nearest(2494.8,-2454.7).s;
  const end=Math.min(path.length,start+150);
  const pavement=(x,z)=>{
    const ground=geo.roadTerrainAt(x,z)+.39;
    return (pavementHeightAt(geo,x,z,ground)??ground)+.044;
  };
  const row=s=>{
    const p=path.sample(s);
    return {...p,rx:-p.uz,rz:p.ux,s};
  };
  const batch=new MeshBatch();
  const steps=Math.ceil((end-start)/4);
  const continuous=Array.from({length:steps+1},(_,i)=>row(mix(start,end,i/steps)));
  ribbon(batch,continuous,.06,.19,pavement,'#deded1');
  for(let s=start;s+1<end;s+=7)
    ribbon(batch,[row(s),row(Math.min(s+3.8,end))],-.20,-.07,pavement,'#deded1');
  batch.finish(parent,material,'滨海街巷 枋湖东路虚实线').receiveShadow=true;
}
