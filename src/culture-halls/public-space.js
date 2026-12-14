import { culturePoint as xy } from '../venue-layout.js';
import { groundPaving, paveFootprint, rect } from '../landmark-forms.js';
import { cylinder, groundY, litSurface as mat, mix, prism } from '../scenery-mesh.js';
import { pathTube } from '../landmark-haicang.js';
import { measuredPath, ribbon } from '../measured-path.js';
import { at,box } from './buildings.js';
import { walkCenter } from './layout.js';

const paving='#c1baaa', pale='#c8c2b5';
const footprint=points=>points.map(([u,v])=>xy(u,v));
const floorAt=geo=>(u,v)=>groundY(geo,...xy(u,v));
const worldHeight=(geo,offset)=>(x,z)=>groundY(geo,x,z)+offset;

export function drawCultureCanopy(mesh,geo,tier,initial,index) {
  const centreHeight=floorAt(geo);
  // A single tapered canopy with two banks of exposed cross frames.
  const stations=[[-204,0],[-175,5],[-139,9],[-91,11],[-45,11.8],[5,13.2],[32,13.5],
    [75,12.4],[116,11.3],[147,8.5],[170,5],[188,1.3]];
  const base=(u,v)=>centreHeight(u,v);
  const canopy=(u,w,offset)=>{
    const y=base(u,walkCenter)+13.4-3.85*(Math.abs(u-5)/211)**2 + (2.1*offset**2);
    return at(u,walkCenter+offset*w,y);
  };
  const exposed = u => u>=-69 && u<=-10 || u>=46 && u<=111;
  const cuts=[...new Set([...stations.map(p=>p[0]),-69,-10,46,111])].sort((a,b)=>a-b);
  function width(u) {
    const i=stations.findIndex(([end])=>end>=u);
    if(i<=0)return stations[0][1];
    const [a,lo]=stations[i-1],[b,hi]=stations[i];
    return mix(lo,hi,(u-a)/(b-a));
  }
  for(let i=1;i<cuts.length;i++) {
    const u=cuts[i-1],w=cuts[i],wa=width(u),wb=width(w);
    const open=exposed((u+w)/2);
    const spans=open?[[-1,-.77],[.77,1]]:[[-1,-.62],[-.62,0],[0,.62],[.62,1]];
    for (const [a,b] of spans)
      mesh.top([canopy(u,wa,a),canopy(w,wb,a),canopy(w,wb,b),canopy(u,wa,b)],
        a===0 || b===0?'#e1e0d4':'#d0d5cd');
    if(tier)for(const edge of [-1,1])
      pathTube(mesh,[canopy(u,wa,edge),canopy(w,wb,edge)],.16,'#b4bdb9',5);
    if(initial && !open) {
      const strip=footprint([[u,walkCenter-wa],[w,walkCenter-wb],[w,walkCenter+wb],[u,walkCenter+wa]]);
      index.add(strip,Math.max(canopy(u,wa,1)[1],canopy(w,wb,1)[1]));
    }
  }
  for(const [a,b] of [[-69,-10],[46,111]]) {
    for(let i=0;i<6;i++) {
      const u=mix(a,b,i/5),w=width(u);
      pathTube(mesh,[-1,-.58,0,.58,1].map(t=>canopy(u,w,t)),tier ? .29 : .39,'#d7d9d3',5);
    }
    if(tier===2)for(const edge of [-1,1]) {
      const ribs=Array.from({length:6},(_,i)=>mix(a,b,i/5));
      pathTube(mesh,ribs.map(u=>canopy(u,width(u),edge*.74)),.07,'#b3c1bf',4);
    }
  }
  for(const [u,v] of [[-197,9],[17,-2],[174,9]]) {
    const y=base(u,v), h=y+(u===17?21.9:14.3);
    const [x,z]=xy(u,v);
    cylinder(mesh,x,z,y-.5,h,.5,.18,'#c7cdca',tier?10:6);
    for(const node of u===17?[[-8,-1],[40,1]]:u<0?[[-155,-1],[-147,1]]:[[146,-1],[135,1]]) {
      const [to,t]=node;
      pathTube(mesh,[at(u,v,h-.22),canopy(to,width(to),t)],.104,'#b6c0bd',5);
    }
    if(initial)index.add(rect(xy,u,v,1.08,1.08),h);
  }
}

function planting(mesh,geo,u,v,r,h,palm=false) {
  const y=groundY(geo,...xy(u,v));
  const [x,z]=xy(u,v);
  cylinder(mesh,x,z,y,y+h,.24,.14,palm?'#886f50':'#625c4b',6);
  if(palm) {
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4,co=Math.cos(a),si=Math.sin(a);
      mesh.top([at(u,v,y+h+.13),at(u+co*r*.55-si*.38,v+si*r*.55+co*.38,y+h+.42),
        at(u+co*r,v+si*r,y+h-.77),at(u+co*r*.55+si*.38,v+si*r*.55-co*.38,y+h+.25)],
        i%2?'#576d41':'#6d8050');
    }
  }else{
    cylinder(mesh,x,z,y+h-1.6,y+h+.8,r*.71,r,'#566b46',8);
    cylinder(mesh,x,z,y+h+.8,y+h+2.2,r,r*.49,'#6d8155',8,0,'#758963');
  }
}

