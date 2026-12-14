import { fitWheelPlane } from './road-pavement.js';
// A single ordered queue on each directed circuit. Position never depends on
// camera distance. Junction leases cover the exit as well as the approach.
const mod=(n,m)=>((n%m)+m)%m;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const forward=(a,b,len)=>mod(b-a,len);
const tickSeconds=1/8;
const fleetSize={hubin:10,coast:20,lianqian:16,west:16,north:18,huli:22,east:17,qianpu:1,
  guanren:4,yuxiu:6,'wuyuan-offices':8,'wuyuan-west':6};

function taxiStops(r) {
  return r.stops.map((stop,i)=>({
    name:stop.name+'附近'+(i%2?'落客点':'上客点'),
    s:mod(stop.s+(i%2?-47:49),r.path.length)
  })).sort((a,b)=>a.s-b.s);
}

function initialise(roads,time) {
  return roads.map(r=>{
    const n=fleetSize[r.key], count={bus:0,taxi:0,car:0}, pickups=taxiStops(r);
    const vehicles=Array.from({length:n},(_,i)=>{
      let kind='car';
      if(r.number) {
        if(i===0 || i===Math.floor(n/2)) kind='bus';
        else if(i===2 || i===n-2) kind='taxi';
      }
      const serial=String(++count[kind]).padStart(2,'0');
      const stops=kind==='bus'?r.stops:kind==='taxi'?pickups:[];
      const offset=mod((time-53040)*8,r.path.length);
      const s=mod((r.stops[0]?.s??0)-32+offset+i*r.path.length/n,r.path.length);
      const next=stops.findIndex(stop=>stop.s>=s);
      const nextIndex=Math.max(0,next);
      const v={id:[kind,kind==='bus'?r.number:r.key,serial].join(':'),kind,s,previousS:s,speed:6,
        label:kind==='bus'?r.number+'路 · '+serial+'车':kind==='taxi'?'巡游出租 · '+r.street.split(' · ')[0]+' '+serial:'社会车辆',
        stops,next:nextIndex,length:kind==='bus'?10.85:4.55,brake:0,cruise:kind==='bus'?10:10.8+(i%4)*.65,
        release:null,gate:null,reason:'cruise',origin:stops.at(nextIndex-1)?.name??r.street};
      if(stops.length) schedule(v,r,time);
      return v;
    });
    return {r,vehicles,leases:new Map()};
  });
}

function schedule(v,r,now) {
  const distance=forward(v.s,v.stops[v.next].s,r.path.length);
  // Publish a planned departure when each leg begins. A late vehicle still
  // completes its dwell before leaving. Taxis have no published departures.
  v.scheduledSeconds=v.kind==='bus'?Math.ceil((now+distance/v.cruise+14)/15)*15:null;
}

