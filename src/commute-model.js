import { createIslandRoadNetwork } from './island-road-network.js';
import { commuteDemoDate } from './commute-views.js';

// Directed through-traffic at representative bridge merges. All rates and
// capacities below are game values. Positions are metres along each lane.
const daySeconds=86400, step=.5, history=34*60;
const mod=(x,len)=>((x%len)+len)%len;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const referenceDay=Math.floor(Date.parse(commuteDemoDate)/86400000);
const vehicleLength=[4.55,4.75,4.30,4.85,4.62];
const vehicleGap=2.35;
export const maxLaneCars=135;
const maxQueueMetres=950;

// Times are local minutes. Each peak is [rise start, full demand, decline start,
// end, strength]. Every pair is directed, including the slack counter-flow.
const timing={
  'haicang-out':[[1005,1085,1125,1210,1],[428,475,502,555,.34]],
  'haicang-in':[[427,464,501,560,.85],[1025,1103,1140,1220,.83]],
  'jimei-in':[[415,455,504,572,1],[1018,1080,1110,1178,.38]],
  'jimei-out':[[440,474,510,570,.26],[1020,1092,1130,1210,.94]],
  'xiamen-in':[[425,470,510,570,.82],[1040,1098,1130,1215,.36]],
  'xianyue-west':[[423,466,516,565,1],[1015,1087,1123,1180,.82]],
  'xianyue-east':[[1017,1078,1134,1193,1],[437,480,513,555,.51]],
  'xiamen-out':[[430,482,504,550,.27],[1008,1084,1128,1201,.92]],
};

const bridgeSections=[
  {id:'haicang',name:'海沧大桥',roadName:'海沧大桥车流',offsets:[2.9,7.18,11.68],forward:'in',meters:{in:-265,out:485}},
  {id:'jimei',name:'集美大桥',roadName:'集美大桥车流',forward:'in',meters:{in:525,out:-280}},
  {id:'xiamen',name:'厦门大桥',roadName:'厦门大桥车流',forward:'out',meters:{in:-350,out:530}},
];

export const commuteRoadNames=new Set(bridgeSections.map(s=>s.roadName));

function localDay(date){
  const parsed=Date.parse(date);
  return Number.isFinite(parsed)?Math.floor(parsed/86400000):referenceDay;
}

function peakAt(id,minutes,workday) {
  let peak=0;
  for(const [first,full,ease,last,strength] of timing[id]){
    const amount=smooth((minutes-first)/(full-first))*smooth((last-minutes)/(last-ease));
    peak=Math.max(peak,strength*amount);
  }
  return peak*(workday?1:.35);
}

export function makeCommuteSections(roads,geo){
  const bridges=bridgeSections.flatMap(def=>{
    const road=roads.find(r=>r.name===def.roadName);
    if(!road)return [];
    return ['in','out'].map(direction=>{
      const sign=direction===def.forward?1:-1, length=road.length;
      const at=def.meters[direction], bottleneck=at<0?length+at:at;
      const lanes=(def.offsets??road.carOffsets).map((offset,i)=>{
        const laneCenter=(road.carCenter??0)+sign*offset;
        const sample=s=>{
          const station=clamp(s/length,0,1);
          const p=road.step(sign>0?station:1-station);
          const [x,y,z]=road.at(p,laneCenter);
          return {x,y,z,heading:Math.atan2(sign*p.rz,sign*p.rx)};
        };
        return {i,sample,cap:bottleneck+(i-1)*13,cruise:15.1-(i===0?.9:0)};
      });
      return {id:def.id+'-'+direction,label:def.name+(direction==='in'?'进岛':'出岛'),direction,length,bottleneck,lanes};
    });
  });
  if(!geo)return bridges;
  // Both carriageways use the existing restrictions and deck heights.
  const network=createIslandRoadNetwork(geo);
  function arterial(direction,label,first,length,bottleneck){
    const id='xianyue-'+direction;
    const lanes=[0,1].map(i=>{
      const path=network.corridor(id,i);
      const sample=s=>path.sample(first+clamp(s,0,length));
      return {i,sample,cap:bottleneck+i*17,cruise:15.6};
    });
    return {id,label,direction,length,bottleneck,lanes};
  }
  return [...bridges,arterial('east','仙岳路东段往五通',7800,1920,1625),
    arterial('west','仙岳路东段往枋湖',75,1950,1580)];
}

function createLane(section,lane){
  return {...lane,section,cars:[],credit:0,serial:0,nextThrough:-Infinity,
    queueCount:0,queueLength:0,passes:[],demand:0};
}