function bed(mesh,geo,[a,b,c,d],color) {
  paveFootprint(mesh,footprint([[a+1.1,c],[b-1.1,c],[b,c+1],[b,d-1],[b-1.1,d],[a+1.1,d],[a,d-1],[a,c+1]]),
    worldHeight(geo,.235),color,2,mat.airportTurf);
}

function basin(mesh,geo,tier,signs,first) {
  const u=125.4,v=-54.9,y=groundY(geo,...xy(u,v));
  // Small stone sign and water garden on the side of the door approach.
  const shape=footprint([[121.2,-61.5],[128.4,-61.9],[130.1,-58.1],[129.6,-51.8],[124.6,-49.2],[121,-50.5]]);
  prism(mesh,shape,y-.48,y+.17,'#7d7a6e','#475c51',mat.paleStone);
  for(const [a,b] of [[v-4.1,v-2.95],[v+2.95,v+4.1]])
    box(mesh,u-.45,u+.45,a,b,y-.25,y+1.7,'#383d3a','#555d56',mat.paleStone);
  box(mesh,u-.45,u+.45,v-4.1,v+4.1,y+1.42,y+2.69,'#3f4240','#505754',mat.paleStone);
  if(tier)for(let i=0;i<5;i++) {
    const [x,z]=xy(u+2.1+i*.36,v+2.7+.51*i);
    cylinder(mesh,x,z,y-.04,y+.27,.31,.29,'#7b8174',7);
  }
  if(first)signs.push({label:'厦门博物馆',a:xy(u+.47,v+3.36),b:xy(u+.47,v-3.36),
    y:y+1.55,height:.9,ink:'#bb4a40'});
}

function museumPaving(mesh,geo) {
  const approach = u => -66.3 - .9 * Math.min(1, Math.max(0, (u - 112.1) / 34.4));
  const columns = [111.4,144.3,149.2,155];
  const rows = [
    {edge:()=>-170, steps:17},
    {edge:u=>approach(u)-3.4, steps:3},
    {edge:u=>approach(u)+3.4, steps:11},
    {edge:()=>-5, steps:36},
    {edge:()=>203},
  ];
  const height = worldHeight(geo,.22);
  for(let col=0;col<columns.length-1;col++) {
    const a=columns[col],b=columns[col+1],steps=Math.ceil((b-a)/3.2);
    for(let i=0;i<steps;i++) {
      const u0=mix(a,b,i/steps),u1=mix(a,b,(i+1)/steps);
      for(let j=0;j<rows.length-1;j++) {
        const {edge,steps:count}=rows[j], end=rows[j+1].edge;
        const inlay=col===1 || (col===0 && j===1);
        const point=(u,t)=>{
          const [x,z]=xy(u,mix(edge(u),end(u),t));
          return [x,height(x,z),z];
        };
        for(let k=0;k<count;k++) {
          const t=k/count,s=(k+1)/count;
          mesh.top([point(u0,t),point(u1,t),point(u1,s),point(u0,s)],
            inlay?'#c4beb0':'#b7b2a7',inlay?mat.railPlaza:22);
        }
      }
    }
  }
}

export function drawPublicGround(mesh,geo,first,tier,signs) {
  groundPaving(mesh,geo,xy,[-204,111.4,-5,24],paving);
  groundPaving(mesh,geo,xy,[-102.6,-85.6,-164,-46],'#b4b0a3');
  groundPaving(mesh,geo,xy,[-115,-85.6,-46,-5],'#b4b0a3');
  // The apron and its inlays share their edges and terrain samples.
  museumPaving(mesh,geo);
  groundPaving(mesh,geo,xy,[155,239,-50,60],pale);
  groundPaving(mesh,geo,xy,[135,159,203,211],'#bab6a9');
  const sciencePath=measuredPath([[-102,7],[-102,-38],[-86.3,-38]].map(p=>xy(...p)));
  ribbon(mesh,sciencePath.sections(3.3),-2.9,2.9,worldHeight(geo,.278),'#c4beb0',mat.railPlaza);
  for(const range of [[-101,-97,-152,-58],[-114,-105,-19,-6],[114,133,-147,-75],
    [116,137,-47,-14],[154,178,-58,-43],[155,181,48,61],[115,135,31,76],
    [115,135,91,164]])bed(mesh,geo,range,'#7b8664');
  basin(mesh,geo,tier,signs,first);
  if(tier) {
    for (const [u,v] of [[-94,-68],[-94,-54],[-94,-23],[-94,-13],[-98.5,-86],[-98.5,-123]])
      planting(mesh,geo,u,v,2.1,5.6,true);
    for(const [u,v] of [[124,-141],[125,-124],[130,-108],[123,-87],[130,-51],
      [125,-27],[165,-49],[167,51],[127,47],[129,65],[128,108],[128,128],[128,146]])
      planting(mesh,geo,u,v,2.55,3.8);
    for(let u=155;u<=233;u+=6.5)
      paveFootprint(mesh,footprint([[u,-44],[u+.12,-44],[u+.12,57],[u,57]]),worldHeight(geo,.24),'#aaa497',2);
    for(let v=-42;v<58;v+=6.5)
      paveFootprint(mesh,footprint([[155,v],[237,v],[237,v+.13],[155,v+.13]]),worldHeight(geo,.24),'#aaa497',2);
  }
}