function simulate(group,dt,time) {
  const {r,vehicles,leases}=group, len=r.path.length;
  for(const v of vehicles) if(v.gate && forward(v.gate.s,v.s,len)>35 && forward(v.gate.s,v.s,len)<len/2) {
    leases.delete(v.gate.zone); v.gate=null;
  }
  // Index order is invariant: the movement cap prevents passing a leader.
  const positions=vehicles.map(v=>v.s);
  for(const [i,v] of vehicles.entries()) {
    v.previousS=v.s;
    const leader=vehicles[(i+1)%vehicles.length];
    const turning=r.turns.some(([a,b])=>forward(a-22,v.s,len)<=b-a+46);
    const gap=leader===v ? Infinity :
      forward(v.s,positions[(i+1)%vehicles.length],len)-(v.length+leader.length)/2-(turning?19:3.4);
    let limit=Math.min(v.cruise,Math.sqrt(Math.max(0,2*2.3*gap+leader.speed**2)));
    let cap=Math.max(0,gap), reason=limit<v.cruise-.5 || gap<v.speed*1.2?'following':'cruise';
    if(v.release!==null) {
      if(time<v.release) {v.speed=0; v.brake=.55; v.reason='dwell'; continue;}
      v.origin=v.stops[v.next].name;
      v.next=(v.next+1)%v.stops.length;
      v.release=null; schedule(v,r,time);
    }
    // The ordered queue cannot overtake. Its immediate leader therefore
    // controls admission until its centre has passed the buffered exit.
    const leaderStation=positions[(i+1)%vehicles.length];
    for(const zone of r.singleVehicleTurns) {
      if(forward(zone.entry,leaderStation,len)>=zone.length) continue;
      const toEntry=forward(v.s,zone.entry,len);
      if(toEntry>50) continue;
      const room=Math.max(0,toEntry-.2);
      cap=Math.min(cap,room);
      limit=Math.min(limit,Math.sqrt(2*1.8*room));
      reason='following';
    }
    let stopDistance=Infinity;
    if(v.stops.length) {
      stopDistance=forward(v.s,v.stops[v.next].s,len);
      const approach=Math.sqrt(2*1.6*stopDistance);
      if(approach<limit){limit=approach;reason='approach';}
      cap=Math.min(cap,stopDistance);
    }
    for(const [a,b] of r.turns) {
      if(forward(a,v.s,len)<=b-a || forward(v.s,a,len)<20) limit=Math.min(limit,4.1);
    }
    for(const gate of r.gates) {
      const ahead=forward(v.s,gate.s,len);
      if(ahead>48 || v.gate) continue;
      const offset=r.gates.indexOf(gate)*24;
      const green=mod(time+offset,48)<19;
      if(ahead<16 && green && !leases.has(gate.zone) && gap>16) {
        leases.set(gate.zone,v.id);v.gate=gate;
      } else if(!green || leases.has(gate.zone) || gap<=16) {
        cap=Math.min(cap,Math.max(0,ahead-.1));
        limit=Math.min(limit,Math.sqrt(2*2.1*cap));reason='signal';
      }
    }
    const precedingSpeed=v.speed;
    const speed=clamp(limit,Math.max(0,v.speed-2.8*dt),v.speed+1.65*dt);
    const step=Math.min(cap,dt*(speed+v.speed)/2);
    v.s=mod(v.s+step,len);v.speed=Math.min(speed,step/dt+.02);v.reason=reason;
    if(stopDistance-step<.025 && cap+.025>=stopDistance) {
      v.s=v.stops[v.next].s;v.speed=0;v.reason='dwell';
      v.release=Math.max(time+(v.kind==='bus'?9:6),v.scheduledSeconds??0);
    }
    v.brake=clamp((precedingSpeed-v.speed)/dt/2.6,0,1);
  }
}

// The road is static. Two cached metre stations keep the four wheel queries
// off the display-frame path while the clock, doors and lane offsets continue.
function wheelSample(vehicle,route,sample,station){
  const cache=vehicle.wheelSamples??=[{},{}];
  const pose=cache[station%2];
  if(pose.station===station)return pose;
  pose.station=station;
  const p=sample(station),front=sample(station+1.8),rear=sample(station-1.8);
  pose.x=p.x;pose.z=p.z;pose.lateral=p.y;
  pose.heading=Math.atan2(front.x-rear.x,rear.z-front.z);
  const bus=vehicle.kind==='bus';
  const fitted=bus ? fitWheelPlane(pose,route.wheelHeight,3.28,-3.38,1.18)
    : fitWheelPlane(pose,route.wheelHeight);
  if(!fitted){
    pose.altitude=p.y;pose.roll=0;
    pose.pitch=Math.atan2(front.y-rear.y,Math.hypot(front.x-rear.x,front.z-rear.z));
  } else if(bus){
    // The 14-sided tyres have their lowest two vertices either side of nadir.
    pose.altitude-=.545-.51*Math.cos(Math.PI/14);
  }
  return pose;
}

