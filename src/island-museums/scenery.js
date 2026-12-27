import { eastSpecialtyMuseumSites } from './east-specialty.js';
import { cylinder, groundY, litSurface, prism } from '../scenery-mesh.js';
import { ellipse, localFrame, rect, sweptRoof, up } from '../landmark-forms.js';
import { drawLandmarkPart, landmarkTier } from '../landmark-detail.js';

const stone='#ded9cb', tile='#667c70', trim='#b4a38c';
// The gable walls on the two ancestral houses continue up to the ridge.
function pitchedRoof(batch,xy,u,v,w,d,eave,rise,color,lift=.15) {
  const edge=(x,z)=>up(xy(u+x,v+z),eave);
  const ridge=x=>up(xy(u+x,v),eave+rise+lift*(2*x/w)**4);
  for(const sign of [-1,1]){
    for(let i=0;i<4;i++){
      const a=w*(i/4-.5), b=a+w/4, z=sign*d/2;
      batch.top([edge(a,z),edge(b,z),ridge(b),ridge(a)],color,litSurface.pantile);
    }
    const x=sign*w/2;
    batch.face([edge(x,-d/2),ridge(x),edge(x,d/2)],'#c6b6a0');
  }
}
function tiledRoof(batch,xy,u,v,w,d,eave,rise,color,lift) {
  if(landmarkTier(batch)>0){
    sweptRoof(batch,xy,u,v,w,d,eave,rise,color,trim,lift);
    return;
  }
  const span=Math.max(w*.19,w/2-d*.32), edge=rect(xy,u,v,w,d).map(pt=>up(pt,eave+lift));
  const l=up(xy(u-span,v),eave+rise+1.38*lift), r=up(xy(u+span,v),eave+rise+1.38*lift);
  for(const face of [[edge[0],edge[1],r,l],[edge[1],edge[2],r],[edge[2],edge[3],l,r],[edge[3],edge[0],l]]) batch.top(face,color,litSurface.glazedTile);
}
function scene(batch, geo, obstacles, name, origin, angle, draw) {
  const xy=localFrame(origin,angle), y=groundY(geo,...origin);
  drawLandmarkPart(batch,name,(part,first)=>{
    const detail=landmarkTier(part)>0;
    const block=(u,v,w,d,h,wall,roof,base=0,style=litSurface.paleStone,ceiling=h)=>{
      const ring=rect(xy,u,v,w,d);
      const bottom=base?y+base:Math.min(y,...ring.map(point=>groundY(geo,...point)))-.6;
      prism(part,ring,bottom,y+h,wall,roof,style);
      if(first) obstacles.add(ring,y+ceiling);
    };
    const roof=(u,v,w,d,eave,rise,color=tile,lift=.45)=>{
      tiledRoof(part,xy,u,v,w,d,y+eave,rise,color,lift);
      if(first) obstacles.add(rect(xy,u,v,w*.75,d*.62),y+eave+rise+lift);
    };
    draw(part,xy,y,block,roof,detail,first);
  },1.0);
}

export function buildOverseasMuseum(batch,geo,lamps,obstacles) {
  scene(batch,geo,obstacles,'思明南路 · 嘉庚石楼',[-4018,3937.5],-Math.PI/4,(p,xy,y,block,roof,detail)=>{
    // The stone frontage faces the NW garden. Its ridge runs across the long exhibition axis.
    for(const side of [-1,1]){
      block(side*16,-44,17,11,10.9,stone,'#ae9883',0,litSurface.hallWindow);
      roof(side*16,-44,17.3,11.8,11,2.1,'#a58c76',.23);
      block(side*17,42,16,12,10.2,stone,'#b49579',0,litSurface.hallWindow);
      block(side*16,side<0?-24:24,18,24,7.8,'#ccc6b8','#c0b9a7',0,litSurface.hallWindow);
    }
    // Separate side galleries around the two light courts. The rectangle
    // in OSM includes the courts as well as the roofed museum.
    block(17,-27,12,18,7.8,'#c9bfab','#beb7a7',0,litSurface.hallWindow);
    block(-17.5,15,11.4,34,8.15,'#dcc6a8','#9f6652',0,litSurface.hallWindow,8.15+1.48+.15);
    const sideGallery=(u,v)=>xy(-17.5+v,15+u);
    pitchedRoof(p,sideGallery,0,0,34,11.4,y+8.15,1.48,'#a55d45');
    block(-10.6,3,2.75,6.5,5.5,stone,'#b29477',0,litSurface.portico);
    block(0,3,13,83,12.2,stone,'#b99978',0,litSurface.hallWindow);
    const long=(u,v)=>xy(v,3+u);
    tiledRoof(p,long,0,0,82,13.2,y+12.3,2.35,'#b27d64',.25);
    for(const [w,d,h,r] of [[17.5,12,16.3,1.9],[14.9,10.4,20.3,1.8],[13,9.3,23.15,2.45]]){
      block(0,-44,w-2.1,d-1.5,h,stone,null,h-4.1,litSurface.portico);
      roof(0,-44,w,d,h,r,tile,.42);
    }
    block(0,-45,15,12,15.9,stone,null,0,litSurface.hallWindow);
    if(detail){
      for(let i=0;i<6;i++)block(0,-53+i*.64,10.8-i*.36,1.0,.22+i*.23,'#b0a795','#c4bcaa');
      for(const u of [-7,-2.5,2.5,7])block(u,-50.8,.55,.44,16,stone,'#cfccbc');
      prism(p,rect(xy,0,-51.08,2.8,.16),y+1.4,y+5.25,'#635646','#80715e');
    }
  });
}

