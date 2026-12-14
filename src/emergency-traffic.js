import sites from './public-service-sites.json' with {type:'json'};
import { emergencyVehicleSites } from './public-service-traffic.js';
import alignments from './emergency-road-alignments.json' with {type:'json'};
import { measuredPath } from './measured-path.js';
import { pavementHeightAt } from './road-pavement.js';
import { createEmergencyVehicle, emergencyMarkings, emergencyTypes } from './emergency-vehicles.js';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const mod=(n,m)=>((n%m)+m)%m;
const plan={
  'police-yundang':{delay:8,cruise:9.8},
  'fire-gaoqi':{delay:29,cruise:8.2},
  'hospital-fudan-zhongshan':{delay:52,cruise:9.2},
};
const start=14*3600+44*60, period=240, tickSeconds=.125;
const xy=p=>[p.x,p.z];

function roundRoad(points){
  const result=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    const inLength=Math.hypot(a[0]-b[0],a[1]-b[1]),outLength=Math.hypot(c[0]-b[0],c[1]-b[1]);
    const trim=Math.min(5,inLength*.39,outLength*.39);
    const begin=b.map((x,j)=>x+(a[j]-x)*trim/inLength);
    const end=b.map((x,j)=>x+(c[j]-x)*trim/outLength);
    for(let j=0;j<=8;j++){
      const t=j/8,u=1-t;
      result.push(b.map((x,k)=>u*u*begin[k]+2*t*u*x+t*t*end[k]));
    }
  }
  return [...result,points.at(-1)];
}

function connector(a,b,from,to,reach){
  return Array.from({length:17},(_,i)=>{
    const t=i/16,u=1-t;
    return a.map((x,k)=>u**3*x+3*u*u*t*(x+from[k]*reach)+3*u*t*t*(b[k]-to[k]*reach)+t**3*b[k]);
  });
}

function vehicleRoute(site,geo){
  const road=alignments[site.id];
  const center=measuredPath([site.access,...road.centerline.slice(1,-1),site.access]);
  const lane=1.65;
  const corners=center.sections(10000).map(p=>[p.x+p.rx*lane,p.z+p.rz*lane]);
  const lanePath=measuredPath(roundRoad(corners));
  const parking=site.parking;
  const tangent=lanePath.sample(0), facing=[tangent.ux,tangent.uz];
  const lead=19;
  const first=lanePath.sample(lead),last=lanePath.sample(lanePath.length-lead);
  const points=[xy(first),...lanePath.sections(1.5).filter(p=>p.s>lead && p.s<lanePath.length-lead).map(xy),xy(last)];
  const street=measuredPath(points);
  // Move forward through the stand. The offset tapers in the site-side lane
  // before and after the access, avoiding a hooked turn at the kerb.
  const reach=7;
  const outbound=connector(parking,xy(first),facing,[first.ux,first.uz],reach);
  const inbound=connector(xy(last),parking,[last.ux,last.uz],facing,reach);
  const path=measuredPath([...outbound,...points.slice(1),...inbound.slice(1)]);
  const streetStart=measuredPath(outbound).length,streetEnd=streetStart+street.length;
  const height=(p,s)=>{
    const ground=geo.roadTerrainAt(p.x,p.z);
    const distance=Math.max(streetStart-s,s-streetEnd,0);
    return distance<2 ? pavementHeightAt(geo,p.x,p.z,ground+.39)??ground+.39 : ground+.06;
  };
  const distances=[];
  const count=Math.ceil(path.length/1.25);
  for(let i=0;i<=count;i++){
    const s=path.length*i/count,p=path.sample(s);
    const y=height(p,s);
    distances.push({s,x:p.x,z:p.z,y});
  }
  // Blend the apron-to-road seam over two metres, with pavement samples
  // retained in the travel lanes.
  for(let i=1;i<distances.length-1;i++){
    const p=distances[i];
    if(Math.min(Math.abs(p.s-streetStart),Math.abs(p.s-streetEnd))<3)
      p.y=(distances[i-1].y+2*p.y+distances[i+1].y)/4;
  }
  const position=s=>{
    const f=clamp(s/path.length,0,1)*count,i=Math.min(count-1,Math.floor(f)),t=f-i;
    const a=distances[i],b=distances[i+1];
    return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:a.y+(b.y-a.y)*t};
  };
  return {length:path.length,streetStart,streetEnd,position,road,facing};
}

