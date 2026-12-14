import carving from './jinbang-carving.json' with {type:'json'};
import crowns from './jinbang-trees.json' with {type:'json'};
import { measuredPath, ribbon } from '../measured-path.js';
import { groundY, litSurface, prism, cylinder } from '../scenery-mesh.js';
import { localFrame, paveFootprint, rect, sweptRoof, up } from '../landmark-forms.js';

// Shared sidewalk hand-off at the north entrance. The road runs to the east.
const forecourt=[[-1990,1109],[-1992,1116],[-1993,1130],[-1996,1140],[-2002,1150],
  [-2002,1165],[-2000,1177],[-2002,1194],[-2002,1211],[-1999,1221],[-1993,1230],
  [-1995,1240],[-2004,1251],[-2005,1262],[-2002,1276],[-2003,1288]];
const ascent=[forecourt.at(-1),[-2005,1295],[-2002,1302],[-1997,1309],[-1999,1315],
  [-2004,1319],[-2010,1322],[-2013,1324],[-2026,1323],[-2037,1327],[-2046,1332],
  [-2058,1337],[-2063,1340],[-2063,1347],[-2058,1351],[-2045,1353],[-2036,1356],[-2027,1359]];
const caveSpur=[[-2004,1319],[-2001,1321],[-1999,1323],[-1997,1326]];
const walks=[[forecourt,4.2],[ascent,2.25],[caveSpur,1.5]].map(([points,width])=>({path:measuredPath(points),width}));
const court=[[-2003,1181],[-1998,1182],[-1998,1205],[-1996,1217],[-2003,1220],[-2008,1208],[-2008,1191]];
const grotto=localFrame([-1996.5,1327],-.66);
const teahouse=localFrame([-2044,1350],-.36);

export function jinbangReserved(x,z){
  if(x< -2077 || x> -1984 || z<1107 || z>1371)return false;
  return walks.some(({path,width})=>path.nearest(x,z).distance<width/2+3)
    || Math.hypot(x+1996.5,z-1327)<11 || Math.hypot(x+2044,z-1350)<10
    || (x>=-2009 && x<=-1997 && z>=1182 && z<=1221);
}

function stones(batch,geo){
  // Irregular bands recreate the weathered slabs and leave the NW-facing mouth open.
  const base=groundY(geo,-1996.5,1327);
  function block(u,v,rx,rz,bottom,height,lean,seed) {
    const levels=[[0,.72],[.13,.97],[.49,1],[.82,.9],[1,.60]];
    const sides=11;
    const rings=levels.map(([t,r])=>Array.from({length:sides},(_,i)=>{
      const a=2*Math.PI*i/sides,noise=1+.11*Math.sin(i*4.8+seed);
      const p=grotto(u+rx*r*noise*Math.cos(a)+lean*t,v+rz*r*noise*Math.sin(a));
      return up(p,base+bottom+height*t+.20*Math.sin(i*2.8+seed)*t);
    }));
    for(let j=1;j<rings.length;j++)for(let i=0;i<sides;i++){
      const next=(i+1)%sides;
      batch.face([rings[j-1][i],rings[j][i],rings[j][next],rings[j-1][next]],
        ['#a69a88','#9e9382','#a99e8e','#b1a591'][(i+seed)%4],litSurface.sunlightCliff,seed*.09);
    }
    batch.top(rings.at(-1),'#b9ae9b',litSurface.sunlightCliff);
    batch.face(rings[0],'#746d64',litSurface.sunlightCliff);
    return rings;
  }
  // Bedrock skirts follow the uphill side and taper into the forest floor.
  for(const [u,v,rx,rz,h,lean,seed] of [
    [-8,3,4.9,4.7,4.2,1,3],[-8.5,9,6,5.7,5.4,-1.2,4],[-4.8,12,6.3,6,6.8,-1.1,2],
    [1,14,6.7,5.7,7.4,.9,1],[7.3,12,5.4,4.7,6.3,-1,3],[10,6.2,4.3,5.3,4.7,-.7,5],
    [8.3,-.8,4,4.1,3.3,-.6,1],[6.2,-4.5,3.2,2.8,2.5,-.4,2],[-6,-4.4,3.3,3.7,2.4,.6,3]
  ])block(u,v,rx,rz,-1.5,h,lean,seed);
  block(-4.7,1.8,3.15,5.4,-1.7,7.1,.9,2);
  block(4.8,1.5,3.15,5.6,-1.8,8.3,-.6,4);
  block(0,6.3,5.5,3.2,-1.6,10,-1.2,1);
  const cap=block(.2,1.2,6.2,5.4,3.4,10.4,-1.5,3);
  // Project the photographed cuts onto the two actual triangles of the cap face.
  const [a,b,c,d]=[cap[1][8],cap[2][8],cap[2][9],cap[1][9]];
  for(const tri of carving.triangles){
    const face=tri.map(([u,v])=>{
      const x=.98-.96*u,y=.93-.56*v;
      const q=a.map((n,k)=>x<y ? (1-y)*n+(y-x)*b[k]+x*c[k] : (1-x)*n+y*c[k]+(x-y)*d[k]);
      q[0]-=.022;q[2]-=.027;
      return q;
    });
    // The source vector rings use image coordinates with Y increasing downwards.
    const [p,q,r]=face;
    const nx=(q[1]-p[1])*(r[2]-p[2])-(q[2]-p[2])*(r[1]-p[1]);
    const nz=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
    batch.face(nx+nz>0?face.reverse():face,'#8e3140');
  }
  block(2.8,7.4,4.6,4.1,5.3,10,.7,5);
  block(-7.2,4.8,3.1,3,-1.8,5.6,-.4,1);
}

