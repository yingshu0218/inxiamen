import { avenue } from './hubin-layout.js';
import { pavementHeightAt } from './road-pavement.js';
// All driving positions come from XM-005 lane 0, positive z south.
// Anchors select the appropriate carriageway even at opposite curb stops.
import { createIslandRoadNetwork } from './island-road-network.js';
import { neighborhoodCircuits } from './neighborhood-road-circuits.js';
const anchor=(name,x,z,ux,uz=0)=>({name,x,z,ux,uz});
const wrap=(s,length)=>((s%length)+length)%length;

function station(path,x,z,ux=0,uz=0) {
  let best=Infinity, at=0;
  const check=s=>{
    const p=path.sample(s), distance=(x-p.x)**2+(z-p.z)**2;
    if(p.ux*ux+p.uz*uz<0 || distance>=best) return;
    best=distance;at=s;
  };
  for(let s=0;s<path.length;s+=4)check(s);
  const seed=at;
  for(let s=Math.max(0,seed-4);s<=Math.min(path.length,seed+4);s+=.25)check(s);
  return at;
}

// At these two median openings the local crossing ways are outside XM-005's
// arterial graph. Fit only the turn between the measured carriageway ends.
function coastLoop(net) {
  const name='环岛南路',west=[-1575,5372],east=[1318,5078];
  const direction=(p,sign)=>anchor(name,...p,sign,0);
  const legs=[net.trip([direction(west,1),direction(east,1)]),
    net.trip([direction(east,-1),direction(west,-1)])];
  const pieces=[];
  for(const [i,leg] of legs.entries()) {
    pieces.push(leg);
    const a=leg.sample(leg.length), b=legs[1-i].sample(0);
    const reach=Math.hypot(b.x-a.x,b.z-a.z)*.66;
    const knots=[];
    for(let j=0;j<=20;j++) {
      const t=j/20,u=1-t;
      const component=(p,q,dp,dq)=>u**3*p+3*u*u*t*(p+dp*reach)+3*u*t*t*(q-dq*reach)+t**3*q;
      knots.push({x:component(a.x,b.x,a.ux,b.ux),z:component(a.z,b.z,a.uz,b.uz),y:a.y*u+b.y*t});
    }
    const arc=[0];
    for(let j=1;j<knots.length;j++)arc.push(arc[j-1]+Math.hypot(knots[j].x-knots[j-1].x,knots[j].z-knots[j-1].z));
    pieces.push({length:arc.at(-1),sample(s){
      const j=Math.max(1,arc.findIndex(n=>n>=s)),a=knots[j-1],b=knots[j],d=arc[j]-arc[j-1],t=(s-arc[j-1])/d;
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,ux:(b.x-a.x)/d,uz:(b.z-a.z)/d,turn:true};
    }});
  }
  const length=pieces.reduce((n,p)=>n+p.length,0);
  return {length,sample(s){
    for(const piece of pieces){if(s<=piece.length)return piece.sample(s);s-=piece.length;}
    return pieces[0].sample(0);
  }};
}

