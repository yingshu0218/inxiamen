import { residentFerryServices, residentFerryTerminals } from './resident-ferry-layout.js';

const daySeconds=86400;
const definitions = [
  {key:'pianoDay', id:'resident', label:'厦鼓居民专线', hulls:2},
  {key:'westDay', id:'first-wharf', label:'第一码头居民专线', hulls:2},
  {key:'pianoOvernight', id:'overnight', label:'钢琴码头通宵航线', hulls:1},
];
const suffix=(service,hull)=>'ferry-'+service.id+'-'+(hull+1);
export const residentFerryFleet = definitions.flatMap(service=>
  Array.from({length:service.hulls},(_,hull)=>({id:suffix(service,hull),variant:0})));

function buildPlan(service, times) {
  const boats=Array.from({length:service.hulls},()=>[]);
  const events=times.flatMap((minutes,direction)=>minutes.map(minute=>({direction,start:minute*60})))
    .sort((a,b)=>a.start-b.start);
  const {terminals,tracks,travelSeconds}=service;
  for(const event of events) {
    const {direction,start}=event;
    const origin=terminals[direction], destination=terminals[1-direction];
    // Prefer the hull already at that terminal. At a day's sparse edges,
    // dispatch a reserve alongside the boarding berth on its next assignment.
    const same=boats.find(legs=>legs.at(-1)?.to===origin && legs.at(-1).end<=start);
    const idle=boats.find(legs=>!legs.length);
    const boat=same ?? idle ?? boats.filter(legs=>legs.at(-1).end<=start)
      .sort((a,b)=>a.at(-1).end-b.at(-1).end)[0];
    if(!boat)throw new Error('Unassigned ferry departure '+service.key+' '+start);
    boat.push({start,end:start+travelSeconds,from:origin,to:destination,track:tracks[direction]});
  }
  return boats;
}

// Simulated empty repositioning between the existing passenger berths.
// Keep the last day boat away from the shared Piano berth while the overnight
// service runs, then bring it back before the first published day departure.
function pianoTurnaround(service, previous, next, now) {
  const [hall,piano]=service.terminals;
  const clearStart=previous.end+120;
  const readyStart=next.start-14*60;
  if(now<clearStart || now>=readyStart+service.travelSeconds) return null;
  const toHall=now<clearStart+service.travelSeconds;
  const start=toHall ? clearStart : readyStart;
  return {start,end:start+service.travelSeconds,from:toHall ? piano : hall,to:toHall ? hall : piano,
    track:service.tracks[toHall?1:0]};
}

function dateMonth(date, days=0) {
  return new Date(Date.parse(date+'T00:00:00Z')+days*daySeconds*1000).getUTCMonth()+1;
}