function rockSteps(batch,geo,path,width){
  const rows=path.sections(.72);
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1], b=rows[i];
    const ring=[[-1,a],[1,a],[1,b],[-1,b]].map(([sign,p])=>[p.x+sign*width*p.rx/2,p.z+sign*width*p.rz/2]);
    const ys=ring.map(p=>groundY(geo,...p)),y=Math.max(...ys)+.11;
    prism(batch,ring,Math.min(...ys)-.15,y,'#928d81',i%5===0?'#c3bdae':'#b7b3a7',litSurface.stone);
  }
}

export function buildJinbang(batch,geo,lamps,obstacles,signs,plantings){
  const soil=(x,z)=>groundY(geo,x,z);
  paveFootprint(batch,court,(x,z)=>soil(x,z)+.09,'#acaaa1',3);
  ribbon(batch,walks[0].path.sections(1.6),-2.1,2.1,(x,z)=>soil(x,z)+.14,'#c6c1b4',litSurface.stone);
  for(const {path,width} of walks.slice(1))rockSteps(batch,geo,path,width);
  stones(batch,geo);
  // Two-storey Yingxian tea house. Keep the hillside passage outside the footprint.
  const roofBase=soil(-2044,1350), footprint=rect(teahouse,0,-3.7,10.2,6.3);
  prism(batch,footprint,roofBase-1.7,roofBase+.55,'#9a9284','#b9af9b',litSurface.stone);
  prism(batch,rect(teahouse,0,-4.7,8.5,3.7),roofBase+.55,roofBase+6.3,'#c3ad91','#b2a18b',litSurface.portico);
  prism(batch,footprint,roofBase+3.1,roofBase+3.5,'#8a6650','#ad9d87',litSurface.stone);
  for(const u of [-4.75,-1.6,1.6,4.75]){
    const [x,z]=teahouse(u,-.8);cylinder(batch,x,z,roofBase+.5,roofBase+6.5,.17,.15,'#885d46',8);
  }
  sweptRoof(batch,teahouse,0,-3.7,11.8,7.9,roofBase+6.4,1.9,'#716c60','#8a8273',.36);
  obstacles.add(footprint,roofBase+8.4);
  // Crowns sampled from the March 2025 image, with a clear route and viewing aperture.
  for(const [x,z,size] of crowns){
    if(jinbangReserved(x,z) || Math.hypot(x+2007,z-1316)<12)continue;
    plantings.push([x,soil(x,z),z,size,Math.abs(x+z)%4,.54+size*.012]);
  }
  // Narrow planted margins along the north approach, bounded by the public sidewalk.
  for(const side of [-1,1]){
    const rows=walks[0].path.sections(1.2).filter(row=>row.s>3 && row.s<87);
    ribbon(batch,rows,side===-1?-4.1:2.1,side===-1?-2.1:4.1,(x,z)=>soil(x,z)+.11,'#6c7854',0);
    for(let i=2;i<rows.length;i+=2){
      const row=rows[i],x=row.x+row.rx*3.1*side,z=row.z+row.rz*3.1*side;
      plantings.push([x,soil(x,z),z,1.15+(i%4)*.2,8+(i%3),.76]);
      if(i%14===2){
        const tx=x+row.rx*side*.55,tz=z+row.rz*side*.55;
        plantings.push([tx,soil(tx,tz),tz,6+(i%5),1,.73]);
        cylinder(batch,tx,tz,soil(tx,tz)-.12,soil(tx,tz)+2.85,.21,.12,'#796e5b',8);
      }
    }
  }
  // Banyan shade in the entrance court, retaining a clear strip down the middle.
  for(const [x,z,size] of [[-2006,1190,9],[-2006,1204,11],[-1997,1214,7],[-1997,1161,7],[-2010,1268,8]]){
    plantings.push([x,soil(x,z),z,size,1,.65]);
    cylinder(batch,x,z,soil(x,z)-.14,soil(x,z)+size*.41,.43,.27,'#706652',8);
  }
}
