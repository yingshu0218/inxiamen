import { foundation, paveFootprint, up } from './landmark-forms.js';
import { pathTube } from './landmark-haicang.js';
import { measuredPath, ribbon } from './measured-path.js';
import { groundY, litSurface, prism } from './scenery-mesh.js';
import { pearlCentre } from './west-landmark-layout.js';

const trail = measuredPath([[-4536,-514],[-4534,-501],[-4538,-490],[-4542,-482],[-4540,-470],[-4545,-459]]);
const towerApproach = measuredPath([[-4558.2,-531.2],[-4547,-525],[-4541,-520],[-4536,-514]]);
const forecourt = [[-4575,-452],[-4558,-460],[-4545,-465],[-4535,-458],[-4530,-448],[-4543,-441],[-4562,-440],[-4573,-445]];
const overlook = [[-4561,-446],[-4543,-447],[-4539,-442],[-4540,-436],[-4550,-431],[-4560,-435]];

export function buildPearlPlaza(batch,geo,lamps,index) {
  const surface=(x,z)=>Math.max(groundY(geo,x,z),geo.roadTerrainAt(x,z))+.29;
  ribbon(batch,trail.sections(2),-1.6,1.6,surface,'#aba796',litSurface.stone);
  const ramp=towerApproach.sections(1.6), towerEntry=groundY(geo,...pearlCentre)+.80;
  const approachJoin=surface(ramp.at(-1).x,ramp.at(-1).z);
  const rampLevel=(x,z,s)=>Math.max(surface(x,z),towerEntry+(approachJoin-towerEntry)*s/towerApproach.length);
  ribbon(batch,ramp,-1.6,1.6,rampLevel,'#aba796',litSurface.stone);
  for (const side of [-1,1]) for (let i=1;i<ramp.length;i++) {
    const edge=row=>[row.x+side*1.6*row.rx,row.z+side*1.6*row.rz];
    const a=edge(ramp[i-1]), b=edge(ramp[i]);
    batch.face([up(a,surface(...a)-.42),up(a,rampLevel(...a,ramp[i-1].s)),
      up(b,rampLevel(...b,ramp[i].s)),up(b,surface(...b)-.42)],'#9b988a',litSurface.stone);
  }
  paveFootprint(batch,forecourt,surface,'#bcb19e',3,litSurface.railPlaza);

  const y=Math.max(...overlook.map(p=>surface(...p)))+.18;
  foundation(batch,geo,overlook,y,'#8e8f83','#abb1ac',litSurface.graniteFacing);
  const edge=overlook.slice(1);
  for (let i=1;i<edge.length;i++) {
    const [a,b]=[edge[i-1],edge[i]];
    batch.face([up(a,y+.13),up(a,y+1.05),up(b,y+1.05),up(b,y+.13)],'#9eafb0',litSurface.railGlass);
    pathTube(batch,[up(a,y+1.09),up(b,y+1.09)],.045,'#c7cecb',5);
    pathTube(batch,[up(a,y),up(a,y+1.1)],.057,'#858d88',5);
  }
  const entrance=[[-4545,-460],[-4541,-461],[-4540,-458],[-4544,-457]];
  const base=surface(-4543,-459);
  prism(batch,entrance,base-.12,base+.14,'#93938a','#c8bcaa',litSurface.stone);
  index.add(overlook,y+1.1);
}
