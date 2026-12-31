import { cylinder, litSurface, prism, signedArea } from '../scenery-mesh.js';
import { localFrame, paveFootprint, rect, up } from '../landmark-forms.js';
import { measuredPath, ribbon } from '../measured-path.js';
import { renderCampusDeck } from './campus-deck.js';

const turf = '#698953', stripe = '#e5e3d8';
export const sportsGround = (geo,x,z)=>Math.max(geo.heightAt(x,z),geo.roadTerrainAt(x,z));

export function oval(straight,radius,steps=32) {
  const shape=[];
  for(const end of [1,-1])for(let i=0;i<=steps;i++){
    const a=end*Math.PI/2-i*Math.PI/steps;
    shape.push([end*straight+radius*Math.cos(a),radius*Math.sin(a)]);
  }
  return shape;
}

function trackEdge(ring,limit){
  if(!limit)return ring;
  const [a,b]=limit, dx=b[0]-a[0], dz=b[1]-a[1];
  const side=([x,z])=>dx*(z-a[1])-dz*(x-a[0]);
  const clipped=[];
  for(let i=0;i<ring.length;i++){
    const start=ring[i], end=ring[(i+1)%ring.length];
    const s=side(start), e=side(end);
    if(s>=0)clipped.push(start);
    if((s<0)!==(e<0)){
      const t=s/(s-e);
      clipped.push([start[0]+t*(end[0]-start[0]),start[1]+t*(end[1]-start[1])]);
    }
  }
  return clipped;
}

const trimTrackEdges=(ring,part)=>(part.edgeLimits??[part.edgeLimit]).reduce(trackEdge,ring);

export function partRing(part) {
  if(part.kind==='track'){
    if(part.edgeNotch)return part.edgeNotch.outline;
    const frame=localFrame(part.center,part.angle);
    return trimTrackEdges(oval(part.straight,part.radius+part.width).map(p=>frame(...p)),part);
  }
  return part.ring??part.corners??[];
}

export function fieldLevel(geo,ring) {
  const center=ring.reduce(([x,z],p)=>[x+p[0]/ring.length,z+p[1]/ring.length],[0,0]);
  let level=sportsGround(geo,...center);
  for(const p of ring){
    for(const t of [.4,.7,1])
      level=Math.max(level,sportsGround(geo,center[0]+(p[0]-center[0])*t,center[1]+(p[1]-center[1])*t));
  }
  return level+.21;
}

function pad(batch,geo,ring,y,color,{skirt=true,fill=true}={}) {
  if(fill)paveFootprint(batch,ring,()=>y,color,0,0);
  if(!skirt)return;
  const edge=signedArea(ring)>0?ring:ring.toReversed();
  const course=measuredPath([...edge,edge[0]]).sections(6.5);
  for(let i=1;i<course.length;i++){
    const a=course[i-1],b=course[i];
    const bottom=p=>Math.min(y-.03,sportsGround(geo,p.x,p.z)-.13);
    batch.face([[a.x,bottom(a),a.z],[a.x,y,a.z],[b.x,y,b.z],[b.x,bottom(b),b.z]],'#898978');
  }
}

function flatStroke(batch,xy,a,b,y,width=.09,color=stripe){
  const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
  if(d<.015)return;
  const u=-dz*width/(2*d),v=dx*width/(2*d);
  const corners=[[a[0]+u,a[1]+v],[b[0]+u,b[1]+v],[b[0]-u,b[1]-v],[a[0]-u,a[1]-v]];
  batch.top(corners.map(p=>up(xy(...p),y)),color);
}

function courtFrame(corners) {
  const center=corners.reduce(([x,z],p)=>[x+p[0]/4,z+p[1]/4],[0,0]);
  const edges=corners.map((a,i)=>{
    const b=corners[(i+1)%4], dx=b[0]-a[0],dz=b[1]-a[1];
    return {length:Math.hypot(dx,dz),angle:Math.atan2(dz,dx)};
  });
  const a=(edges[0].length+edges[2].length)/2,b=(edges[1].length+edges[3].length)/2;
  return {xy:localFrame(center,edges[b>a?1:0].angle),length:Math.max(a,b),width:Math.min(a,b)};
}

