import { westDikeWalkLevel as bankLevel, westDikeWalks, westLakeBridgeJoin } from './yundang-west-dike-layout.js';
import { litSurface, mix } from './scenery-mesh.js';
import { ribbon } from './measured-path.js';
import { pathTube } from './landmark-haicang.js';

const bankPaint = '#b7a398';
const railPaint = '#84978e';

function railing(batch, rows, offset, height) {
  const edge = rows.map(row => {
    const x=row.x+offset*row.rx,z=row.z+offset*row.rz;
    return [x,height(x,z),z];
  });
  pathTube(batch,edge.map(([x,y,z])=>[x,y+1.08,z]),.063,railPaint,5);
  for(let i=0;i<edge.length;i+=2){
    const [x,y,z]=edge[i];
    pathTube(batch,[[x,y,z],[x,y+1.08,z]],.047,railPaint,4);
  }
}

function footLink(batch, geo, walk) {
  const rows=walk.line.sections(2);
  const end=bankLevel(geo,...walk.points[1]);
  const start=bankLevel(geo,...walk.points[0]);
  ribbon(batch,rows,-walk.width/2,walk.width/2,(_x,_z,s)=>
    mix(start,end,s/walk.line.length),bankPaint,litSurface.paleStone);
}

function apron(batch, geo, walk) {
  const rows=walk.line.sections(5), half=walk.width/2;
  const height=(x,z)=>bankLevel(geo,x,z);
  ribbon(batch,rows,-half,half,height,bankPaint,litSurface.paleStone);
  const side=-1; // The lake is east of the straight reach and north of the turn.
  const edge=rows.map(row=>{
    const x=row.x+row.rx*half*side,z=row.z+row.rz*half*side;
    return [x,height(x,z),z];
  });
  for(let i=1;i<edge.length;i++){
    const a=edge[i-1],b=edge[i];
    batch.face([[b[0],-.38,b[2]],b,a,[a[0],-.38,a[2]]],'#a2a08e');
  }
  const junction=walk.line.nearest(...westLakeBridgeJoin).s;
  const at=s=>{
    const p=walk.line.sample(s);
    return {...p,rx:-p.uz,rz:p.ux,s};
  };
  for(const [start,end] of [[4,junction-1.85],[junction+1.85,walk.line.length-4]]){
    const run=[at(start),...rows.filter(row=>row.s>start && row.s<end),at(end)];
    railing(batch,run,side*(half-.11),height);
  }
}

export function buildWestDike(batch,geo) {
  for(const walk of westDikeWalks) {
    if(walk.id.startsWith('stair-foot-'))footLink(batch,geo,walk);
    else apron(batch,geo,walk);
  }
}
