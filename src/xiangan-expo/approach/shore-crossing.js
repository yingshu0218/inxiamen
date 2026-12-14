import { CatmullRomCurve3, Vector3 } from 'three';
import { expoPoint } from '../layout.js';
import { approachSurface } from './layout.js';
import { ellipse, up } from '../../landmark-forms.js';
import { cylinder, litSurface as mat, prism } from '../../scenery-mesh.js';
import { registerShoreCrossingTraversal } from './shore-crossing-traversal.js';

const fascia = '#d5c9b4';
const stone = '#d5cec2';
const rail = '#c9ccc4';
const deckY = 8.24;
const deckDepth = .65;
const meeting = [747,399,deckY];

// The December image separates the two arms, the coastal lookout and the
// smaller crossing over Yangfan Road. Vertical coordinates are model levels.
export const shoreCrossingArms = [
  { id:'west', width:5.2, points:[[704,321,7.99],[721,336,8.06],[733,350,8.17],
    [741,370,deckY],[745,388,deckY],meeting] },
  { id:'east', width:6.3, points:[[817,312,8.02],[802,327,8.10],[790,344,8.18],
    [771,365,deckY],[754,387,deckY],meeting] },
  { id:'lookout', width:7.8, points:[meeting,[738,411,deckY],[724,421,8.18],
    [708,427,8.12],[694,427,8.02],[685,421,7.92]] },
  { id:'auxiliary', width:6.1, points:[[941,319,7.91],[951,326,7.97],[964,339,8.09],
    [980,349,8.09],[993,355,8.02],[1002,358,7.86]] },
];

export const shoreCrossingStairs = [
  { id:'west', from:[704,321,7.99], foot:[679,330], width:4.2 },
  { id:'east', from:[817,312,8.02], foot:[838,333], width:4.7 },
  { id:'lookout', from:[685,421,7.92], foot:[661,417], width:4.3 },
  { id:'auxiliary-inland', from:[941,319,7.91], foot:[922,330], width:4.4 },
  { id:'auxiliary-bay', from:[1002,358,7.86], foot:[1007,387], width:4.4 },
];

export const shoreCrossingSupports = [[718,334,.50],[746,374,.58],[799,331,.56],
  [746,405,.59],[722,419,.53],[700,425,.49],[945,323,.52],[999,357,.55]];
const lifts = [[750,406,1.55],[998,363,1.34]];

function rows(arm) {
  const curve = new CatmullRomCurve3(arm.points.map(([u,v,y])=>{
    const [x,z]=expoPoint(u,v);
    return new Vector3(x,y,z);
  }));
  const controls = arm.points.length-1, steps=controls*9;
  return Array.from({length:steps+1},(_,i)=>{
    const t=i/steps,p=curve.getPoint(t),d=curve.getTangent(t);
    const n=Math.hypot(d.x,d.z);
    const widened = arm.id==='lookout' ? 1 + .26*Math.sin(Math.PI*t) : 1;
    return { x:p.x,y:p.y,z:p.z,rx:-d.z/n,rz:d.x/n,half:arm.width*widened/2 };
  });
}
const edge = (p,right,lift=0) => [p.x+right*p.half*p.rx,p.y+lift,p.z+right*p.half*p.rz];

function walkableTop(mesh, points, indices) {
  const first=mesh.indices.length;
  mesh.top(points,stone,mat.railPlaza);
  indices.push(...mesh.indices.slice(first));
}

function deck(mesh, arm, furniture, walkable) {
  const alignment=rows(arm);
  for (let i=1;i<alignment.length;i++) {
    const a=alignment[i-1], b=alignment[i];
    if(!furniture) {
      walkableTop(mesh,[edge(a,-1),edge(a,1),edge(b,1),edge(b,-1)],walkable);
      mesh.face([edge(a,-1,-deckDepth),edge(b,-1,-deckDepth),edge(b,1,-deckDepth),edge(a,1,-deckDepth)],fascia);
      for(const side of [-1,1]){
        const face=[edge(a,side),edge(b,side),edge(b,side,-deckDepth),edge(a,side,-deckDepth)];
        mesh.face(side===-1?face:face.toReversed(),fascia);
      }
    } else {
      const byMeeting=i<4 && arm.id==='lookout' || i>alignment.length-5 && arm.id!=='lookout' && arm.id!=='auxiliary';
      if(byMeeting)continue;
      for(const side of [-1,1]){
        const face=[edge(a,side,.97),edge(b,side,.97),edge(b,side,1.05),edge(a,side,1.05)];
        mesh.face(face,rail);
        mesh.face(face.toReversed(),rail);
        if(i%2===0){
          const [x,y,z]=edge(a,side);
          cylinder(mesh,x,z,y,y+1.05,.047,.046,rail,5);
        }
      }
    }
  }
}

function stairs(mesh,geo,{from,foot,width}) {
  const [u,v,top]=from, [endU,endV]=foot;
  const [x,z]=expoPoint(u,v),[ex,ez]=expoPoint(endU,endV);
  const low=approachSurface(geo,ex,ez);
  const length=Math.hypot(ex-x,ez-z), half=width/2;
  const steps=Math.ceil((top-low)/.17), sideX=-(ez-z)/length, sideZ=(ex-x)/length;
  const indices=[];
  const point=(k,side,y)=>[x+(ex-x)*k/steps+side*sideX*half,y,z+(ez-z)*k/steps+side*sideZ*half];
  for(let i=0;i<steps;i++){
    const a=top+(low-top)*i/steps,b=top+(low-top)*(i+1)/steps;
    walkableTop(mesh,[point(i,-1,a),point(i,1,a),point(i+1,1,a),point(i+1,-1,a)],indices);
    const face=[point(i+1,-1,a),point(i+1,1,a),point(i+1,1,b),point(i+1,-1,b)];
    mesh.face(face,fascia);
  }
  for(const side of [-1,1]){
    const face=[point(0,side,top+1.01),point(steps,side,low+1.01),
      point(steps,side,low+.95),point(0,side,top+.95)];
    mesh.face(face,rail);
    mesh.face(face.toReversed(),rail);
  }
  return { foot:[ex,ez], head:[x,z], width, indices };
}

export function drawShoreCrossings(mesh,geo,obstacles) {
  const deckIndices=[];
  for(const arm of shoreCrossingArms)deck(mesh,arm,false,deckIndices);
  const pad=ellipse(expoPoint,...meeting.slice(0,2),7.6,6.6,24);
  walkableTop(mesh,pad.map(p=>up(p,deckY+.007)),deckIndices);
  const stairsData=shoreCrossingStairs.map(stair=>stairs(mesh,geo,stair));
  registerShoreCrossingTraversal(geo,mesh,deckIndices,stairsData);
  for(const [u,v,r] of shoreCrossingSupports){
    const [x,z]=expoPoint(u,v),ground=geo.roadTerrainAt(x,z);
    cylinder(mesh,x,z,ground-.17,deckY-deckDepth+.1,r,r*.79,fascia,8);
    obstacles.add(ellipse(expoPoint,u,v,r,r,8),deckY-deckDepth);
  }
  for(const [u,v,r] of lifts){
    const p=ellipse(expoPoint,u,v,r,r,16), y=geo.roadTerrainAt(...expoPoint(u,v));
    prism(mesh,p,y-.15,deckY+2.55,'#94754d','#beb298');
    obstacles.add(p,deckY+2.55);
  }
}

export function drawShoreCrossingRails(mesh) {
  for(const arm of shoreCrossingArms)deck(mesh,arm,true);
}