function route(key,number,street,path,curb,platforms,control) {
  if(!path)throw new Error('道路未连通 '+street);
  const termini={'29':['软件园','第一码头'],'30':['会展北公交场站','第一码头'],'58':['观音山梦幻世界','东渡公交场站']};
  const stops=platforms.map(([name,...p])=>({
    name,s:station(path,...p),direction:termini[number][(p[2]||p[3])>0?0:1]
  })).sort((a,b)=>a.s-b.s);
  const gates=control.map(([zone,...p])=>({zone,s:station(path,...p)}));
  // Mark tight bends independently of OSM way boundaries.
  const turns=[];
  for(let s=0;s<path.length;s+=5){
    const a=path.sample(wrap(s-5,path.length)),b=path.sample(wrap(s+5,path.length));
    if(a.ux*b.ux+a.uz*b.uz>.93)continue;
    if(turns.length && s-turns.at(-1)[1]<=5)turns.at(-1)[1]=s+3;
    else turns.push([s,s+3]);
  }
  // At the two Wenxing reversals the outbound and return tracks converge.
  // Reserve the bend plus 32 m of tangent at each end: both vehicle bodies
  // are clear before the following car can enter from the opposite heading.
  const singleVehicleTurns=key==='east'
    ? turns.map(([start,end])=>({entry:start-32,length:end-start+64}))
    : [];
  return {key,number,street,path,curb,turns,stops,gates,singleVehicleTurns};
}
const hubin=[
  ['广电中心',-2639,-632,1,0],['南湖公园东门',-2153,-153,0,1],
  ['南湖公园东门',-2162,-218,0,-1],['广电中心',-2634,-660,-1,0],
  ['七星路口',-3100,-514,-1,0],['七星路口',-3098,-497,1,0]
];
const coast=[
  ['珍珠湾',-1463,5425,1,0],['小白鹭艺术中心',-993,5518,1,0],['曾厝垵',-708,5715,1,0],
  ['曾山',-66,5921,1,0],['溪头下',1082,5387,1,0],['溪头下',1065,5372,-1,0],
  ['曾山',-74,5896,-1,0],['曾厝垵',-636,5744,-1,0],['小白鹭艺术中心',-869,5562,-1,0],['珍珠湾',-1447,5408,-1,0]
];
const lianqian=[
  ['龙山桥',194,134,1,0],['卧龙西路口',719,69,1,0],['卧龙晓城',1250,-39,1,0],
  ['卧龙晓城',1106,-50,-1,0],['卧龙西路口',680,66,-1,0],['龙山桥',193,116,-1,0]
];

// Pairs of directed edge IDs locate each background circuit. The shared road
// graph supplies the intervening ways, turn restrictions, lane widths and grade.
const background=[
  ['west','湖滨西路','1467507546/0/1','127162530/1/1'],
  ['north','金尚路','128827139/23/1','438588388/19/1'],
  ['huli','东渡路','510206230/0/1','472104822/0/1'],
  ['east','文兴东路 · 文兴西路','406438544/0/1','281236598/1/1','128827046/18/1']
];

export function roadCircuits(geo) {
  const net=createIslandRoadNetwork(geo);
  function loop(a,b){return net.trip([a,b,a]);}
  const h=loop(anchor('湖滨北路',-2735,-602,1,-.3),anchor('湖滨东路',-2280,-415,-.4,-1));
  const l=loop(anchor('莲前西路',75,120,1),anchor('莲前西路',1290,-64,-1));
  const roads=[
    route('hubin','58','湖滨北路 · 湖滨东路',h,.65,hubin,
      [['湖滨北路口',-2475,-678,1,0],['湖滨北路口',-2420,-661,0,-1]]),
    route('coast','29','环岛南路',coastLoop(net),.74,coast,
      [['龙虎山路口',-1062,5488,1,0],['龙虎山路口',-1006,5489,-1,0]]),
    route('lianqian','30','莲前西路',l,.75,lianqian,
      [['卧龙西路口',620,98,1,0],['卧龙西路口',680,66,-1,0]])
  ];
  // Offset stops and taxi pickup positions use their actual wheel footprints.
  // Limit this survey to the Hubin North carriageways and their two aprons.
  roads[0].hasWheelSurface=(x,z)=>x>-3140 && x<-1990 && z>-855 && z<-460 && avenue.nearest(x,z).distance<23;
  roads[0].wheelHeight=(x,z,reference)=>pavementHeightAt(geo,x,z,reference);
  for(const [key,name,first,last,returnVia] of background) {
    const pos=id=>{const edge=net.edges.get(id);return {edge,s:edge.length/2};};
    // Keep the established Wenxing return leg when nearby public streets are
    // added to the graph. Its turn reservations assume both original reversals.
    const path=returnVia ? net.trip([pos(first),pos(last),pos(returnVia),pos(first)]) : loop(pos(first),pos(last));
    roads.push(route(key,null,name,path,0,[],[]));
  }
  roads.push(route('qianpu',null,'前埔路 · 蔡岭路',net.corridor('qianpu-local-loop'),0,[],[]));
  const district = createIslandRoadNetwork(geo, { neighborhoods: true });
  for (const [key, name, anchors] of neighborhoodCircuits) {
    roads.push(route(key, null, name, district.trip([...anchors, anchors[0]]), 0, [], []));
  }
  return roads;
}
