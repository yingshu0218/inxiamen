import { ShapeUtils, Vector2 } from 'three';
import ground from './shapowei-ground.json' with {type:'json'};
import plan from './shapowei-plan.json' with {type:'json'};
import { drawLandmarkPart, landmarkTier } from './landmark-detail.js';
import { litSurface as mat, prism, cylinder, randomSource } from './scenery-mesh.js';
import { ellipse, localFrame, up, rect } from './landmark-forms.js';
import { garden, apron } from './residential/court-finish.js';
import { bankXY, yardXY } from './shapowei-houses.js';

const finishes = {
  garden: ['#758c58',garden], coping: ['#b9a488',mat.graniteMall],
  curb: ['#c9b79f',mat.graniteMall], mall: ['#b8a58c',mat.graniteMall],
  lot: ['#b4a995',apron], dock: ['#999286',apron], shops: ['#b3aa99',apron],
};

// A triangle bridging two slopes can float over an alley or sink into the
// shoulder. Split only at the 5 m shore grid, including its x+z diagonals.
// Shared positions use the same terrain sample on both sides of every joint.
function splitGrid(points,emit) {
  const axes=[([x])=>x,([,z])=>z,([x,z])=>x+z];
  function cut(polygon,axis) {
    if (polygon.length<3) return;
    if (axis===3) return emit(polygon);
    const coordinates=polygon.map(axes[axis]);
    const min=Math.min(...coordinates),max=Math.max(...coordinates);
    const first=Math.floor((min+.0001)/5)+1,last=Math.ceil((max-.0001)/5)-1;
    if(first>last) return cut(polygon,axis+1);
    const limit=Math.floor((first+last)/2)*5;
    const low=[],high=[];
    for (let i=0;i<polygon.length;i++) {
      const j=(i+1)%polygon.length;
      const a=polygon[i],b=polygon[j],u=coordinates[i]-limit,v=coordinates[j]-limit;
      if(u<=0) low.push(a);
      if(u>=0) high.push(a);
      if(u*v<0) {
        const t=u/(u-v);
        const p=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
        low.push(p); high.push(p);
      }
    }
    cut(low,axis); cut(high,axis);
  }
  cut(points,0);
}

function paving(batch,geo,areas,color,style,height) {
  const positions=[],normals=[],indices=[],uv=[],cache=new Map();
  function vertex([x,z]) {
    const key=Math.round((x+5000)*1000)*2000000+Math.round(z*1000);
    if(cache.has(key)) return cache.get(key);
    const i=positions.length;
    positions.push([x,geo.roadTerrainAt(x,z)+height,z]);
    uv.push([.64*x+.768*z,.64*z-.768*x]);
    normals.push([0,1,0]);
    cache.set(key,i);
    return i;
  }
  function polygon(points) {
    const v=points.map(vertex);
    for(let i=1;i<v.length-1;i++) {
      const a=v[0],b=v[i],c=v[i+1];
      const [x,,z]=positions[a],[u,,r]=positions[b],[s,,t]=positions[c];
      const up=(r-z)*(s-x)-(u-x)*(t-z);
      if(Math.abs(up)>.00001) indices.push(a,up>0?b:c,up>0?c:b);
    }
  }
  for(const rings of areas) {
    const [outline,...holes]=rings.map(ring=>ring.map(p=>new Vector2(...p)));
    const points=rings.flat();
    for(const triangle of ShapeUtils.triangulateShape(outline,holes))
      splitGrid(triangle.map(i=>points[i]),polygon);
  }
  batch.indexedSurface(positions,normals,indices,color,style,0,uv);
}

