import mapped from './bay-access.json' with { type: 'json' };
import { measuredPath, ribbon } from '../measured-path.js';
import { cylinder, litSurface } from '../scenery-mesh.js';
import { pathTube } from '../landmark-haicang.js';

export const lakeSideFeet = [[-5201.4,443],[-5202,473.3]];
export const parkSideFoot = mapped['651901704'][0];
const westHead = mapped['651901704'].at(-1);
const eastHead = mapped['651901706'][0];
const northStairs = mapped['651901705'];

export const bayApproaches = [
  { name:'湖侧北梯脚到人行道', width:2.1, points:[lakeSideFeet[0],[-5197.84,443]] },
  { name:'沿海园路接星光大道', width:3.6, points:[[-5581,481],[-5568,480.6],[-5554,479],[-5542.7,481.9]] },
  { name:'东广场接园侧梯脚', width:3.4, points:[[-5260,457],[-5251.5,454.8],parkSideFoot] },
  { name:'海湾公园公交方向园侧人行道', width:2.55, points:[[-5243.5,484],[-5244.5,475],[-5245.8,465],parkSideFoot] },
  { name:'园侧停车接入', width:2.7, points:[[-5256.5,579.6],[-5258.8,554],[-5256.3,537.4],[-5249.02,520.05],[-5245.6,503.7],[-5243.5,484]] },
  { name:'北段西堤东路边步道', width:2.75, points:[[-5264,166],[-5260.9,191],[-5253.7,215],[-5251.4,230],[-5255,251],[-5264,257.6],[-5278.5,256.5]] },
];
export const westShore = [
  [-5386,109],[-5425,133],[-5456,158],[-5485,189],[-5508,221],[-5526,254],
  [-5537,280],[-5527,282],[-5524,296],[-5528,309],[-5541,323],[-5549,356],
  [-5562,404],[-5573,450],[-5581,481],[-5594,527],[-5609,578],[-5625,642],
  [-5636,686],[-5644,715],[-5648,735],[-5659,774],
];
const surface = (geo,x,z) => Math.max(.89,geo.roadTerrainAt(x,z),geo.heightAt(x,z));
const lakeFootLevel = (geo,x,z) => Math.max(1.12,surface(geo,x,z)+.23);
export const bayGround = (geo,x,z) => surface(geo,x,z)+.28;

const corners = (row, half, y) => [
  [row.x-row.rx*half,y,row.z-row.rz*half],
  [row.x+row.rx*half,y,row.z+row.rz*half],
];

export function bayBridgeProfile(geo) {
  const deck = Math.max(surface(geo,...westHead),surface(geo,...eastHead)) + 5.9;
  const main = measuredPath([westHead,eastHead]);
  // Both mapped lake-side flights descend from the same landing. The short
  // return flight ends at the lake sidewalk's mapped bend before the bridge.
  const flights = [
    mapped['651901704'],
    [lakeSideFeet[0],northStairs[2],northStairs[1],eastHead],
    [lakeSideFeet[1],eastHead],
  ].map(points => {
    const path = measuredPath(points);
    const foot = points === mapped['651901704'] ? bayGround(geo,...points[0]) : lakeFootLevel(geo,...points[0]);
    const rows = path.sections(.36).map(row => ({...row,y:foot+(deck-foot)*row.s/path.length}));
    return {points,rows};
  });
  return {deck, main, flights};
}

function handrail(batch, trace, half) {
  for (const side of [0,1]) {
    const rail = trace.map(row => {
      const p = corners(row,half,row.y+.98)[side];
      return p;
    });
    pathTube(batch,rail,.052,'#adb2aa',5);
    for (let i=0;i<trace.length;i+=Math.max(1,Math.round(trace.length/11))) {
      const [x,y,z] = rail[i];
      cylinder(batch,x,z,y-.98,y,.055,.055,'#9caaa2',5);
    }
  }
}