export function createRoadModel(roads) {
  let groups=[],now=null,tick=0,rows=[],byId=new Map();
  function publish(alpha) {
    rows=[];
    for(const {r,vehicles} of groups) for(const v of vehicles) {
      const len=r.path.length;
      const s=mod(v.previousS+alpha*forward(v.previousS,v.s,len),len);
      const sample=(d)=>{
        let nearest=Infinity;
        for(const stop of v.stops)nearest=Math.min(nearest,Math.abs(mod(stop.s-d+len/2,len)-len/2));
        const t=clamp(1-nearest/27,0,1), blend=t*t*(3-2*t);
        const lateral=r.curb*blend-(v.kind==='taxi'?.6*(1-blend):0);
        const p=r.path.sample(mod(d,len));
        return {x:p.x-p.uz*lateral,z:p.z+p.ux*lateral,y:p.y};
      };
      const p=sample(s), a=sample(s-1.8), b=sample(s+1.8);

      let altitude=p.y,roll=0,pitch=Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z));
      if(r.hasWheelSurface?.(p.x,p.z)){
        const station=Math.floor(s), t=s-station;
        const left=wheelSample(v,r,sample,station),right=wheelSample(v,r,sample,station+1);
        altitude=left.altitude+(right.altitude-left.altitude)*t;
        pitch=left.pitch+(right.pitch-left.pitch)*t;
        roll=left.roll+(right.roll-left.roll)*t;
      }
      const heading=Math.atan2(b.x-a.x,a.z-b.z), nextStop=v.stops[v.next]?.name??'';
      const status={cruise:v.kind==='taxi'?'巡游':'行驶',following:'跟车减速',signal:'路口让行',approach:'减速靠站',
        dwell:v.kind==='bus'?'停站上下客':nextStop.includes('上客')?'靠边上客':'靠边落客'}[v.reason];
      const direction=v.stops[v.next]?.direction;
      rows.push({id:v.id,mode:v.kind,lineNumber:r.number,label:v.label,route:(v.kind==='bus'?r.number+'路 · ':'')+r.street+'（演示区段）',
        origin:v.origin,nextStop,direction,currentStop:v.reason==='dwell'?nextStop:null,
        status:direction?status+' · 往'+direction:status,phase:v.reason,speed:v.speed,heading,x:p.x,z:p.z,altitude,roll,
        pitch,length:v.length,
        queued:(v.reason==='following' || v.reason==='signal') && v.speed<3.2,
        brake:Math.max(v.brake,v.speed<.4 && v.reason!=='cruise'?.55:0),bank:0,verticalSpeed:0,active:true,grounded:true,
        followable:v.kind!=='car',scheduledSeconds:v.scheduledSeconds??null,station:s,corridor:r.key,
        junction:v.gate?.zone??null,clockSeconds:now});
    }
    byId.clear();
    for(const row of rows)byId.set(row.id,row);
  }
  function update(time) {
    if(!Number.isFinite(time) || time===now) return;
    if(now===null || time<now-.001 || time-now>60) {
      tick=Math.floor(time/tickSeconds);
      groups=initialise(roads,tick*tickSeconds);
    }
    // A single deterministic simulation runs at 8 Hz. Interpolate the last
    // metre interval for steering-camera frames between two clock ticks.
    const target=Math.ceil(time/tickSeconds);
    while(tick<target) {
      tick++;
      for(const group of groups) simulate(group,tickSeconds,tick*tickSeconds);
    }
    now=time;
    publish(clamp(1+(time-tick*tickSeconds)/tickSeconds,0,1));
  }
  function provider(mode) {
    const getVehicles=()=>rows.filter(v=>v.mode===mode);
    return {getVehicles,getTarget:id=>byId.get(id)?.mode===mode?byId.get(id):null,
      getTimetable:()=>mode==='bus'?getVehicles().map(v=>({...v,label:v.label+' · 演示班表'})):[]};
  }
  return {update,getAll:()=>rows,getActiveEntities:()=>rows.filter(v=>v.followable),
    getTarget:id=>byId.get(id)??null,bus:provider('bus'),taxi:provider('taxi')};
}
