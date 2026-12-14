import {residentFerryTerminals} from './resident-ferry-layout.js';

// Regular departures effective 2026-11-16, in local minutes. Extra sailings,
// vessel assignments and paths are illustrative and never use live AIS.
export const nightFerrySource='https://xmferry.com/mtjjt/shmldmt/hxjpj/30626.htm';
const mainland=[360,390,1070,1100,1130,1160,1190,1230,1270,1310,1350,1390,1425];
const island=[375,420,1080,1110,1140,1170,1200,1240,1280,1320,1360,1400,1440];
const names=['ferry-sanqiutian-night','ferry-sanqiutian-extra'];
export const nightFerryFleet=names.map(id=>({id,variant:1}));

export function createNightFerry(sailingTrack,sampleLeg,san){
  const pier=residentFerryTerminals.lunduHall2;
  const hall={...pier,name:pier.label};
  const terminals=[hall,san];
  const route=hall.name+' ⇄ '+san.name;
  const tracks=[
    sailingTrack(hall,san,[[-5916,2532],[-5952,2545],[-5990,2680],[-5985,2840],[-5960,2965]],
      [[-50,60],[-57,44],[-57,27],[-50,13],[-38,5],[-22,1],[-9,0]],[[9,0],[22,3],[32,11],[37,23],[36,36],[28,49],[13,60],[-6,67],[-28,70]],san.heading,hall.heading),
    sailingTrack(san,hall,[[-6103,2820],[-6090,2700],[-6030,2580],[-5948,2491]],
      [[-69,47],[-43,11],[-20,1],[-9,0]],undefined,hall.heading,san.heading),
  ];
  const plans=[mainland.flatMap((m,i)=>[[m,0],[island[i],1]]),[[440,1]]];
  // The midnight return belongs to the previous operating day. Build two
  // adjacent days on either side so fast-forward and seeking share one pose.
  const schedules=plans.map(plan=>[-1,0,1].flatMap(day=>plan.map(([minute,direction])=>{
    const start=(day*1440+minute)*60;
    return {start,end:start+420,direction,track:tracks[direction]};
  })));
  return seconds=>{
    const base=Math.floor(seconds/86400)*86400,now=seconds-base;
    return schedules.map((legs,i)=>{
      const next=legs.findIndex(leg=>now<leg.end);
      const leg=legs[next],previous=legs[next-1];
      const same=previous && previous.track.to===leg.track.from;
      const berth=same && now-previous.end<=60;
      const departing=leg.start-now<=90;
      const turn=same && leg.start-previous.end<=12*60;
      const active=!!(departing||turn||berth);
      const motion=berth && !departing ? previous : leg;
      const from=terminals[leg.direction],to=terminals[1-leg.direction];
      return sampleLeg(motion,now,{
        id:names[i],label:i?'三丘田早班加开':'三丘田早晚航线',serviceKind:'tourist-night',route,
        origin:from.name,nextStop:to.name,originView:from.viewId,nextStopView:to.viewId,
        scheduledSeconds:base+leg.start,endSeconds:base+leg.end,
      },active);
    });
  };
}
