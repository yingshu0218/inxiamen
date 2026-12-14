import { neicuoao, pianoWharf, plan as gulangyu } from './gulangyu-layout.js';
import { plan as downtown } from './old-town-layout.js';

const base = 'https://xmferry.com';
export const residentFerrySources = Object.freeze({
  piano: base+'/hxjpj/shm/hx/21063.htm',
  firstWharf: base+'/hxjpj/shm/hx/30619.htm',
  overnight: base+'/hxjpj/shm/hx/21062.htm',
  firstWharfRelocation: base+'/xwzx/zxgg/28699.htm',
  residentRules: base+'/hxjpj/shm/gd/',
  touristUpdate: base+'/xwzx/zxgg/32753.htm',
});

const [floatA, floatB] = [[-6079.7,1725.1],[-6086.5,1784.7]];
const angle = Math.atan2(floatB[1]-floatA[1],floatB[0]-floatA[0]);
export const firstWharfLayout = {
  angle, floatSize:[60,15], floatCenter:[-6075.65,1755.75],
  entry:[-5908,1776.6], transfer:[-5888,1747.5],
  shoreWalk:[[-5911,1776.5],[-6022,1764]],
  outerDeck:[[-6043.3,1786.2],[-6034.9,1711],[-6009.2,1713.8],[-6011.5,1751.2],[-6018.1,1789]],
  floatBridges:[[[-6037.7,1738],[-6066.1,1734.8]],[[-6040.5,1752.9],[-6067.7,1749.8]]],
  landingHeight:3.7, floatHeight:1.48,
};

function berth(label, viewId, access, position, alongAngle, float) {
  const along=[Math.cos(alongAngle),Math.sin(alongAngle)], seaward=[-along[1],along[0]];
  return {label,viewId,access,position,along,seaward,float,heading:Math.atan2(along[0],-along[1]),
    point:(alongMetres,seaMetres)=>[
      position[0]+along[0]*alongMetres+seaward[0]*seaMetres,
      position[1]+along[1]*alongMetres+seaward[1]*seaMetres,
    ]};
}

function lujiangBerth(hall, key, index, access){
  const ring=downtown.pontoons[index], a=ring[0], b=ring.at(-1);
  const heading=Math.atan2(b[1]-a[1],b[0]-a[0]);
  const p=[(a[0]+b[0])/2-Math.sin(heading)*6.7,(a[1]+b[1])/2+Math.cos(heading)*6.7];
  return berth('厦门轮渡码头'+hall+'号厅',key,access,p,heading,ring);
}

export const residentFerryTerminals = {
  lunduHall1:lujiangBerth(1,'ferry-resident-hall',1,[-5727.7,2525.5]),
  lunduHall2:lujiangBerth(2,'ferry',0,[-5751.7,2494.3]),
  piano:berth('鼓浪屿钢琴码头','piano-wharf',[-5742.6,3452.7],pianoWharf.xy(1,49.7),pianoWharf.angle,gulangyu.piano.pontoons[1]),
  firstWharf:berth('厦门第一码头','first-wharf-ferry',firstWharfLayout.entry,[-6071,1792.6],angle-Math.PI/2,firstWharfLayout),
  neicuoao:berth('鼓浪屿内厝澳码头','neicuoao',neicuoao.xy(0,-55),neicuoao.xy(-23,14.6),neicuoao.angle,gulangyu.neicuoao.pontoon),
};
residentFerryTerminals.lunduHall2.requiresStaticBerthClearance = true;
residentFerryTerminals.neicuoao.minimumAlongSeparationFromStatic = 39;

// Local minutes relative to service day. A terminal departure after midnight
// at the end of the operating day can be >= 1440.
const every = (first,last,interval)=>Array.from({length:1+Math.floor((last-first)/interval)},(_,i)=>first+i*interval);
const pianoDay = [
  ...every(360,405,15), ...every(420,530,10), ...every(540,1005,15),
  ...every(1020,1100,10), ...every(1110,1260,15),
];
const westDay=every(420,1020,60), westReturn=every(460,1000,60);

export const residentFerryServices = {
  pianoDay: {
    kind:'resident', endpoints:['lunduHall1','piano'], source:residentFerrySources.piano, crossingMinutes:10,
    minutesByDirection:[[345,...pianoDay,...every(1280,1420,20),1470],[330,...pianoDay,...every(1270,1410,20),1440]],
    // Channel and short approaches are game waypoints, never AIS tracks.
    channel:[[-5715,2770],[-5740,2950],[-5740,3120],[-5608,3358],[-5601,3453]],
    reverseChannel:[[-5742,3240],[-5815,3090],[-5840,2880],[-5896,2664],[-5884,2535]],
    reverseApproach:[[-53,43],[-36,23],[-21,8],[-12,1.5]],
  },
  westDay: {
    kind:'resident', endpoints:['firstWharf','neicuoao'], source:residentFerrySources.firstWharf, crossingMinutes:15,
    winterMonths:[10,11,12,1,2,3,4,5],
    winterMinutesByDirection:[[...westDay,1060],[...westReturn,1060]],
    summerMinutesByDirection:[[...westDay,1080],[...westReturn,1060,1120]],
    channel:[[-6160,1950],[-6620,2250],[-7200,2630],[-7420,3060],[-7309,3300]],
    // A north-to-south landing on the west face of the existing float.
    approach:[[-65,38],[-40,15],[-22,1.7],[-9,0]],
    reverseChannel:[[-7450,3540],[-7570,3200],[-7490,2850],[-7040,2410],[-6360,2110],[-6170,1880]],
    reverseApproach:[[-68,34],[-39,13],[-22,4],[-9,0]],
    departure:[[-9,0],[-33,5],[-56,27]],
    reverseDeparture:[[-9,0],[-27,5],[-50,22]],
  },
  pianoOvernight: {
    kind:'overnight-public', endpoints:['lunduHall2','piano'], source:residentFerrySources.overnight, crossingMinutes:10,
    minutesByDirection:[every(45,285,60),every(60,300,60)],
  },
};

export const residentFerryViews = [
  {id:'first-wharf-ferry',name:'厦门第一码头 · BRT 与居民渡轮',
    x:-5976,z:1769,chartName:'厦门第一码头',focusHeight:6,fov:45,viewOnly:true,parent:'ferry',
    view:{x:-6098,z:1886,y:56},portraitView:{x:-6139,z:1920,y:73},portraitFovBoost:19},
  {id:'ferry-resident-hall',name:'厦门轮渡码头 · 1号居民候船厅',
    x:-5730,z:2539,focusHeight:7,fov:44,viewOnly:true,parent:'ferry',
    view:{x:-5667,z:2586,y:24},portraitView:{x:-5640,z:2601,y:32},portraitFovBoost:18},
];