export function pitchPaint(batch,part,y,tier){
  const {xy,length,width}=courtFrame(part.corners);
  const {kind}=part, end=length/2-.65, side=width/2-.65;
  const draw=(a,b,w=.09)=>flatStroke(batch,xy,a,b,y+.021,w);
  const ring=(x,z,r,start=0,stop=Math.PI*2)=>{
    const pieces=Math.ceil((stop-start)*4);
    for(let i=0;i<pieces;i++){
      const p=j=>[x+r*Math.cos(start+(stop-start)*j/pieces),z+r*Math.sin(start+(stop-start)*j/pieces)];
      draw(p(i),p(i+1));
    }
  };
  if(kind==='pool'){
    if(!part.lanes)return;
    const laneWidth=width/part.lanes;
    for(let i=0;i<part.lanes;i++){
      const z=laneWidth*(i+.5)-width/2;
      flatStroke(batch,xy,[-end,z],[end,z],y+.012,.14,'#28748e');
      if(i)flatStroke(batch,xy,[-end,z-laneWidth/2],[end,z-laneWidth/2],y+.014,.065,'#a5cfcd');
    }
    return;
  }
  if(kind==='court' || part.markings===false)return;
  if(kind==='football'&&part.surface==='turf'){
    for(let i=0;i<8;i+=2)
      batch.top(rect(xy,-end+end*(i+.5)/4,0,end/4,2*side).map(p=>up(p,y+.008)),'#73945b');
  }
  const boundary=[[-end,-side],[end,-side],[end,side],[-end,side]];
  for(let i=0;i<4;i++)draw(boundary[i],boundary[(i+1)%4]);
  draw([0,-side],[0,side]);
  if(kind!=='tennis')ring(0,0,kind==='basketball'?1.8:Math.min(9.15,side*.37));
  for(const sign of [-1,1]){
    if(kind==='tennis'){
      for(const lane of [-1,1])draw([sign*end,lane*side*.73],[0,lane*side*.73]);
      draw([sign*end*.55,-side*.73],[sign*end*.55,side*.73]);
      draw([0,0],[sign*end*.55,0]);
      continue;
    }
    const boxes=kind==='basketball' ? [[Math.min(2.45,side*.46),Math.min(5.8,end*.44)]] :
      end>40?[[Math.min(20.16,side*.88),16.5],[Math.min(9.16,side*.44),5.5]]:[[side*.54,Math.min(7.5,end*.31)]];
    for(const [w,d] of boxes){
      const infield=sign*(end-d);
      draw([sign*end,-w],[infield,-w]);draw([infield,-w],[infield,w]);draw([infield,w],[sign*end,w]);
    }
    if(tier<2)continue;
    if(kind==='football'){
      const half=end>42?3.66:end>24?2.5:1.55, height=end>42?2.44:1.95;
      const post=xy(sign*end,half), opposite=xy(sign*end,-half);
      for(const p of [post,opposite])cylinder(batch,...p,y,y+height,.055,.055,stripe,6);
      prism(batch,rect(xy,sign*end,0,.085,half*2),y+height-.055,y+height+.03,stripe,stripe);
    }else if(kind==='basketball'){
      const [x,z]=xy(sign*(end+.38),0);
      cylinder(batch,x,z,y,y+3.26,.085,.075,'#677b75',6);
      prism(batch,rect(xy,sign*(end-.68),0,.085,1.8),y+2.86,y+3.87,'#d7ddd2','#deded2');
    }
  }
}

function track(batch,geo,part,level,tier) {
  const xy=localFrame(part.center,part.angle), {straight,radius,width}=part;
  const steps=tier?32:17;
  const exposed=ring=>{
    const edge=trimTrackEdges(ring,part);
    if(!part.edgeNotch)return [edge];
    const {capZ,untilZ,wall}=part.edgeNotch;
    const west=[0,capZ],east=[1,capZ];
    const north=trackEdge(edge,[east,west]);
    const clipped=trackEdge(trackEdge(edge,[west,east]),wall);
    if(untilZ===undefined)return [north,clipped];
    const southWest=[0,untilZ],southEast=[1,untilZ];
    return [north,trackEdge(clipped,[southEast,southWest]),trackEdge(edge,[southWest,southEast])];
  };
  const paint=(start,end,color,y)=>{
    const a=oval(straight,start,steps),b=oval(straight,end,steps);
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      for(const band of exposed([a[i],a[j],b[j],b[i]].map(p=>xy(...p))))
        if(band.length>2)batch.top(band.map(p=>up(p,y)),color);
    }
  };
  const border=part.edgeNotch?.outline??trimTrackEdges(oval(straight,radius+width,steps).map(p=>xy(...p)),part);
  pad(batch,geo,border,level,'#ad624c',{fill:false,skirt:!part.supported});
  paint(radius,radius+width,part.color??'#b66d56',level);
  if(part.innerLaneColor)paint(radius,radius+width/Math.max(1,part.lanes??4),part.innerLaneColor,level+.008);
  if(part.laneColors)part.laneColors.forEach((color,index,colors)=>{
    paint(radius+width*index/colors.length,radius+width*(index+1)/colors.length,color,level+.008);
  });
  if(part.infield){
    for(const interior of exposed(oval(straight,radius,steps).map(p=>xy(...p))))
      if(interior.length>2)batch.top(interior.map(p=>up(p,level-.012)),part.infield);
  }
  if(!tier || !part.lanes)return;
  for(let i=0;i<=part.lanes;i++){
    const r=radius+.08+(width-.18)*i/part.lanes;
    paint(r,r+.063,'#e3cab7',level+.023);
  }
}

