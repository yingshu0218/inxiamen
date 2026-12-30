import { buildShapoweiHouses } from './shapowei-houses.js';
import { buildShapoweiGround } from './shapowei-ground.js';
import { buildShapoweiQuays } from './shapowei-quays.js';
import { drawLandmarkPart, skipLandmarkRegistration } from './landmark-detail.js';
import { foundation, localFrame, paveFootprint, rect, up } from './landmark-forms.js';
import { pathTube } from './landmark-haicang.js';
import { groundY, litSurface, prism } from './scenery-mesh.js';

const redRoofShed = [[-4317,4458],[-4290,4435],[-4282,4445],[-4309,4468]];
const terraceHall = [[-4335,4412],[-4313,4393],[-4298,4410],[-4321,4428]];

const court = [[-4321,4429],[-4298,4410],[-4283,4414],[-4265,4418],[-4278,4427],
  [-4290,4434],[-4317,4457],[-4328,4447],[-4330,4440]];
const center = ring=>ring.reduce(([x,z],p)=>[x+p[0]/ring.length,z+p[1]/ring.length],[0,0]);

function renderShed(batch,geo,index,near) {
  const y=groundY(geo,...center(redRoofShed))+.28;
  const eave=y+6.05;
  foundation(batch,geo,redRoofShed,y,'#80726a','#a59689');
  prism(batch,redRoofShed,y,eave,'#b89276','#9e5e44',litSurface.portico,1,1.5,litSurface.pantile,[],.016);
  index.add(redRoofShed,eave+1.5);
  const [a,b]=redRoofShed, length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const frame=localFrame(a,Math.atan2(b[1]-a[1],b[0]-a[0]));
  for (let u=2.8;u<length-1;u+=4.5) {
    prism(batch,rect(frame,u,-.065,2.7,.12),y+3.4,y+4.8,'#465455','#465455',litSurface.hallWindow);
    if (near) prism(batch,rect(frame,u,-.085,.08,.14),y+3.42,y+4.79,'#cdc3ae','#cdc3ae');
  }
}

function renderTerrace(batch,geo,index,near) {
  const xy=localFrame(center(terraceHall),-.705);
  const y=groundY(geo,...center(terraceHall))+.35, roof=y+9.4;
  foundation(batch,geo,terraceHall,y,'#897d72','#b1a99c');
  prism(batch,terraceHall,y,roof,'#ccc9bc','#6f7269',litSurface.paleStone);
  const [a,b,c,d]=terraceHall;
  for (const [j,side] of [[a,b],[b,c],[c,d]].entries()) {
    const [p,q]=side, w=Math.hypot(q[0]-p[0],q[1]-p[1]);
    const frame=localFrame(p,Math.atan2(q[1]-p[1],q[0]-p[0]));
    for (const h of [2.4,5.5])
      prism(batch,rect(frame,w*.5,-.075,w*.83,.14),y+h,y+h+1.5,'#4e6161','#4e6161',litSurface.hallWindow,j);
  }
  // The aerial shows a pale rounded surround and a dark green inset.
  const pad=(w,d,r)=>[[-w/2+r,-d/2+r,-Math.PI], [w/2-r,-d/2+r,-Math.PI/2],
    [w/2-r,d/2-r,0],[-w/2+r,d/2-r,Math.PI/2]].flatMap(([x,z,start])=>
    Array.from({length:5},(_,i)=>xy(x+r*Math.cos(start+i*Math.PI/8),z+r*Math.sin(start+i*Math.PI/8))));
  paveFootprint(batch,pad(24,16,4.2),()=>roof+.04,'#d9c9ad',0);
  paveFootprint(batch,pad(17,10,3.8),()=>roof+.07,'#637457',0);
  for (const [p,q] of [[a,b],[b,c],[c,d],[d,a]]) {
    pathTube(batch,[up(p,roof+.77),up(q,roof+.77)],.055,'#555b53',4);
    if (near) for(let j=0;j<7;j++) {
      const post=p.map((v,k)=>v+(q[k]-v)*j/7);
      pathTube(batch,[up(post,roof),up(post,roof+.77)],.036,'#555b53',4);
    }
  }
  index.add(terraceHall,roof+.77);
}

export function buildShapoweiArtWest(batch,geo,lamps,obstacles,signs,plantings) {
  buildShapoweiGround(batch,geo,plantings,lamps);
  buildShapoweiHouses(batch,geo,lamps,obstacles,signs);
  buildShapoweiQuays(batch,geo,lamps,obstacles);
  drawLandmarkPart(batch,'艺术西区 · 厂房与厂院',(part,first)=>{
    const near=part.landmarkTier===undefined || part.landmarkTier===2;
    const index=first ? obstacles : skipLandmarkRegistration;
    paveFootprint(part,court,(x,z)=>groundY(geo,x,z)+.19,'#9b938a',3,litSurface.stone);
    renderShed(part,geo,index,near);
    renderTerrace(part,geo,index,near);

    // The steel frame is at the narrow approach, leaving the central gate clear.
    const gate=[-4273.5,4426.2], frame=localFrame(gate,-.72), posts=[frame(-3.2,0),frame(3.2,0)];
    const y=groundY(geo,...gate)+.25, top=y+4.3;
    for (const p of posts) pathTube(part,[up(p,y),up(p,top)],.10,'#444a46',5);
    for (const h of [top,top-1.08]) pathTube(part,posts.map(p=>up(p,h)),.065,'#444a46',5);
    if (first) {
      signs.push({label:'艺术西区',a:frame(-2.42,.07),b:frame(2.42,.07),y:top-.9,height:.69});
      lamps.add(gate[0],top-.3,gate[1],'#fbc484',.8);
    }
  },2.3);
}