export function buildSezMuseum(batch,geo,lamps,obstacles) {
  scene(batch,geo,obstacles,'兴隆路 · 特区旧办公楼',[-3300,-3520],0,(p,xy,y,block,roof,detail)=>{
    block(20,-22,38,14,18.3,'#d9d6c6','#789b8c',0,litSurface.studioRibbon);
    block(31,-7,14,16,18.3,'#d5d4c7','#719780',0,litSurface.studioRibbon);
    block(0,-9,21,14,19.1,'#d6d7ce','#739589',0,litSurface.studioRibbon);
    block(-7,-8,6,14.4,20.2,'#a3aa80','#a4aa91');
    block(6.6,19,65,13.6,11.2,'#dedcd0','#d3cbbb',0,litSurface.hallWindow);
    block(-23,-10,20,13.4,7.5,'#ece8de','#b78774');
    block(-20,2,9,10.4,6.6,'#dfddd4','#a49685');
    block(-19.5,8,11,4.2,4.3,'#dedbd0','#c7c7bc',3.65);
    if(detail){
      for(const z of [6.8,9.2])block(-24.4,z,.55,.55,3.8,'#d0cdc2',null);
      prism(p,rect(xy,-31,10,9,15),y-.5,y+.12,'#b6a18a','#c3a998');
    }
  });
}

export function buildOlympicMuseum(batch,geo,lamps,obstacles) {
  scene(batch,geo,obstacles,'吕岭路 · 奥林匹克博物馆',[6462,-65],.40,(p,xy,y,block,roof,detail,first)=>{
    block(0,0,44,43,6.8,'#d7c4a8','#d0bfa5',0,litSurface.graniteFacing);
    block(0,-12.1,27,24,11.2,'#e6d9bf','#ddcdb5',0,litSurface.paleStone);
    block(0,13,26.8,18,10,'#dec7ae','#d4c0aa',0,litSurface.paleStone);
    const [x,z]=xy(0,0), sides=detail?36:20, levels=detail?10:5, r=9.6;
    const point=(i,j)=>{
      const t=Math.PI*.5*j/levels, a=i*2*Math.PI/sides;
      return [x+r*Math.cos(t)*Math.cos(a),y+11.25+8.1*Math.sin(t),z+r*Math.cos(t)*Math.sin(a)];
    };
    cylinder(p,x,z,y+9.9,y+11.25,r,r,'#c9b181',sides);
    for(let j=0;j<levels;j++)for(let i=0;i<sides;i++){
      const face=[point(i,j),point(i+1,j),point(i+1,j+1)];
      if(j+1<levels)face.push(point(i,j+1));
      p.top(face,'#dcb465',litSurface.crownMetal);
    }
    if(first)obstacles.add(ellipse(xy,0,0,r,r,20),y+19.35);
    if(detail){
      for(const v of [-10.3,10.3])block(21.3,v,1.1,1.1,6,'#d0c3ac',null);
      for(let i=0;i<5;i++)block(23.8-i*.48,0,1.0,12.5,.18+i*.18,'#bdb09d','#c9bda9');
    }
  });
}

function court(batch,geo,obstacles,name,origin,angle,w,d,courtDepth,wall,tiles) {
  scene(batch,geo,obstacles,name,origin,angle,(p,xy,y,block,roof,detail,first)=>{
    const front=(d-courtDepth)*.42, rear=d-courtDepth-front;
    for(const [v,depth,eave] of [[(d-front)/2,front,3.25],[-(d-rear)/2,rear,4.1]]){
      block(0,v,w,depth,eave,wall,'#817d70');
      pitchedRoof(p,xy,0,v,w+.45,depth+.38,y+eave,depth*.23,tiles);
      if(first)obstacles.add(rect(xy,0,v,w,depth*.46),y+eave+depth*.23);
    }
    for(const side of [-1,1])block(side*(w/2-.62),(rear-front)/2,1.24,courtDepth,2.8,wall,'#97816e');
    if(detail)prism(p,rect(xy,0,(rear-front)/2,w-1.25,courtDepth),y-.5,y+.09,'#938c80','#b7ac97');
  });
}
export function buildChenShrine(batch,geo,lamps,obstacles) {
  court(batch,geo,obstacles,'出米岩 · 陈公祠',[-4313.3,2174.8],-.045,11.5,16.3,3.15,'#c5b29f','#746f62');
}

