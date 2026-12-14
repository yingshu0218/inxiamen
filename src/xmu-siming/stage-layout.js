// The east-bank stage takes over the central paving at the meeting of three walks.
export const stageCentre=[-3078.1,4563.9];
export const stageRadius=10.8;
export const stageOuterRadius=17.8;

export function reachesStageSteps(x,z) {
  const angle=Math.atan2(z-stageCentre[1],x-stageCentre[0]);
  return angle>=-1.59 && angle<=.93;
}

export function outsideStage(points) {
  const [cx,cz]=stageCentre;
  const paths=[];
  let path=[];
  function append(a,b){
    if(!path.length)path.push(a);
    path.push(b);
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    const x=a[0]-cx,z=a[1]-cz,dx=b[0]-a[0],dz=b[1]-a[1];
    const len=dx*dx+dz*dz;
    if(len<.0001)continue;
    const outer=Math.hypot(x,z)>Math.hypot(x+dx,z+dz)?a:b;
    const radius=(reachesStageSteps(...outer)?stageOuterRadius:stageRadius)-.06;
    const dot=x*dx+z*dz,disc=dot*dot-len*(x*x+z*z-radius*radius);
    const cuts=[0,1];
    if(disc>0)for(const d of [-Math.sqrt(disc),Math.sqrt(disc)]){
      const t=(d-dot)/len;
      if(t>0 && t<1)cuts.push(t);
    }
    cuts.sort((p,q)=>p-q);
    const at=t=>[a[0]+t*dx,a[1]+t*dz];
    for(let k=1;k<cuts.length;k++){
      const lo=cuts[k-1],hi=cuts[k],mid=(lo+hi)/2;
      if(Math.hypot(x+dx*mid,z+dz*mid)>=radius)append(at(lo),at(hi));
      else if(path.length){paths.push(path);path=[];}
    }
  }
  if(path.length)paths.push(path);
  return paths;
}

// These three source segments meet on the old node inside the circular stage.
// The two shore approaches belong to campus road 300460810; the east approach
// meets the landward edge of the stone steps.
export function replacedStageFootway(record) {
  if(record.length!==7 || record[0]!==-1 || record[1] || record[2])return false;
  const [,,,x,z,X,Z]=record;
  const remote=x===-3080 && z===4566 ? [X,Z] : X===-3080 && Z===4566 ? [x,z] : null;
  return !!remote && ((remote[0]===-3100 && remote[1]===4615) ||
    (remote[0]===-3059 && remote[1]===4516) || (remote[0]===-3015 && remote[1]===4587));
}

export function stageLevel(geo) {
  let high=geo.lakes.find(body=>body.name==='芙蓉湖').h;
  for(let i=0;i<48;i++){
    const angle=i*Math.PI/24-.35;
    high=Math.max(high,geo.roadTerrainAt(stageCentre[0]+stageRadius*Math.cos(angle),
      stageCentre[1]+stageRadius*Math.sin(angle)));
  }
  return high+.28;
}

export function stageLanding(x,z,level,edge,terrain) {
  const d=Math.hypot(x-stageCentre[0],z-stageCentre[1])-edge;
  const blend=Math.max(0,Math.min(1,d/14));
  return level+(terrain-level)*blend;
}
