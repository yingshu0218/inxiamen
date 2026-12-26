// Join the OSM link to the measured approach only where the two actually
// coincide. Stations are in metres along each directed OSM way.
const approaches=new WeakMap();
export function registerXianganApproaches(geo,roads){
  approaches.set(geo,roads);
}

export function rampJoint(geo,id,s){
  let index,station,weight,grade;
  switch(id){
    case 1132589717: index=7; station=746-s; weight=(s-275)/69; grade=(s-215)/82; break;
    case 1395413632: index=2; station=416+s; weight=(107-s)/61; grade=(154-s)/65; break;
    case 550790198: index=1; station=3518-s; weight=Math.min((s-1730)/39,(2144-s)/88); grade=Math.min((s-1655)/80,(2200-s)/87); break;
    default: return;
  }
  const road=approaches.get(geo)?.[index];
  if(!road || grade<=0)return;
  const t=Math.max(0,Math.min(1,weight)),blend=t*t*(3-2*t);
  const {x,z,h,rx,rz}=road.step(station/road.length);
  return {x,z,h,rx,rz,blend,grade:Math.min(1,grade),sign:index===2?1:-1};
}
