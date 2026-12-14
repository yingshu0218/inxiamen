import { westStairTraversal } from './gulangyu-west-rock-traversal.js';
import layout from './gulangyu-huangyan-layout.json' with {type:'json'};
import { forkArm } from './gulangyu-shore-junctions.js';

export const westStairWay=1526504637;
const start=layout.nodes['-6380,3926'], end=layout.nodes['-6370,3938'];
const {arm,fork}=forkArm(start,end);
const length=Math.hypot(end[0]-start[0],end[1]-start[1]);
const toe=fork.setback, half=arm.width/2;
const flights=new WeakMap();

// OSM fixes the centreline. The granite shoulder pins the uphill edge close
// to the upper node; let that edge narrow gradually while the outer edge holds.
function section(s) {
  const edge=-half+.30*Math.min(1,Math.max(0,(s-10)/3));
  return [edge,half].map(n=>[
    start[0]+s*arm.ux-n*arm.uz,start[1]+s*arm.uz+n*arm.ux,
  ]);
}
const footprint=[...section(toe),section(length)[1],section(length)[0],section(13)[0],section(10)[0]];
const xs=footprint.map(p=>p[0]), zs=footprint.map(p=>p[1]);
const bounds=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
// Land a section exactly on each width transition, so the printed surface
// and the cutout in the rock collider meet along the very same edges.
const stations=[];
let previous=toe;
for(const end of [10,13,length]){
  const count=Math.ceil((end-previous)/.4);
  for(let i=1;i<=count;i++)stations.push(previous+(end-previous)*i/count);
  previous=end;
}
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const xyz=([x,z],y)=>[x,y,z];

// Conservative summit cells can span several metres of rise across the
// stairs. In the actual stair outline, collision comes from the same treads as
// the visible flight. The original rock cells still cover both banks.
export function westRockColliders(obstacles) {
  return {add(ring,y){
    const outside=ring.every(p=>p[0]<bounds[0]) || ring.every(p=>p[1]<bounds[1]) ||
      ring.every(p=>p[0]>bounds[2]) || ring.every(p=>p[1]>bounds[3]);
    obstacles.add(ring,y,outside?undefined:[footprint]);
  }};
}

export function prepareWestRockSteps(geo,support,obstacles,batch,firstRockTriangle) {
  const rows=[];
  let edge=section(toe);
  let last=edge.map(p=>geo.heightAt(...p)+.39);
  const initialCrossfall=last[1]-last[0];
  for(const s of stations){
    const next=section(s);
    // Transition from the crossfall of the shared fork to level stone treads.
    const fall=initialCrossfall*Math.max(0,1-(s-toe)/4.3);
    let high=Math.max(last[0],last[1]-fall);
    for(const t of [0,.5,1]){
      const across=edge.map((p,j)=>mix(p,next[j],t));
      for(const q of [0,.5,1]){
        const p=mix(across[0],across[1],q);
        high=Math.max(high,support(...p)+.12-q*fall);
      }
    }
    const levels=[high,high+fall];
    rows.push({edge,next,last,levels});
    edge=next; last=levels;
  }
  // One deeper final tread fits the existing surveyed stair outline. Its
  // exposed length leaves room to turn back before the uncrossable granite.
  const finalHeight=rows.at(-1).levels[0];
  let required=finalHeight;
  for(let j=rows.length-1;j>=0;j--){
    if(stations[j]<length-2)required-=.16;
    rows[j].levels=rows[j].levels.map(y=>Math.max(required,y));
  }
  for(const [i,row] of rows.entries()){
    if(i)row.last=rows[i-1].levels;
    const {edge,next,levels}=row,fall=levels[1]-levels[0];
    const strips=Math.max(1,Math.ceil(Math.abs(fall)/.12));
    for(let j=0;j<strips;j++){
      const lo=j/strips,hi=(j+1)/strips;
      obstacles.add([mix(edge[0],edge[1],lo),mix(next[0],next[1],lo),mix(next[0],next[1],hi),mix(edge[0],edge[1],hi)],
        levels[0]+Math.max(lo*fall,hi*fall));
    }
  }
  const move=westStairTraversal(geo,batch,firstRockTriangle,{start,end,rows,stations,toe,arm});
  if(!flights.has(geo)){
    const other=geo.resolveFreeCameraStep;
    geo.resolveFreeCameraStep=(from,to)=>flights.get(geo).move(from,to)??other?.(from,to);
  }
  flights.set(geo,{rows,move});
}

export function drawWestRockSteps(batch,geo) {
  const {rows}=flights.get(geo);
  for(const {edge,next,last,levels} of rows){
    const a=edge.map((p,j)=>xyz(p,levels[j])), b=next.map((p,j)=>xyz(p,levels[j]));
    batch.top([a[0],b[0],b[1],a[1]],'#b6ad9e',17,0,[[0,0],[.4,0],[.4,1.7],[0,1.7]]);
    const lower=edge.map((p,j)=>xyz(p,last[j]));
    if(levels[1]>last[1]+.001)batch.face([lower[0],lower[1],a[1]],'#958977');
    if(levels[0]>last[0]+.001)batch.face([lower[0],a[1],a[0]],'#958977');
    for(const j of [0,1]){
      const foot=p=>xyz(p,geo.heightAt(...p)-.10);
      const side=[a[j],foot(edge[j]),foot(next[j]),b[j]];
      batch.face(j?side:side.toReversed(),'#918c80');
    }
  }
  const {next,levels}=rows.at(-1);
  const base=next.map(p=>xyz(p,geo.heightAt(...p)-.10));
  batch.face([xyz(next[0],levels[0]),xyz(next[1],levels[1]),base[1],base[0]],'#918c80');
}