export function createEmergencyTraffic(parent,geo,material,roadTraffic){
  const active=emergencyVehicleSites.filter(site=>plan[site.id] && alignments[site.id]);
  const markings=active.length?emergencyMarkings():{};
  const vehicles=active.map(site=>{
    const schedule={...plan[site.id],kind:site.kind}, route=vehicleRoute(site,geo);
    const siteName=sites.find(row=>row.id===site.id).name;
    const mesh=createEmergencyVehicle(parent,material,schedule.kind,markings);
    const id='emergency:'+site.id;
    mesh.group.name=id;
    const {label,length,width}=emergencyTypes[schedule.kind];
    return {site,siteName,schedule,route,mesh,id,label,length,width,s:0,speed:0,cycle:null,finished:false,waiting:false};
  });
  function stepVehicle(v,time,nearby,dt){
    const elapsed=time-start-v.schedule.delay,cycle=Math.floor(elapsed/period);
    if(v.cycle!==cycle && (v.finished || v.s===0)){
      v.cycle=cycle;v.finished=false;v.s=0;
    }
    if(v.finished)return;
    const {route}=v;
    const onRoad=v.s>=route.streetStart && v.s<route.streetEnd;
    const a=route.position(v.s-3),b=route.position(v.s+3);
    const bend=Math.hypot(a.x-b.x,a.z-b.z);
    let limit=onRoad && bend>5.3?v.schedule.cruise:3.2;
    limit=Math.min(limit,Math.sqrt(Math.max(0,3*(route.length-v.s))));
    let clearance=Infinity;
    for(let d=1;d<=Math.max(6,v.speed*1.5);d+=2){
      const ahead=route.position(v.s+d);
      const danger=nearby.some(car=>
        Math.abs(car.altitude-ahead.y)<2.2 &&
        Math.hypot(car.x-ahead.x,car.z-ahead.z)<v.length/2+(car.mode==='bus'?5.4:2.3)+1.25);
      if(!danger)continue;
      clearance=d-1;
      limit=Math.min(limit,Math.sqrt(2*2*clearance));
      break;
    }
    v.waiting=clearance<Infinity;
    const speed=clamp(limit,Math.max(0,v.speed-2.8*dt),v.speed+1.5*dt);
    const travel=Math.min(clearance,(v.speed+speed)*dt/2);
    v.s=Math.min(route.length,v.s+travel);
    v.speed=Math.min(speed,travel/dt);
    if(route.length-v.s<.035){v.s=route.length;v.speed=0;v.finished=true;}
  }
  let tick=null,lastTime=null,rows=[];
  function update(time,viewer){
    if(!Number.isFinite(time))return;
    const target=Math.floor(time/tickSeconds),nearby=roadTraffic.getAll();
    if(tick===null || time<lastTime || time-lastTime>30){
      tick=target;
      for(const v of vehicles){
        v.s=0;v.speed=0;
        v.cycle=Math.floor((time-start-v.schedule.delay)/period);
        const elapsed=mod(target*tickSeconds-start-v.schedule.delay,period);
        v.finished=elapsed>150;
        if(!v.finished){
          const departure=start+v.schedule.delay+v.cycle*period;
          for(let t=departure;t<=target*tickSeconds;t+=tickSeconds)
            stepVehicle(v,t,nearby,tickSeconds);
        }
      }
    }
    while(tick<target){
      tick++;
      for(const v of vehicles)stepVehicle(v,tick*tickSeconds,nearby,tickSeconds);
    }
    lastTime=time;
    rows=vehicles.map(v=>{
      const {route,mesh,s}=v;
      const stationary=v.finished || s===0;
      const drawS=stationary?s:clamp(s+(time-tick*tickSeconds)*v.speed,0,route.length);
      const p=route.position(drawS), steeringSpan=v.length*.44;
      const a=route.position(drawS-steeringSpan),b=route.position(drawS+steeringSpan);
      const heading=stationary ? Math.atan2(route.facing[0],-route.facing[1]) :
        Math.atan2(b.x-a.x,a.z-b.z);
      const phase=stationary?'parked':v.waiting?'yielding':s<route.streetStart?'departing':s<route.streetEnd?'driving':'returning';
      mesh.group.position.set(p.x,p.y+.025,p.z);
      mesh.group.rotation.set(0,Math.PI/2-heading,Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z)),'YXZ');
      mesh.group.visible=!viewer || Math.hypot(viewer.x-p.x,viewer.z-p.z)<2200;
      for(const [i,beacon] of mesh.beacons.entries()) beacon.visible=!stationary && mod(time*3.6+i*.5,1)<.37;
      return {id:v.id,siteId:v.site.id,siteName:v.siteName,kind:v.schedule.kind,label:v.label,
        phase,status:{parked:'场内停放',yielding:'让行',departing:'驶离站点',driving:'沿路行驶',returning:'返回站点'}[phase],
        x:p.x,altitude:p.y,z:p.z,heading,speed:v.speed,station:s,routeLength:route.length,
        roadNames:route.road.roadNames,clockSeconds:time,
        nextDepartureSeconds:start+v.schedule.delay+(v.cycle+1)*period};
    });
  }
  return {update,getVehicles:()=>rows,getTarget:id=>rows.find(v=>v.id===id)??null,
    dispose(){for(const m of Object.values(markings))m.map.dispose();}};
}
