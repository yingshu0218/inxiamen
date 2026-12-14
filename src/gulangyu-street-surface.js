import neicuo from './gulangyu-neicuo-block.json' with { type: 'json' };
import { drawWestRockSteps, westStairWay } from './gulangyu-west-rock-steps.js';
import huangyan from './gulangyu-huangyan-layout.json' with { type: 'json' };
import { longtouSections, longtouRetraced, longtouWideArms } from './gulangyu-longtou-block.js';
import { dadejiLip, forkArm } from './gulangyu-shore-junctions.js';
import survey from './gulangyu-street-survey.json' with { type: 'json' };
import { gulangyuParks, gulangyuBeaches } from './gulangyu-coastal-ground.js';

const profiles = new Map();
for (const profile of survey.profiles)
  for (const key of profile.segments) profiles.set(key, profile);

// The simplified urban export merged ways at junctions. Restore the shared
// source nodes in all adjoining records, including the park's beach approach.
const port = gulangyuParks.paths.find(path => path.osm === 198040150).points;
const nodes = new Map(port.slice(0, 6).map(p => [p.map(Math.round).join(','), p]));
// The coast mesh intersects the exact raster-export road edge at this turn.
for (const p of gulangyuBeaches.access.gangzaihou.streetBend.points)
  nodes.set(p.map(Math.round).join(','), p);
nodes.set('-5587,4116', [-5587.1,4115.9]);
nodes.set('-5567,4133', dadejiLip);
nodes.set('-6410,3447', [-6410.64,3446.84]);
nodes.set('-6410,3462', [-6410.22,3462.63]);
const bends = new Map([
  ['-5892,3653,-5921,3573',[[-5900,3632]]],
  ['-5846,3632,-5831,3613',[[-5840,3624]]],
  ['-5938,3784,-5877,3742',[[-5897,3759]]],
  ['-5577,4080,-5592,4136', [[-5587.1,4115.9]]],
  ['-6172,4176,-6124,4128', [port[0],[-6133.8,4137.42],[-6130.25,4134.88]]],
  ['-6172,4176,-6206,4172', [port[2]]],
  ['-6153,3205,-6143,3225', [[-6146.89,3217.58]]],
]);
for(const [key,width,points] of longtouSections){
  profiles.set(key,{way:164652576,finish:'paved',width});
  bends.set(key,points);
}
for(const [key,point] of Object.entries({...huangyan.nodes,...neicuo.nodes}))nodes.set(key,point);
for(const [key,section] of Object.entries({...huangyan.sections,...neicuo.sections})){
  profiles.set(key,section);
  bends.set(key,section.bends);
}
const neicuoPavingSections=new Set(Object.values(neicuo.sections));
const harborLane = { finish:'lane', width:2.8 };
profiles.set('-6172,4176,-6124,4128', harborLane);
const parkStairs = new Set(gulangyuParks.stairs.map(s => s.osm));
// Two short records are partial duplicates of longer spans on Neicuo'ao Road.
// These exact legacy chords are replaced by the two museum forecourts,
 // the mapped garden paths and their stepped approach from the shore.
const pianoGardenSpans=[
  '-6105,4313,-6105,4261','-6099,4320,-6105,4313',
  '-6113,4281,-6112,4312','-6112,4312,-6102,4329',
  '-6109,4332,-6117,4322','-6117,4322,-6099,4320',
  '-6120,4340,-6126,4340','-6126,4340,-6128,4331',
  '-6128,4331,-6126,4325','-6126,4325,-6117,4322',
];
const partialRepeats = new Set([...longtouRetraced,...pianoGardenSpans,'-6672,3615,-6691,3648','-6691,3648,-6707,3663']);

// The secondary road ends at the edge of the continuous main paving. The
// terminal cut accounts for the crossing angle at each side of the road.
const terminalCuts = new Map([
  ['-6245,3567', [[-6245,3567],[-6243,3596],1.65]],
  ['-6391,3633', [[-6392,3630],[-6390,3636],2.55]],
  ['-6682,3633', [[-6670,3610],[-6691,3648],2.05]],
  ['-6163,4166', [port[1],[-6133.8,4137.42],2.8]],
]);
function dockSection(point, neighbor, key) {
  const end=terminalCuts.get(key);
  if(!end)return;
  const [a,b,width]=end;
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const nx=(a[1]-b[1])/len, nz=(b[0]-a[0])/len;
  const side=Math.sign((neighbor[0]-a[0])*nx+(neighbor[1]-a[1])*nz);
  const dx=neighbor[0]-point[0],dz=neighbor[1]-point[1];
  const dot=dx*nx+dz*nz;
  if(Math.abs(dot)<.05)return;
  const distance=(side*width*.5-(point[0]-a[0])*nx-(point[1]-a[1])*nz)/dot;
  point[0]+=dx*distance;
  point[1]+=dz*distance;
  point.cut={nx,nz,dx:dx/dot,dz:dz/dot};
}