const stalls = [
  // Start, row centre and number of bays. Keep the middle drive
  // and access to the north warehouses clear.
  [-52,-65,15],[-4,-65,19],[-52,-53,15],[-4,-53,21],
  [-52,-47,15],[-4,-47,21],[-52,-36,15],[-4,-36,12],
  [-52,-30,15],[-4,-30,12],[-52,-18,15],[-4,-18,11],
  [14,-94,14],[14,-82,14],
];
const carPaint=['#eee9d7','#e7e8e8','#495155','#d5d5ce','#8e4438','#47484a','#9ea7ad','#f7f4e9','#53677a'];
function parking(batch,geo) {
  const rng=randomSource(3846), tier=landmarkTier(batch);
  const line=(x,z,w,d,y,color='#e0d9c2')=>{
    const corners=rect(yardXY,x,z,w,d);
    batch.top(corners.map(p=>up(p,geo.roadTerrainAt(...p)+y)),color);
  };
  for (const [x,z,count] of stalls) {
    const pitch=2.65;
    for(let j=0;j<=count;j++) {
      const u=x+pitch*j;
      if(tier) {
        line(u,z,.115,5,.177);
        if(j<count) line(u+pitch/2,z+2.45,pitch,.10,.18);
      }
      if(j===count || rng()>.39) continue;
      const t=u+pitch*.5+(rng()-.5)*.23, v=z+(rng()-.5)*.4;
      const y=geo.roadTerrainAt(...yardXY(t,v))+.19;
      const color=carPaint[Math.floor(rng()*carPaint.length)], high=rng()>.71;
      const box=(a,b,w,d,bottom,top,shade,cap)=>prism(batch,rect(yardXY,a,b,w,d),y+bottom,y+top,shade,cap);
      box(t,v,1.83,4.38,.09,.86,color,color);
      box(t,v+.13,1.65,high?3.28:2.65,.86,high?1.67:1.46,'#37484e',color);
      if(tier===2) for(const side of [-1,1]) {
        for(const d of [-1.42,1.42]) box(t+side*.86,v+d,.22,.64,-.04,.55,'#303538','#303538');
        box(t+side*.62,v+2.2,.37,.05,.49,.72,'#a34735','#a34735');
      }
    }
  }
  for(const z of [-60,-41.5,-24]) {
    for(let u=-56;u<25;u+=11) line(u,z,3,.16,.192);
  }
  for(const [x,z,w,d] of [[-55,-41,1.5,56],[-8,-48,1.7,39],[5,-87,1.5,20],[52,-55,1.8,21]]) {
    for(let k=-d/2;k<d/2;k+=4) line(x,z+k+2,w,4,.21,'#697b50');
  }
}

// The three east-west breaks in the stall rows run into an open cross
// aisle on the west. Its surface stays below both street packets at joins.
function yardSurfaces(batch,geo) {
  const deck=(frame,plots,color,height,style=22)=>{
    const faces=plots.map(([u,v,w,d])=>[rect(frame,u,v,w,d)]);
    paving(batch,geo,faces,color,style,height);
  };
  deck(yardXY,[[-60,-36,5.1,114],[-9.65,-39.5,4.9,62],[57,-44,4.3,51],
    [11.2,-86,4.2,33]],'#87847c',.142);
  deck(yardXY,[[8,-41.5,136,4.92],[-2,-59,116,5.48],[-17,-24,86,5.08],
    [-22,-11,76,5.5],[32.5,-88,43,5.4],[32.5,-75,43,4.9]],'#88847c',.16);
  // Lightly worn red square west of the bays, visible in the 2025 survey.
  deck(yardXY,[[-38.4,-85.5,23.8,19.8]],'#a16d58',.15);
  const lines=[[-38.4,-85.5,21.4,.09]];
  for(const sign of [-1,1]) {
    lines.push([-38.4+10.7*sign,-85.5,.09,17.3],[-38.4,-85.5+8.65*sign,21.4,.09]);
  }
  deck(yardXY,lines,'#d8b993',.177);
  deck(yardXY,[[35,40,2.3,20],[7,36,54,3.3],[35,67.5,1.7,26]],'#b18b6b',.256);
  deck(yardXY,[[-40,-149.7,32,3.8],[-60,-124,3.5,53],[37.1,-144,3.9,80],
    [37,-168.3,13,2.5],[22,-113,27,3.6]],'#807d78',.152);
}

