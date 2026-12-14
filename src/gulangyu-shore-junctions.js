import { drawNeicuoPaving } from './gulangyu-neicuo-paving.js';
import neicuo from './gulangyu-neicuo-block.json' with { type: 'json' };
import huangyan from './gulangyu-huangyan-layout.json' with { type: 'json' };
import { registerLongtouJunctions } from './gulangyu-longtou-block.js';
import { gulangyuBeaches } from './gulangyu-coastal-ground.js';
import { measuredPath } from './measured-path.js';

const key=p=>p.join(',');
const junctions=new Map();
// Arm ends share the same section (including its width and terrain samples)
// as the clipped street. Only the road stream draws these on-land forks.
function junction(center, neighbors, owner, setback=3.1, finish) {
  const arms=neighbors.map(([target,width])=>{
    const dx=target[0]-center[0],dz=target[1]-center[1],len=Math.hypot(dx,dz);
    const ux=dx/len,uz=dz/len;
    return {target,ux,uz,width,point:[center[0]+setback*ux,center[1]+setback*uz]};
  }).sort((a,b)=>Math.atan2(a.uz,a.ux)-Math.atan2(b.uz,b.ux));
  junctions.set(key(center),{center,arms,owner,setback,finish});
}
junction([-6190.7,4174.6],[[[-6171.9,4175.7],2.05],[[-6206.1,4171.5],2.05],[[-6178,4193],2.05]],'-6191,4175,-6178,4193');
junction([-6171.9,4175.7],[[[-6190.7,4174.6],2.05],[[-6178,4193],2.05],[[-6162.9,4166],2.8]],'-6172,4176,-6124,4128');
junction([-6219,4159],[[[-6206.1,4171.5],2.05],[[-6216,4152],2.05],[[-6229,4162],2.05]],'-6219,4159,-6229,4162');
junction([-5587.1,4115.9],[[[-5577,4080],2.05],[[-5592,4136],2.05],[[-5575,4130],2.05]],'-5587,4116,-5575,4130');

registerLongtouJunctions(junction);
for(const [center,arms,owner] of [...huangyan.forks,...neicuo.forks]){
  const shortest=Math.min(...arms.map(([p])=>Math.hypot(p[0]-center[0],p[1]-center[1])));
  junction(center,arms,owner,Math.min(3.1,shortest*.48),'#aaa18f');
  // Where both streets turn back toward the hillside, keep the full width
  // around the outside of the bend, including the point opposite both arms.
  const sides=junctions.get(key(center)).arms;
  sides.forEach((side,i)=>{
    const next=sides[(i+1)%sides.length];
    const start=Math.atan2(side.uz,side.ux);
    const sweep=(Math.atan2(next.uz,next.ux)-start+2*Math.PI)%(2*Math.PI);
    if(sweep<=Math.PI)return;
    const angle=start+sweep/2, radius=Math.min(side.width,next.width)/2;
    side.outer=[center[0]+radius*Math.cos(angle),center[1]+radius*Math.sin(angle)];
  });
}

const neicuoForks=new Set(neicuo.forks.map(([center])=>junctions.get(key(center))));
const neicuoPavingOwner=junctions.get(key([-6833.6,3364.06]));

export function forkArm(point,toward){
  const fork=junctions.get(key(point));
  if(!fork)return;
  const arm=fork.arms.find(arm=>key(arm.target)===key(toward));
  return arm && {arm,fork};
}

export function drawShoreFork(batch,geo,fork){
  if(neicuoForks.has(fork)){
    if(fork===neicuoPavingOwner)drawNeicuoPaving(batch,geo);
    return;
  }
  const level=p=>[p[0],geo.heightAt(...p)+.39,p[1]];
  const center=level(fork.center);
  const gates=fork.arms.map(({point,ux,uz,width})=>[-1,1].map(side=>level([
    point[0]-uz*side*width/2,point[1]+ux*side*width/2])));
  for(let i=0;i<gates.length;i++){
    const [right,left]=gates[i], next=gates[(i+1)%gates.length][0];
    // Match the arm's actual section vertices, including pale edge bands.
    if(fork.finish && fork.arms[i].width===4.35){
      const frac=.23/Math.hypot(left[0]-right[0],left[2]-right[2]);
      const row=[right,...[frac,1-frac].map(t=>right.map((n,j)=>n+(left[j]-n)*t)),left];
      for(let j=1;j<row.length;j++)batch.top([center,row[j-1],row[j]],fork.finish,17);
    }else batch.top([center,right,left],fork.finish??'#b8ae9c',17);
    const outer=fork.arms[i].outer;
    if(outer){
      const curb=level(outer);
      batch.top([center,left,curb],fork.finish,17);
      batch.top([center,curb,next],fork.finish,17);
    }else batch.top([center,left,next],fork.finish??'#b8ae9c',17);
  }
}

// Match the start of XM-012's first physical stair, whose tread runs in a
// different direction to the incoming public footway. No new sand-side mesh.
const steps=gulangyuBeaches.access.dadeji.points;
const path=measuredPath(steps.slice(0,3));
const lip=path.sample(path.length-1.15);
const dx=steps[3][0]-lip.x,dz=steps[3][1]-lip.z,len=Math.hypot(dx,dz);
export const dadejiLip=Object.assign([lip.x,lip.z],{axis:[dx/len,dz/len],sectionWidth:2.2});