export function createResidentFerrySampler(sailingTrack, sampleLeg) {
  const services=definitions.map(definition=>{
    const layout=residentFerryServices[definition.key];
    const terminals=layout.endpoints.map(key=>{
      const terminal=residentFerryTerminals[key];
      return {...terminal,name:terminal.label};
    });
    const fallback=residentFerryServices.pianoDay;
    const overnight=definition.key==='pianoOvernight';
    const channel=definition.key==='westDay' ? [[-6260,1810],[-6520,1930],[-6780,2340],...layout.channel.slice(2)] :
      overnight ? [[-5882,2540],[-5870,2630],[-5800,2740],...fallback.channel.slice(1,-1),[-5587,3420],[-5594,3450],[-5610,3460]] : layout.channel;
    // Back clear of Hall 2 before turning south, away from the laid-up boat at Hall 1.
    const departure=overnight ? [[-7,1],[-24,9],[-39,28],[-43,51]] : layout.departure;
    const reverseChannel =
      definition.key==='pianoDay' ? [...fallback.reverseChannel.slice(0,3),[-5900,2670],[-5895,2610],[-5878,2573],[-5858,2559]] :
      definition.key==='pianoOvernight' ? [...fallback.reverseChannel.slice(0,3),[-5910,2640],[-5918,2580],[-5905,2543],[-5890,2510]] :
      [[-7310,3270],[-7410,3220],[-7490,3110],...layout.reverseChannel.slice(2)];
    const tracks=[
      sailingTrack(terminals[0],terminals[1],channel ?? fallback.channel,layout.approach,departure,terminals[1].heading,terminals[0].heading),
      sailingTrack(terminals[1],terminals[0],reverseChannel ?? fallback.reverseChannel,
        layout.reverseApproach ?? fallback.reverseApproach,layout.reverseDeparture,terminals[0].heading,terminals[1].heading),
    ];
    // The published 10-minute peak headway includes a short berth interval.
    // Model 9 minutes on the steel-piano route and 15 minutes on the west route.
    const service={...definition, months:layout.winterMonths, kind:layout.kind, terminals, tracks,
      travelSeconds:60*(layout.crossingMinutes===10 ? 9 : layout.crossingMinutes)};
    service.winter=buildPlan(service,layout.winterMinutesByDirection ?? layout.minutesByDirection);
    service.summer=layout.summerMinutesByDirection ? buildPlan(service,layout.summerMinutesByDirection) : service.winter;
    return service;
  });

  let scheduleDay,scheduleDate,allShips;
  function getDay(localSeconds,date) {
    const day=Math.floor(localSeconds/daySeconds);
    if(scheduleDay===day && scheduleDate===date)return allShips;
    scheduleDay=day;
    scheduleDate=date;
    allShips=services.flatMap(service=>{
      const route=service.terminals.map(t=>t.name).join(' ⇄ ');
      const legsByDay=[-1,0,1].map(offset=>{
        const month=dateMonth(date,offset);
        const boats=!service.months || service.months.includes(month) ? service.winter : service.summer;
        const base=(day+offset)*daySeconds;
        return boats.map(legs=>legs.map(leg=>({...leg,start:base+leg.start,end:base+leg.end})));
      });
      return Array.from({length:service.hulls},(_,hull)=>({
        id:suffix(service,hull), label:service.label+' '+(hull+1)+'号', service,
        route, serviceKind:service.kind, legs:legsByDay.flatMap(boats=>boats[hull]),
      }));
    });
    return allShips;
  }

  return (localSeconds,date) => {
    const rows=getDay(localSeconds,date).map(({id,label,route,serviceKind,legs,service})=>{
      const index=legs.findIndex(leg=>localSeconds<leg.end);
      if(index<0)return null;
      const leg=legs[index], previous=legs[index-1];
      const elapsed=localSeconds-leg.start;
      const moving=elapsed>=0;
      const leavingSoon=elapsed>=-90;
      const justArrived=previous && previous.to===leg.from && localSeconds-previous.end<=30*60;
      const from=leg.from.name, to=leg.to.name;
      const dimensions={id,label,route,serviceKind,origin:from,nextStop:to,
        scheduledSeconds:leg.start,endSeconds:leg.end,originView:leg.from.viewId,nextStopView:leg.to.viewId};
      const pianoOvernightGap=service.key==='pianoDay' && previous?.to===service.terminals[1] &&
        leg.from===previous.to && leg.start-previous.end>=2*3600;
      const shift=pianoOvernightGap ? pianoTurnaround(service,previous,leg,localSeconds) : null;
      const motion=shift ?? leg;
      const readyAtPiano=pianoOvernightGap && elapsed>=-5*60;
      const active=moving||leavingSoon||!!justArrived||!!shift||!!readyAtPiano;
      const row=sampleLeg(motion,localSeconds,dimensions,active);
      if(shift) {
        row.repositioning=localSeconds>=shift.start;
        if (!row.repositioning) row.status='停航停泊';
        else row.status='空船调位 · '+(row.movement==='moored' ? '待离泊' : row.status);
      } else if(pianoOvernightGap && !readyAtPiano) {
        row.status='末班到达 · 清客';
      }
      row.berthReservation=row.movement==='moored' && active ? row.stop : null;
      row.motion=motion;
      row.priority=leg.start-localSeconds;
      return row;
    }).filter(Boolean);
    // During a dispatch overlap, reserve the one physical position for the
    // next departing hull; an inactive relief ship still has a timetable row.
    const passingBerths=new Set(rows.flatMap(row=>{
      if(row.movement==='approaching' && row.motion.end-localSeconds<45) return [row.motion.to.name];
      if(row.movement==='departing' && localSeconds-row.motion.start<45) return [row.motion.from.name];
      return [];
    }));
    const occupied=new Map();
    function release(row) {
      row.active=row.followable=false;
      row.status='计划 · 待靠泊';
    }
    for(const row of rows) {
      if(!row.berthReservation)continue;
      const other=occupied.get(row.berthReservation);
      if(passingBerths.has(row.berthReservation) || (other && other.priority<=row.priority)) {
        release(row);
      } else {
        if(other) release(other);
        occupied.set(row.berthReservation,row);
      }
    }
    return rows.map(({motion,berthReservation,priority,...row})=>row);
  };
}