export function buildZhenwei(batch,geo,lamps,obstacles) {
  scene(batch,geo,obstacles,'殿前 · 振威第四落',[-2284.5,-5853],-1.39,(p,xy,y,block,roof,detail,first)=>{
    for(const [v,d] of [[-13.6,6.6],[-3.9,5.9],[6.4,5.65]]){
      block(0,v,11.3,d,3.8,'#a66247',null);
      pitchedRoof(p,xy,0,v,12.4,d+.65,y+3.8,1.7,'#85766b',.4);
      if(first)obstacles.add(rect(xy,0,v,12,d*.55),y+5.9);
      if(detail)prism(p,rect(xy,0,v+d/2+.05,1.55,.14),y+.12,y+2.6,'#66503d','#746352');
    }
    for(const u of [-5.7,5.7])block(u,.5,.5,34,2.4,'#c7c0ad','#94877a');
    block(2.2,17.1,7,.55,2.3,'#d7cfba','#a89887');
    for(const u of [-5.3,-2.5])block(u,17.1,.55,.72,2.9,'#a47358',null);
    roof(-3.9,17.1,3.9,2.5,2.95,.45,'#837868',.12);
  });
}

export function buildPrisonMemorial(batch,geo,lamps,obstacles) {
  scene(batch,geo,obstacles,'厦港 · 陈列院落',[-4326,3636],.39,(p,xy,y,block,roof,detail)=>{
    // Four roof planes around the public approach, from the March 2025 orthophoto.
    for(const [u,v,w,d,h] of [[0,-22.3,9.5,16.9,4.35],[-1,-3.6,15,7.8,3.95],
      [-5.6,7.3,7,12.1,3.25],[4.9,8.5,5.7,14.4,3.25]]){
      block(u,v,w,d,h,'#a79986',null);
      prism(p,rect(xy,u,v,w+.25,d+.25),y+h,y+h+.12,'#897668','#a17e64',0,0,1.12);
    }
    if(detail)prism(p,rect(xy,-.1,21,15,8),y-.4,y+.12,'#b3a78e','#c3b9a2');
  });
}

const dikeSections=[
  [[-2112,-8058],[-2111,-8048]],[[-2106,-8060],[-2105,-8049]],
  [[-2101,-8063],[-2099,-8051]],[[-2096,-8067],[-2093,-8055]],
  [[-2093,-8072],[-2087,-8060]],[[-2091,-8077],[-2080,-8068]],
  [[-2089,-8084],[-2076,-8075]],[[-2089,-8092],[-2081,-8084]]
];
export function buildDikeMuseum(batch,geo,lamps,obstacles) {
  scene(batch,geo,obstacles,'高集海堤 · 弧形纪念馆',[-2096,-8067],0,(p,xy,y,block,roof,detail,first)=>{
    for(let i=1;i<dikeSections.length;i++){
      const [a,b]=dikeSections[i-1],[c,d]=dikeSections[i],ring=[a,c,d,b];
      const h=t=>4.35+.95*Math.cos(t*Math.PI/7);
      const top=[up(a,y+h(i-1)),up(c,y+h(i)),up(d,y+h(i)),up(b,y+h(i-1))];
      p.top(top,'#cfc7b3',litSurface.paleStone);
      for(const [j,k] of [[0,1],[2,3],...(i===1?[[3,0]]:[]),...(i===dikeSections.length-1?[[1,2]]:[])]){
        p.face([up(ring[j],y-1),top[j],top[k],up(ring[k],y-1)],j===0?'#5187a2':'#bcb29c',j===0?litSurface.railGlass:litSurface.graniteFacing);
      }
      if(detail)p.face([up(a,top[0][1]-.5),top[0],top[1],up(c,top[1][1]-.5)],'#dcd5c7');
      if(first)obstacles.add(ring,y+Math.max(h(i-1),h(i)));
    }
  });
}

export function buildJadeMuseum(batch,geo,lamps,obstacles) {
  scene(batch,geo,obstacles,'护安路 · 凌云玉石总部', [2609,-5799],-.315,(p,xy,y,block,roof,detail)=>{
    block(0,-25,59,18.3,32.4,'#667985','#b3ac9d',0,litSurface.mediaGlass);
    block(0,22.8,60.8,22.7,23.5,'#8e9ba1','#b7b4a9',0,litSurface.mediaGlass);
    block(16,-26,13.3,11.8,34.4,'#90928a','#aca99e',32.4);
    // Roof plant and central setback are visible on the January 2025 image.
    if(detail){
      block(1,23.2,21,6.1,24.5,'#a2a094','#c6c3b4',23.5);
      for(const u of [-12.5,-8,8,12.5])block(u,24.5,2.1,2.4,24.35,'#b3b0a5','#c6c5b9',23.5);
    }
  });
}

export const islandMuseumSites=[
  ...eastSpecialtyMuseumSites,
  ['华侨博物院',buildOverseasMuseum],['厦门经济特区纪念馆',buildSezMuseum],
  ['厦门奥林匹克博物馆',buildOlympicMuseum],['陈化成纪念馆',buildChenShrine],
  ['陈胜元故居',buildZhenwei],['厦门破狱斗争旧址',buildPrisonMemorial],['厦门海堤纪念馆',buildDikeMuseum],['厦门凌云玉石博物馆',buildJadeMuseum],
];
