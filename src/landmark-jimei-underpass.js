import { civicUnderpassClearance, civicUnderpassHalfWidth, civicUnderpassProfile, civicUnderpassWays } from './jimei-civic-underpass.js';
import { pavementHeightAt, registerPavement } from './road-pavement.js';
import { litSurface } from './scenery-mesh.js';

function asphaltPoint(row, offset, level) {
  return [row.x+row.rx*offset, level, row.z+row.rz*offset];
}

function registerRoadPavement(batch, geo, firstVertex, firstIndex) {
  registerPavement(geo,batch.positions.slice(3*firstVertex),
    batch.indices.slice(firstIndex).map(i=>i-firstVertex),()=>true);
}

function underpassFrame(geo, tier, way) {
  const uncut=geo.uncutHeightAt??geo.heightAt;
  const {height}=civicUnderpassProfile(way,uncut);
  return {uncut,height, rows:way.path.sections(tier ? 2 : 4),
    halfAt:s=>civicUnderpassHalfWidth(way,s),
    floor:(row,w)=>asphaltPoint(row,w,height(row.s,w))};
}

function drawPavement(batch, geo, tier, initial, way) {
  const {path}=way;
  const {rows,height,halfAt,floor}=underpassFrame(geo,tier,way);
  const across = row=>[-1,-2/3,-1/3,0,1/3,2/3,1].map(side=>floor(row,side*halfAt(row.s)));
  const vertexStart=batch.positions.length/3, indexStart=batch.indices.length;
  for(let i=1;i<rows.length;i++) {
    const a=across(rows[i-1]), b=across(rows[i]);
    for(let j=1;j<a.length;j++) batch.top([a[j-1],a[j],b[j],b[j-1]],'#565854',litSurface.streetAsphalt);
  }
  if(initial) registerRoadPavement(batch,geo,vertexStart,indexStart);

  if(!tier) return;
  const stripe=(a,b,start,end,ink,lift=.036)=> {
    const p=(s,w)=>{
      const {x,z,ux,uz}=path.sample(s);
      const px=x-uz*w,pz=z+ux*w;
      const y=pavementHeightAt(geo,px,pz,height(s,w))??height(s,w);
      return [px,y+lift,pz];
    };
    batch.top([p(a,start),p(a,end),p(b,end),p(b,start)],ink);
  };
  for(let i=1;i<rows.length;i++) {
    const a=rows[i-1].s,b=rows[i].s,w=halfAt((a+b)/2)-.28;
    for(const side of [-1,1])stripe(a,b,side*w-.062,side*w+.062,'#d7d2c1');
  }
  for(let s=5;s+3<path.length;s+=9) {
    const w=halfAt(s+1.5)/3;
    for(const side of [-1,1])stripe(s,s+3,side*w-.074,side*w+.074,'#d7d2c1');
  }
}

function drawStructure(batch, geo, tier, way) {
  const {westRamp,westPortal,eastPortal,eastRamp}=way;
  const {uncut,rows,height,halfAt,floor}=underpassFrame(geo,tier,way);
  const soffit = (row,w) => asphaltPoint(row,w,height(row.s,w)+civicUnderpassClearance);
  const crest = (row,w) => {
    const p=floor(row,w),base=uncut(p[0],p[2]);
    return [p[0],Math.max(p[1]+.17,base),p[2]];
  };
  for(let i=1;i<rows.length;i++) {
    const a=rows[i-1],b=rows[i],s=(a.s+b.s)/2;
    if(s<westRamp || s>eastRamp) continue;
    const covered=s>westPortal && s<eastPortal;
    for(const side of [-1,1]) {
      const wa=side*halfAt(a.s),wb=side*halfAt(b.s);
      const al=floor(a,wa),bl=floor(b,wb);
      const ah=covered?soffit(a,wa):crest(a,wa),bh=covered?soffit(b,wb):crest(b,wb);
      al[1]-=.17;bl[1]-=.17;
      const wall=[al,ah,bh,bl];
      batch.face(side>0?wall:wall.toReversed(),covered?'#797870':'#a19d90');
      if(!covered){
        const border=([x,y,z],row)=>[x+side*.21*row.rx,y+.065,z+side*.21*row.rz];
        batch.top([ah,bh,border(bh,b),border(ah,a)],'#b6b0a1');
      }
    }
    if(covered){
      const w=halfAt(s);
      batch.face([soffit(a,-w),soffit(b,-w),soffit(b,w),soffit(a,w)],'#a4a195');
    }
  }
  for(const [station,west] of [[westPortal,true],[eastPortal,false]]) {
    const row=rows.find(p=>Math.abs(p.s-station)<.001),w=halfAt(station);
    const face=[soffit(row,-w),crest(row,-w),crest(row,w),soffit(row,w)];
    batch.face(west?face.toReversed():face,'#aaa392',litSurface.paleStone);
  }
}

export function drawJimeiUnderpassPavement(batch,geo,tier,initial) {
  for(const way of civicUnderpassWays) drawPavement(batch,geo,tier,initial,way);
}

export function drawJimeiUnderpassStructure(batch,geo,tier) {
  for(const way of civicUnderpassWays) drawStructure(batch,geo,tier,way);
}