function furniture(part,geo,lamps) {
  const tier=landmarkTier(part);
  if (tier) {
    // Lower timber seats, set back from the through line on the boardwalk.
    for(const s of [-14,8,34,66,93,151,174,207,238]) {
      const xy=(u,v)=>bankXY(s+u,-3.62+v);
      const y=geo.heightAt(...xy(0,0))+.24;
      for(const u of [-.78,.78]) prism(part,rect(xy,u,0,.16,.48),y-.2,y+.39,'#544d40','#644d3d');
      prism(part,rect(xy,0,0,2.14,.52),y+.37,y+.49,'#795139','#9a6b44');
      prism(part,rect(xy,0,-.23,2.14,.10),y+.56,y+.88,'#895a3c','#b5835b');
    }
    for(const [x,z] of [[-59,-43],[57,-43],[-10,-61],[56,-33]]) {
      for(let j=0;j<6;j++) {
        const v=z+j*.54;
        const points=rect(yardXY,x,v,1.85,.25);
        part.top(points.map(p=>up(p,geo.heightAt(...p)+.227)),'#d8d2be');
      }
    }
  }
  const parasol=(frame,u,v,number)=>{
    const [x,z]=frame(u,v),y=geo.heightAt(x,z)+.25;
    cylinder(part,x,z,y-.2,y+2.44,.052,.042,'#675545',6);
    const color=['#e9ca8f','#b84d38','#467570','#e3d6b0'][number%4];
    cylinder(part,x,z,y+2.21,y+2.64,1.34,.095,color,8);
    if(!tier) return;
    cylinder(part,x,z,y+.67,y+.75,.53,.53,'#895c3c',8,0,'#b68c5e');
    for(const side of [-1,1]) {
      const seat=rect(frame,u+side*.76,v,.39,.44);
      prism(part,seat,y-.08,y+.44,'#82573c','#b78452');
    }
  };
  for(const [i,u] of [-9,-4,1,6,11,16].entries()) parasol(yardXY,u,41.5,i);
  for(const [i,u] of [23,80,122,199,228].entries()) parasol(bankXY,u,-3.35,i+1);
  // A line of shaded bays on the edges of the factory court, leaving
  // the gateway and the middle of the pedestrian passage open.
  for(const u of [-8,0,8,16,24]) {
    const frame=(x,z)=>yardXY(u+x,31.8+z);
    const y=geo.heightAt(...frame(0,0))+.27;
    for(const side of [-1,1]) {
      for(const v of [-1.26,1.26]) {
        prism(part,rect(frame,side*2.52,v,.105,.105),y-.28,y+2.75,'#484f47','#555b52');
      }
      part.top([up(frame(-2.8,0),y+3.37),up(frame(2.8,0),y+3.37),
        up(frame(2.8,side*1.45),y+2.64),up(frame(-2.8,side*1.45),y+2.64)],u%16?'#b56849':'#dfc299');
    }
    if(tier) prism(part,rect(frame,0,.81,4.3,.69),y-.14,y+1.02,'#775234','#a8855a');
    const [x,z]=frame(0,.1);
    lamps?.add(x,y+2.46,z,'#ffb56c',.76);
  }
}

export function buildShapoweiGround(batch,geo,plantings,lamps) {
  // This fixed mesh belongs to all distance bands. It is never drawn over
  // the raised walkways, street packet or doors of the custom halls.
  for(const [key,areas] of Object.entries(ground.paving))
    paving(batch,geo,areas,...finishes[key],.12);
  paving(batch,geo,plan.aprons,'#baa688',mat.graniteMall,.245);
  for(const [x,z,size,form] of ground.trees) {
    const y=geo.roadTerrainAt(x,z)+.12;
    plantings?.push([x,y,z,size,form,.58]);
  }
  yardSurfaces(batch,geo);
  drawLandmarkPart(batch,'停车场与树池',(part,first)=>{
    furniture(part,geo,first?lamps:null);
    parking(part,geo);
    if(!landmarkTier(part)) return;
    for(const [x,z,size] of ground.trees) {
      const y=geo.roadTerrainAt(x,z)+.18, xy=localFrame([x,z]);
      const r=Math.min(1.16,size*.165);
      const ring=ellipse(xy,0,0,r,r,8);
      prism(part,ring,y-.44,y+.14,'#978770','#586b42');
      if(landmarkTier(part)===2) cylinder(part,x,z,y+.11,y+.17,r*.5,r*.5,'#66513e',7);
    }
  },1.4);
}