export function gulangyuStreetPoints(flat) {
  const recordKey = [flat[0],flat[1],flat.at(-2),flat.at(-1),flat.length].join(',');
  const repeats = survey.repeatedSpans[recordKey];
  const points = [];
  let end;
  for (let i=0; i<flat.length-2; i+=2) {
    const startKey = flat[i]+','+flat[i+1], endKey = flat[i+2]+','+flat[i+3];
    const key = startKey+','+endKey, reverse = endKey+','+startKey;
    const profile = profiles.get(key) ?? profiles.get(reverse);
    const banded=longtouWideArms.has(key) || longtouWideArms.has(reverse);
    const inner = bends.get(key) ?? bends.get(reverse)?.toReversed() ?? [];
    const start = nodes.get(startKey) ?? flat.slice(i,i+2);
    end = nodes.get(endKey) ?? flat.slice(i+2,i+4);
    const path = [start,...inner,end];
    for (let j=1; j<path.length; j++) {
      const source=path[j-1], target=path[j], dx=target[0]-source[0], dz=target[1]-source[1];
      const length=Math.hypot(dx,dz), count=Math.ceil(length/(profile ? 2.4 : 7.5));
      const from=forkArm(source,target), to=forkArm(target,source);
      const omitted=repeats?.includes(i/2) || partialRepeats.has(key) || parkStairs.has(profile?.way);
      const cap=(hit,out)=>{
        const {point,ux,uz,width}=hit.arm;
        return Object.assign([...point],{axis:out?[ux,uz]:[-ux,-uz],sectionWidth:width,profile,banded,repeat:!out||omitted});
      };
      if(from && !omitted){
        points.push(Object.assign([...source],{repeat:true,profile,fork:from.fork.owner===key?from.fork:undefined}));
        points.push(cap(from,true));
      }
      for(let k=0;k<count;k++){
        if(!omitted && ((from && k*length/count<=from.fork.setback) || (to && (count-k)*length/count<=to.fork.setback)))continue;
        points.push(Object.assign([source[0]+dx*k/count,source[1]+dz*k/count],{profile,banded,repeat:omitted}));
      }
      if(to && !omitted){
        const edge=cap(to,false);
        if(to.fork.owner==='end:'+key)edge.fork=to.fork;
        points.push(edge);
      }
    }
  }
  if (end && points.length) points.push(Object.assign([...end], {axis:end.axis,sectionWidth:end.sectionWidth,profile:points.at(-1).profile}));
  if(flat[0]===-6410 && flat[1]===3462 && flat[2]===-6470 && flat[3]===3470)
    points[0].stairMouth=true;
  if(points.length>=2){
    dockSection(points[0],points[1],flat[0]+','+flat[1]);
    dockSection(points.at(-1),points.at(-2),flat.at(-2)+','+flat.at(-1));
  }
  return points;
}

const finishes = {
  asphalt: ['#73736b',7], paved: ['#a59d90',17], steps: ['#b2aa9a',17],
  sett: ['#aa9f8c',17], lane: ['#b3a995',17],
};
const mixPoint = (p,q,t) => p.map((v,i)=>v+(q[i]-v)*t);

// Build the first landing against the two actual edges of the asphalt bend.
// It shares the corner vertex and linearly interpolates Y on each edge.
function bishanLanding(batch, geo, a, b) {
  const corner=nodes.get('-6410,3462');
  const westEdge=(p,previous,next)=>{
    const dx=next[0]-previous[0], dz=next[1]-previous[1], length=Math.hypot(dx,dz);
    const x=p[0]-1.275*dz/length, z=p[1]+1.275*dx/length;
    return [x,geo.heightAt(x,z)+.39,z];
  };
  const neighbor=(end)=>{
    const count=Math.ceil(Math.hypot(end[0]-corner[0],end[1]-corner[1])/2.4);
    return mixPoint(corner,end,1/count);
  };
  const before=neighbor(nodes.get('-6410,3447')), after=neighbor([-6397,3496]);
  const edge=[westEdge(before,before,corner),westEdge(corner,before,after),westEdge(after,corner,after)];
  const cross=(x,z,u,v)=>x*v-z*u;
  const meet=(start,end)=>{
    const dx=end[0]-start[0], dz=end[2]-start[2];
    for(let i=1;i<edge.length;i++){
      const left=edge[i-1],right=edge[i],ex=right[0]-left[0],ez=right[2]-left[2];
      const t=cross(start[0]-left[0],start[2]-left[2],dx,dz)/cross(ex,ez,dx,dz);
      if(t>=0 && t<=1)return mixPoint(left,right,t);
    }
    throw new Error('笔山路石阶入口未接入沥青路边缘');
  };
  const l=meet(a.lo,b.lo), r=meet(a.hi,b.hi), k=edge[1];
  batch.top([l,k,b.lo],'#aaa397',17);
  batch.top([k,b.hi,b.lo],'#aaa397',17);
  batch.top([k,r,b.hi],'#aaa397',17);
}

