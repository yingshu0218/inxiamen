import plan from './xiagang-plan.json' with {type:'json'};
import { measuredPath, ribbon } from './measured-path.js';
import { localFrame, rect, up } from './landmark-forms.js';
import { drawLandmarkPart, landmarkTier } from './landmark-detail.js';
import { pathTube } from './landmark-haicang.js';
import { cylinder, litSurface as mat, prism } from './scenery-mesh.js';
import { bankXY } from './shapowei-houses.js';

const reaches = [plan.basin.slice(2,21),plan.basin.slice(26,47)].map(measuredPath);

// The detailed edge is shared with the Shapowei shore grading. Land is on
// the right travelling from the entrance towards the existing timber deck.
function seawall(part,geo,path,lamps) {
  const tier=landmarkTier(part),rows=path.sections(2.6);
  const lip=(x,z)=>geo.roadTerrainAt(x,z)+.27;
  ribbon(part,rows,-.32,.44,lip,'#cfbda2',22);
  for(let i=1;i<rows.length;i++) {
    const outer=p=>[p.x-p.rx*.32,p.z-p.rz*.32];
    const inner=p=>[p.x+p.rx*.44,p.z+p.rz*.44];
    for(const side of [outer,inner]) {
      const a=side(rows[i-1]),b=side(rows[i]);
      const bottom=side===outer?-1:lip(...a)-.6;
      const face=[up(a,bottom),up(a,lip(...a)),up(b,lip(...b)),up(b,bottom)];
      part.face(side===outer?face:face.reverse(),'#938778',mat.seaWall);
    }
  }
  for(let s=6;s<path.length-3;s+=8) {
    const {x,z,ux,uz}=path.sample(s),frame=localFrame([x,z],Math.atan2(uz,ux));
    const y=lip(x,z);
    const n=(s-6)/8;
    if(n%4===1) {
      const [a,b]=frame(0,.35);
      cylinder(part,a,b,y-.24,y+3.76,.065,.044,'#455555',6);
      cylinder(part,a,b,y+3.57,y+3.83,.24,.22,'#f3d5ab',7,0,'#f3d5ab',mat.canopyLight);
      cylinder(part,a,b,y+3.83,y+3.98,.33,.09,'#3c4943',7);
      lamps?.add(a,y+3.67,b,'#ffcc8b',1.38);
    } else if(tier) {
      cylinder(part,x,z,y-.04,y+.35,.16,.12,'#504944',7);
      cylinder(part,x,z,y+.32,y+.43,.21,.21,'#645b4c',7);
    }
    if(tier===2 && n%3===0) {
      for(const u of [-.29,.29]) pathTube(part,[up(frame(u,-.54),.13),up(frame(u,-.54),y+.4),
        up(frame(u,.13),y+.4),up(frame(u,.13),y)],.035,'#594b39',5);
      for(let j=.38;j<y+.2;j+=.34) pathTube(part,[up(frame(-.29,-.54),j),up(frame(.29,-.54),j)],.03,'#8a8273',4);
    }
  }
}

function landing(batch,geo,path,s) {
  const {x,z,ux,uz}=path.sample(s), frame=localFrame([x,z],Math.atan2(uz,ux));
  const y=geo.roadTerrainAt(x,z)+.27;
  for(let j=0;j<12;j++) {
    const top=y-j*(y-.22)/11;
    prism(batch,rect(frame,0,-.43-.34*j,4.6,.35),-.55,top,'#716d60','#b2a58d',mat.seaWall);
  }
  for(const side of [-1,1]) {
    const pt=(u,v,h)=>up(frame(u*side,v),h);
    const a=pt(2.17,-.58,y), b=pt(2.17,-4.14,.24);
    const c=pt(2.17,-.58,y+.91), d=pt(2.17,-4.14,1.15);
    pathTube(batch,[a,c,d,b],.048,'#7b8279',5);
  }
}

// A raft of small open hulls is visible off the shop row. Keep it clear
// of the channel. Occupancy, paint and equipment vary in real life.
function fishingBoats(part,index) {
  const tier=landmarkTier(part);
  for(let i=0;i<11;i++) {
    const s=192.4+i*2.88, v=21.9+.48*Math.sin(i*7.1);
    const angle=Math.atan2(186.98,155.98)+.04*Math.sin(i*3.4);
    const frame=localFrame(bankXY(s,v),angle);
    const length=8.45+.85*Math.cos(i*2),w=1.06+.08*Math.sin(i*2);
    const hull=[[0,-.52],[.72,-.4],[1,-.12],[.94,.32],[.74,.5],[-.74,.5],[-.94,.32],[-1,-.12],[-.72,-.4]];
    const outline=hull.map(([u,d])=>frame(w*u,length*d));
    const rail=outline.map((p,j)=>up(p,j===0?1.18:.88));
    const keel=hull.map(([u,d])=>up(frame(u*w*.71,d*length*.87),-.42));
    const inner=hull.map(([u,d])=>up(frame(u*w*.84,d*length*.92),.78));
    const color=['#4c7477','#83563f','#486678','#5c7e72','#875343'][i%5];
    for(let j=0;j<hull.length;j++) {
      const k=(j+1)%hull.length;
      part.face([keel[j],rail[j],rail[k],keel[k]],color);
      part.top([rail[j],rail[k],inner[k],inner[j]],'#d9b888');
    }
    part.top(inner,'#40382e');
    for(const pos of [-.25,.09,.36])
      prism(part,rect(frame,0,pos*length,1.83,.35),.78,.94,'#895835','#c29660');
    if(i%3===1) prism(part,rect(frame,0,.85,1.45,1.94),.87,1.24,'#345257','#789598');
    if(tier===2 && i>0) pathTube(part,[up(frame(-.96,.3),.9),up(frame(-1.9,.28),.9)],.028,'#bcab85',4);
    index?.add(outline,i%3===1?1.24:1.18);
  }
}

export function buildShapoweiQuays(batch,geo,lamps,obstacles) {
  drawLandmarkPart(batch,'内岸石堤与下水阶',(part,first)=>{
    for(const path of reaches)seawall(part,geo,path,first?lamps:null);
    landing(part,geo,reaches[0],163);
    landing(part,geo,reaches[0],reaches[0].length-24);
    landing(part,geo,reaches[1],51);
  },1.6);
  drawLandmarkPart(batch,'坞内泊船',(part,first)=>fishingBoats(part,first?obstacles:null),2.3);
}