export function buildBayAccess(batch,geo) {
  for (const {width,points} of bayApproaches) {
    const rows=measuredPath(points).sections(2);
    ribbon(batch,rows,-width/2,width/2,(x,z)=>points[0]===lakeSideFeet[0]?lakeFootLevel(geo,x,z):bayGround(geo,x,z),'#c6bba7',litSurface.stone);
  }
  const {deck,main,flights} = bayBridgeProfile(geo);
  const bridgeRows = main.sections(3).map(row=>({...row,y:deck}));
  ribbon(batch,bridgeRows,-1.64,1.64,()=>deck,'#c6beb0',litSurface.paleStone);
  for (let i=1;i<bridgeRows.length;i++) {
    const a=bridgeRows[i-1], b=bridgeRows[i];
    const [p,q]=corners(a,1.64,deck-.62), [r,s]=corners(b,1.64,deck-.62);
    batch.face([q,p,r,s],'#a7a79b');
    for (const side of [0,1]) {
      const p=corners(a,1.64,deck)[side],q=corners(b,1.64,deck)[side];
      batch.face([p,q,[q[0],deck-.62,q[2]],[p[0],deck-.62,p[2]]],'#bab9a9');
    }
  }
  for (const row of [bridgeRows[0],bridgeRows.at(-1)]) {
    cylinder(batch,row.x,row.z,surface(geo,row.x,row.z)-.28,deck-.48,.48,.48,'#b5b3a5',8);
    cylinder(batch,row.x,row.z,deck-.25,deck,1.85,1.85,'#c6beb0',16);
  }
  handrail(batch,bridgeRows,1.64);
  for (const {rows} of flights) {
    for (let i=1;i<rows.length;i++) {
      const a=rows[i-1],b=rows[i];
      const [p,q]=corners(a,1.12,a.y), [r,s]=corners(b,1.12,a.y);
      const [u,v]=corners(b,1.12,b.y);
      batch.top([p,q,s,r],'#c1b9aa',litSurface.paleStone);
      batch.face([r,s,v,u],'#a8a497');
    }
    handrail(batch,rows,1.12);
  }
}

const seaAlignment = measuredPath(westShore);
// Fit only the narrow seaside strip. East of the walk, the original gardens
// keep their elevations. West of the wall the inherited bank eases below sea.
export function bayShoreGrade(x,z,original) {
  if(x< -5700 || x> -5375 || z<109 || z>774)return original;
  const {side,distance}=seaAlignment.nearest(x,z);
  if(side<0 || distance>41)return original;
  const taper=Math.min(1,(z-109)/24,(774-z)/24);
  const weight=taper*Math.min(1,Math.max(0,(41-distance)/8)) * Math.min(1,distance/2.5);
  const grade=Math.min(original,.20-(distance-2.7)*.15);
  return original+(grade-original)*weight;
}

const reservedPaths = [
  {points:[westHead,eastHead],bridge:true,width:3.5},
  ...['651901704','651901705','651901706'].map(id=>({points:mapped[id],bridge:false,width:3})),
  ...bayApproaches.map(walk=>({...walk,bridge:false})),
].map(walk=>({...walk,line:measuredPath(walk.points)}));
export function replacesBayFootway(x,z,ux,uz,bridge) {
  if(x< -5665 || x> -5195 || z<155 || z>590)return false;
  return reservedPaths.some(walk=>{
    if(walk.bridge!==bridge)return false;
    const near=walk.line.nearest(x,z);
    return near.distance<walk.width/2+1 && Math.abs(ux*near.ux+uz*near.uz)>.87;
  });
}
export function coastWall(batch,geo,rows,half) {
  for (let i=1;i<rows.length;i++) {
    const lower = row => [row.x+row.rx*(half-.15),.18,row.z+row.rz*(half-.15)];
    const upper = row => [row.x+row.rx*(half-.15),bayGround(geo,row.x+row.rx*half,row.z+row.rz*half)-.08,row.z+row.rz*(half-.15)];
    batch.face([upper(rows[i-1]),lower(rows[i-1]),lower(rows[i]),upper(rows[i])],'#969488',litSurface.graniteFacing);
  }
}