function stands(batch,part,y,tier){
  const ring=part.corners,{xy,length,width}=courtFrame(ring);
  const ahead=xy(0,1),behind=xy(0,-1);
  const d=([x,z])=>Math.hypot(x-part.front[0],z-part.front[1]);
  const front=d(ahead)<d(behind)?1:-1, rows=tier===2?7:4;
  for(let i=0;i<rows;i++){
    const w=width/rows;
    const steps=rect(xy,0,front*(width/2-(i+.5)*w),length,w);
    const color=i%2?'#b4b1a3':'#a7a794';
    prism(batch,steps,y-.08,y+part.height*(i+1)/rows,'#b1aa9b',color,litSurface.paleStone);
  }
}

function fence(batch,geo,part){
  const line=measuredPath(part.line);
  const rows=line.sections(5.8);
  const h=part.height??3;
  const y=p=>part.level??sportsGround(geo,p.x,p.z)+.1;
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],ay=y(a)+h,by=y(b)+h;
    const rail=[[a.x,ay-.055,a.z],[b.x,by-.055,b.z],[b.x,by,b.z],[a.x,ay,a.z]];
    batch.face(rail,'#4e6258');batch.face(rail.toReversed(),'#4e6258');
  }
  for(const p of rows)cylinder(batch,p.x,p.z,y(p)-.08,y(p)+h,.055,.05,'#52695e',5);
}

function membraneRoof(batch,part,level,tier,obstacles) {
  // Shrink the end caps by less than the span, leaving a short flat ridge.
  // Nested sections give one conservative collision profile for all tiers.
  const {xy,width,length}=courtFrame(part.corners);
  const count=9, base=level+part.height;
  const section=i=>{
    const a=i*Math.PI/(2*count), scale=Math.cos(a);
    const w=width*(.045+.955*scale), l=length-width*(1-scale);
    return {ring:rect(xy,0,0,l,w),y:base+part.roofRise*Math.sin(a)};
  };
  let outer=section(0);
  for(let i=1;i<=count;i++){
    const inner=section(i);
    for(let k=0;k<4;k++){
      const n=(k+1)%4;
      batch.top([up(outer.ring[k],outer.y),up(outer.ring[n],outer.y),
        up(inner.ring[n],inner.y),up(inner.ring[k],inner.y)],'#edece5');
    }
    if(tier===0)obstacles.add(outer.ring,inner.y);
    outer=inner;
  }
  batch.top(outer.ring.map(p=>up(p,outer.y)),'#edece5');
}

function hall(batch,geo,part,ring,level,tier,obstacles) {
  const y=level+part.height;
  const bottom=Math.min(...ring.map(p=>sportsGround(geo,...p)))-.62;
  if(part.membrane){
    prism(batch,ring,bottom,y,'#ced4d0',null);
    return membraneRoof(batch,part,level,tier,obstacles);
  }
  const roofColor=part.roof??'#bfc5bf';
  prism(batch,ring,bottom,y,part.wall??'#9ca29a',roofColor,litSurface.paleStone);
  if(part.roofRise && ring.length===4){
    const center=ring.reduce(([x,z],p)=>[x+p[0]/4,z+p[1]/4],[0,0]);
    for(let i=0;i<4;i++)
      batch.top([up(ring[i],y),up(ring[(i+1)%4],y),up(center,y+part.roofRise)],roofColor);
  }
  if(tier && part.facadeRows && ring.length===4){
    const {xy,length,width}=courtFrame(ring), bays=Math.floor(length/5);
    const front=(u,h)=>up(xy(u,width/2+.065),level+h);
    for(let i=0;i<bays;i++){
      const start=length*(i/bays-.5)+.57, end=length*((i+1)/bays-.5)-.57;
      for(let j=0;j<part.facadeRows;j++){
        const sill=1.1+j*(part.height-1.6)/part.facadeRows;
        batch.face([front(start,sill),front(end,sill),front(end,sill+1.85),front(start,sill+1.85)],'#455a5b',litSurface.hallWindow);
      }
    }
  }
  if(part.roofStrips && ring.length===4){
    const [a,b,c,d]=ring;
    const along=(x,z,t)=>x.map((v,i)=>v+(z[i]-v)*t);
    for(let i=0;i<part.roofStrips;i++){
      const start=i/part.roofStrips,end=(i+.74)/part.roofStrips;
      const low=[along(a,b,start),along(d,c,start)],high=[along(a,b,end),along(d,c,end)];
      const profile=[up(low[0],y+.1),up(low[1],y+.1),up(high[1],y+.68),up(high[0],y+.68)];
      batch.top(profile,part.roof??'#d0d1c6');
      batch.face([profile[2],profile[3],up(high[0],y),up(high[1],y)],'#9ea69f',litSurface.studioRibbon);
    }
  }
  if(tier===0)obstacles.add(ring,y+(part.roofRise ?? (part.roofStrips ? .68 : 0)));
}

