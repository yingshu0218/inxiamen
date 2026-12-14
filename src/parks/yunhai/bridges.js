import {measuredPath} from '../../measured-path.js';
import {islandWays,roadDeckHeight} from '../../island-road-surface.js';
import east from './hubian-east.json' with {type:'json'};

// Stations follow the existing surveyed direction of each way. Design
// dimensions identify the structure; model abutment stations are estimated.
export const yunhaiBridges = {
  buyun: {name:'步云桥',way:'895819351',main:[42,132],span:90,width:4.4,depth:.62,kind:'truss'},
  yuanshan: {name:'园山桥',way:'895819338',main:[393,485.3],span:92.3,width:4.4,depth:.80,kind:'arch',
    roads:[913386130,521561655],windows:[[412,461]]},
  wuling: {name:'五岭桥',way:'895819334',main:[1102,1186],span:84,width:4.2,depth:1.04,kind:'rail',
    rail:[1140.3,1145.8],windows:[[1127,1159]]},
  jinshang: {name:'金尚桥',way:'895819332',main:[22,92.5],span:70.5,width:4.8,depth:.77,kind:'suspension',
    roads:[438588388,128827139],windows:[[34,76]]},
  guanhu: {name:'观湖台',way:'1231732567',main:[144,227.3],span:83.3,width:4.4,depth:.72,kind:'tower',
    roads:[177861873,177694926],windows:[[163,207]],shared:true,towerStation:138,towerHeight:25},
};

export const guanhuEastJunction = [3142.7,-2463.2];
export const guanhuShoreExits = ['1231732561','1231732558'].map(id=>east.find(row=>row[0]===id)[2][0]);

const ids = new Set([913386130,521561655,177498692,177694906,438588388,128827139,177861873,177694926]);
const crossingRoads = islandWays.filter(w=>ids.has(w.id)).map(way=>({way,path:measuredPath(way.points)}));
export const bridgesByWay = new Map(Object.values(yunhaiBridges).map(bridge=>[bridge.way,bridge]));

export function roadClearanceAt(geo,bridge,row) {
  let high=-Infinity;
  for(const {way,path} of crossingRoads){
    if(!bridge.roads?.includes(way.id))continue;
    const p=path.nearest(row.x,row.z);
    const reach=way.width/2+bridge.width/2+2;
    if(p.distance>reach)continue;
    const {x,z}=path.sample(p.s);
    high=Math.max(high,roadDeckHeight(geo,way,p.s,x,z));
  }
  return high;
}

// The shared Guanhu deck is still owned by the Linhai path renderer. This
// constraint includes the deepest tension member as well as the box soffit.
export function guanhuMinimumDeckHeight(geo,row) {
  const b=yunhaiBridges.guanhu;
  return roadClearanceAt(geo,b,row)+5.25+2.55;
}