function tickLane(lane,time,minutes,workday){
  const {section,cars,cap,cruise,i}=lane;
  const tail=lane.cars.at(-1);
  const pressure=peakAt(section.id,minutes,workday)*(i===2?.60:i===1?.90:1);
  const daytime=smooth((minutes-335)/100)*smooth((1340-minutes)/120);
  const demand=mix(.031,.071,daytime)+.177*pressure;
  lane.demand=demand;
  lane.credit=Math.min(1,lane.credit+step*demand);

  // This is fluctuating merge capacity. Stagger the larger gaps between lanes
  // so traffic keeps advancing in adjacent lanes during heavy demand.
  const mergePhase=mod(time+i*29+(section.direction==='in'?13:0),96);
  const constrained=pressure>.18 && mergePhase<19*pressure;
  let leader=null;
  let queueCount=0,queueTail=cap;
  for(const car of cars){
    car.previous=car.s;
    const before=car.speed;
    const gap=leader?leader.previous-car.s-(leader.length+car.length)/2-vehicleGap:Infinity;
    let distance=Math.max(0,gap);
    let target=Math.min(cruise,Math.sqrt(Math.max(0,2*2.3*gap+(leader?.oldSpeed??0)**2)));
    // Follow the bottleneck's passing capacity without inventing a signal on the bridge.
    const toCap=cap-car.s;
    const near=toCap>=0 && toCap<155;
    if(near && pressure>.12){
      const slow=1-smooth(toCap/112);
      target=Math.min(target,mix(cruise,cruise*(1-.69*pressure),slow));
      if(constrained || time<lane.nextThrough){
        distance=Math.min(distance,Math.max(0,toCap-.22));
        target=Math.min(target,Math.sqrt(2*2.4*Math.max(0,toCap-.22)));
      }
    }
    const speed=clamp(target,Math.max(0,before-3.4*step),before+1.55*step);
    const moved=Math.min(distance,(before+speed)*step/2);
    car.s+=moved;
    car.speed=Math.min(speed,moved/step);
    car.oldSpeed=before;
    car.brake=clamp((before-car.speed)/step/2.6,0,1);
    car.queued=toCap>=0 && toCap<maxQueueMetres && car.speed<3.2 && (toCap<20 || gap<23);
    if(car.queued){queueCount++;queueTail=Math.min(queueTail,car.s);}
    if(car.previous<cap && car.s>=cap){
      lane.nextThrough=time+mix(1.9,5.2,pressure);
      lane.passes.push(time);
    }
    leader=car;
  }
  while(cars[0]?.s>section.length+5)cars.shift();
  if(lane.credit>=1 && cars.length<maxLaneCars && (!tail || tail.s>19)){
    const number=++lane.serial;
    const length=vehicleLength[(number+i)%vehicleLength.length];
    cars.push({serial:number,id:'commute:'+section.id+':'+i+':'+number,s:0,previous:0,speed:cruise,oldSpeed:cruise,
      brake:0,queued:false,length});
    lane.credit=0;
  }
  while(lane.passes[0]<time-300)lane.passes.shift();
  lane.queueCount=queueCount;
  lane.queueLength=queueCount?cap-queueTail:0;
}

export function createCommuteModel(sections) {
  const lanes=sections.flatMap(section=>section.lanes.map(lane=>createLane(section,lane)));
  let tick=null,time=null,alpha=1,dayNumber=null;
  function advance(target){
    while(tick<target){
      tick++;
      const t=tick*step;
      const minutes=mod(t,daySeconds)/60;
      const weekday=mod(Math.floor(t/daySeconds)+4,7);
      const workday=weekday!==0 && weekday!==6;
      for(const lane of lanes)tickLane(lane,t,minutes,workday);
    }
  }
  function update(seconds, date){
    if(!Number.isFinite(seconds))return;
    const day=date?localDay(date):referenceDay+Math.floor(seconds/daySeconds);
    const current=day*daySeconds+mod(seconds,daySeconds);
    if(current===time)return;
    const target=Math.ceil(current/step);
    if(tick===null || current<time || current-time>25){
      tick=target-Math.ceil(history/step);
      for(const lane of lanes){
        lane.cars.length=0;
        lane.credit=lane.i*.27;
        lane.serial=tick;
        lane.passes.length=0;
        lane.nextThrough=-Infinity;
      }
    }
    advance(target);
    time=current;dayNumber=day;
    alpha=clamp(1+(current-target*step)/step,0,1);
  }
  function getVehicles(eye,radius=Infinity,spatial=false){
    const rows=[],radius2=radius**2;
    for(const lane of lanes)for(const car of lane.cars){
      const station=mix(car.previous,car.s,alpha);
      if(station>lane.section.length)continue;
      const p=lane.sample(station);
      if(eye){
        const dy=spatial ? (eye.y??p.y)-p.y : 0;
        if((p.x-eye.x)**2+(p.z-eye.z)**2+dy*dy>radius2)continue;
      }
      const a=lane.sample(station-2),b=lane.sample(station+2);
      rows.push({id:car.id,serial:car.serial,section:lane.section.id,direction:lane.section.direction,lane:lane.i,mode:'car',
        x:p.x,altitude:p.y,z:p.z,heading:Math.atan2(b.x-a.x,a.z-b.z),pitch:Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z)),
        station,speed:car.speed,brake:Math.max(car.brake,car.queued && car.speed<.4?.58:0),queued:car.queued,
        queueIntensity:clamp(lane.queueLength/420,0,1),length:car.length});
    }
    return rows;
  }
  function getSections() {
    return sections.map(section=>{
      const group=lanes.filter(lane=>lane.section===section);
      const around=group.flatMap(lane=>lane.cars.filter(car=>car.s>=lane.cap-maxQueueMetres && car.s<lane.cap+120));
      const queued=group.reduce((n,lane)=>n+lane.queueCount,0);
      const bottleneck=section.lanes[1].sample(section.bottleneck);
      return {id:section.id,label:section.label,direction:section.direction,dayNumber,vehicles:around.length,
        queued,congested:queued>=5,queueMetres:Math.max(...group.map(lane=>lane.queueLength)),x:bottleneck.x,altitude:bottleneck.y,z:bottleneck.z,
        approachMetres:maxQueueMetres+120,meanKmh:around.length?3.6*around.reduce((n,v)=>n+v.speed,0)/around.length:null,
        vehiclesLast5min:group.reduce((n,lane)=>n+lane.passes.length,0),
        arrivalsPerMinute:60*group.reduce((n,lane)=>n+lane.demand,0)};
    });
  }
  return {update,getVehicles,getSections};
}