function poolCanopy(batch,part,level,tier,obstacles){
  const {xy,length,width}=courtFrame(part.corners);
  const segments=tier===2?10:4, bays=part.bays;
  const at=(u,v)=>up(xy(u,v),level+part.eaveHeight+part.rise*(1-(2*v/width)**2));
  for(let i=0;i<bays;i++){
    const a=length*(i/bays-.5), b=length*((i+1)/bays-.5);
    for(let j=0;j<segments;j++){
      const u=width*(j/segments-.5),v=width*((j+1)/segments-.5);
      batch.top([at(a,u),at(b,u),at(b,v),at(a,v)],'#e4e6d9');
    }
    if(tier>0 || i===0 || i===bays-1)for(const edge of [-width/2,width/2]){
      const [x,z]=xy(a,edge);
      cylinder(batch,x,z,level,level+part.eaveHeight,.14,.12,'#e1e4d8',6);
    }
  }
  if(tier===0)obstacles.add(part.corners,level+part.eaveHeight+part.rise);
}

export function renderSportsSite(batch,geo,site,obstacles) {
  const tier=batch.landmarkTier??2;
  const trackPart=site.parts.find(part=>part.kind==='track');
  const mainLevel=trackPart&&(trackPart.level??fieldLevel(geo,partRing(trackPart)));
  const surface=site.parts.some(part=>part.onSurface) && site.parts.find(part=>part.kind==='surface');
  const surfaceLevel=surface && (surface.level??fieldLevel(geo,partRing(surface)));
  for(const part of site.parts){
    if(part.kind==='fence'){
      if(tier===2)fence(batch,geo,part);
      continue;
    }
    if(part.kind==='path'){
      const rows=measuredPath(part.line).sections(4);
      ribbon(batch,rows,-part.width/2,part.width/2,(x,z)=>part.level??sportsGround(geo,x,z)+.23,part.color??'#6987a5');
      continue;
    }
    const ring=partRing(part);
    const common=part.onSurface && Number.isFinite(surfaceLevel) ? surfaceLevel+.04
      : part.inTrack && mainLevel!==undefined ? mainLevel+.034 : undefined;
    const level=part.level??common??fieldLevel(geo,ring);
    if(part.kind==='track'){
      track(batch,geo,part,level,tier);
    }else if(part.kind==='surface'){
      const pavement=part.color??'#aaa595';
      if(part.followTerrain)paveFootprint(batch,ring,(x,z)=>sportsGround(geo,x,z)+.19,pavement,3,0);
      else pad(batch,geo,ring,level,pavement,{skirt:!part.inTrack && !part.supported});
    }else if(part.kind==='deck'){
      renderCampusDeck(batch,(x,z)=>sportsGround(geo,x,z),part,level,obstacles);
    }else if(part.kind==='hall'){
      hall(batch,geo,part,ring,level,tier,obstacles);
    }else if(part.kind==='poolCanopy'){
      poolCanopy(batch,part,level,tier,obstacles);
    }else if(part.kind==='stand'){
      stands(batch,part,level,tier);
      if(tier===0)obstacles.add(ring,level+part.height);
    }else{
      const color=part.color??(part.kind==='football'?turf:part.kind==='basketball'?'#9a6958':'#657e80');
      pad(batch,geo,ring,level,color,{skirt:!part.inTrack && !part.onSurface && part.level===undefined});
      for(const patch of part.paintPatches??[]){
        paveFootprint(batch,patch.ring,()=>level+.009,patch.color,0,0);
      }
      if(tier)pitchPaint(batch,part,level,tier);
    }
  }
}