// Tie the Anhai lane to the sloping ground. The narrow margin is a
// visual estimate, with an open top along the existing path at each fork.
const anhaiForks=[[-6212,3456],[-6269,3477],[-6338,3505],[-6257,3510]];
function anhaiEdge(batch,geo,inner,next,opposite,across,stair,uphill) {
  function bank(edge,other){
    const dx=edge[0]-other[0], dz=edge[2]-other[2], span=Math.hypot(dx,dz);
    const lip=stair?.17:.21;
    const point=d=>[edge[0]+d*dx/span,edge[2]+d*dz/span];
    const [x,z]=point(lip),[u,v]=point(lip+(stair?.34:.59));
    const top=[x,edge[1]-.036,z];
    const foot=[u,Math.min(top[1]-.06,geo.heightAt(u,v)-.11),v];
    return {top,foot};
  }
  const a=bank(inner,opposite),b=bank(next,across);
  batch.top([inner,next,b.top,a.top],'#938a7b',17);
  batch.top([a.top,b.top,b.foot,a.foot],stair?'#857e71':'#847f68',13);
  if(stair){
    const {top,foot}=uphill?a:b, point=uphill?inner:next;
    const face=[point,top,foot,[point[0],foot[1],point[2]]];
    batch.face(uphill?face:face.toReversed(),'#857e71');
  }
}

export function islandPaving(batch, geo, a, b, distance, station, width) {
  if(neicuoPavingSections.has(a.p.profile))return;
  if(a.p.stairMouth) return bishanLanding(batch,geo,a,b);
  const profile = a.p.profile;
  if(profile?.way===westStairWay){
    // One streamed flight shares the downhill fork section.
    if(a.p.axis)drawWestRockSteps(batch,geo);
    return;
  }
  const [color,style] = finishes[profile?.finish] ?? ['#b8ae9c',17];
  if(a.p.banded && !profile){
    const row=section=>{
      const w=Math.hypot(section.hi[0]-section.lo[0],section.hi[2]-section.lo[2]);
      const margin=.23/w;
      return [section.lo,mixPoint(section.lo,section.hi,margin),mixPoint(section.lo,section.hi,1-margin),section.hi];
    };
    const start=row(a),end=row(b);
    for(let i=0;i<3;i++)
      batch.top([start[i],start[i+1],end[i+1],end[i]],i===1?color:'#d4c3aa',i===1?style:0);
    return;
  }
  const y0=(a.lo[1]+a.hi[1])/2, y1=(b.lo[1]+b.hi[1])/2;
  const rise=Math.abs(y1-y0);
  const legacySteps = width<3 && rise/distance>.15 ? Math.ceil(rise/.21) : 1;
  const stair = profile ? profile.finish==='steps' && rise>.06 : legacySteps>1;
  const steps = profile ? (stair ? Math.ceil(rise/.18) : 1) : legacySteps;
  const margin=a.p[0]>-6338 && a.p[0]<-6195 && a.p[1]>3447 && a.p[1]<3505 &&
    width<2.2 && !anhaiForks.some(([x,z])=>Math.min(Math.hypot(x-a.p[0],z-a.p[1]),Math.hypot(x-b.p[0],z-b.p[1]))<2.6);
  for(let k=0;k<steps;k++){
    const t=k/steps, end=(k+1)/steps;
    const l=mixPoint(a.lo,b.lo,t), r=mixPoint(a.hi,b.hi,t);
    const q=mixPoint(a.hi,b.hi,end), p=mixPoint(a.lo,b.lo,end);
    if(stair){
      // Each side keeps its own crossfall, including the low edge on a bank.
      for(const [low,high] of [[l,p],[r,q]]){
        const level=profile ? Math.max(low[1],high[1]) : Math.max(y0+(y1-y0)*t,y0+(y1-y0)*end)+.035;
        low[1]=high[1]=level;
      }
      const [u,v]=y1>y0?[l,r]:[q,p];
      batch.face([u,v,[v[0],v[1]-rise/steps-.035,v[2]],[u[0],u[1]-rise/steps-.035,u[2]]],'#958977');
    }
    const scale=profile?.finish==='sett'?2.8:1;
    const s=(station+t*distance)*scale, e=(station+end*distance)*scale;
    batch.top([l,r,q,p],stair?(profile?'#b6ad9e':'#bfae96'):color,style,0,[[s,0],[s,width*scale],[e,width*scale],[e,0]]);
    if(margin){
      anhaiEdge(batch,geo,l,p,r,q,stair,y1>y0);
      anhaiEdge(batch,geo,q,r,p,l,stair,y0>y1);
    }
    if(profile || margin){
      for(const [h,j] of [[l,p],[q,r]]){
        const depth=.56+(stair?rise/steps:0);
        batch.face([h,j,[j[0],j[1]-depth,j[2]],[h[0],h[1]-depth,h[2]]],'#918c80');
      }
    }
  }
  if(!profile && width>3 && a.inL && b.inL){
    batch.top([a.lo,a.inL,b.inL,b.lo],'#d4c3aa');
    batch.top([a.inR,a.hi,b.hi,b.inR],'#d4c3aa');
  }
}
