import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { MeshBatch, TAU } from './scenery-mesh.js';

const paint = {
  xiamenair: ['#1578ac', '#9bcdec'],
  hainan: ['#c51f32', '#efb434'],
  'china-southern': ['#148bbc', '#cf3c45'],
};

// Aircraft axes match the game's flight camera: +X starboard, -Z forward.
function barrel(batch, sections, cx, cy, segments, colour) {
  const rows = sections.map(([z, radius, height = radius, lift = 0]) =>
    Array.from({ length: segments }, (_, i) => {
      const a = i * TAU / segments;
      return [cx + radius * Math.cos(a), cy + lift + height * Math.sin(a), z];
    }));
  for (let j = 1; j < rows.length; j++) {
    for (let i = 0; i < segments; i++) {
      const k = (i + 1) % segments;
      batch.face([rows[j-1][i], rows[j-1][k], rows[j][k], rows[j][i]], colour(j, i));
    }
  }
  batch.face(rows[0].toReversed(), '#35414a');
  batch.face(rows.at(-1), '#657179');
}

// Nominal fuselage length and span. Cross-sections, landing gear, engines and
// light placements are deliberately simplified for observer traffic only.
export const trafficTypes={
  B738:{label:'737-800',length:39.5,span:35.8,radius:1.88,clearance:3.34,noseGear:-12.5,axle:2.9,tyre:.55,
    tip:[17.9,3.55,7.8],nav:[17.05,1.3,6.45],engineX:4.85},
  A21N:{label:'A321neo',length:44.51,span:35.8,radius:1.98,clearance:3.74,noseGear:-16,axle:3.6,tyre:.61,
    tip:[17.9,3.16,7.48],nav:[16.58,1.25,5.75],engineX:5.72},
};
function makeBody(id,type) {
  const [primary, accent] = paint[id];
  const b = new MeshBatch();
  const jet=trafficTypes[type],neo=type==='A21N',end=jet.length/2,r=jet.radius;
  const front=-end+6.6,back=end-7.5;
  barrel(b,[[-end,.12,.17,-.37],[-end+1,.92,.75,-.29],[-end+2.9,1.53,1.47],
    [-end+4.8,r*.97,r*.98],[front,r,r],[back,r,r],[end-5,r*.84,r*.83,.23],
    [end-1.6,.72,.84,.59],[end,.17,.22,.85]],0,0,16,(j,i)=>{
    if((j===2||j===3) && [0,1,6,7].includes(i))return '#263e50';
    if(i===8||i===15)return primary;
    return i>8 && i<15?'#bbc5ca':'#f3f4f3';
  });
  for(const s of [-1,1]){
    const wing=(points,color)=>b.face(points.map(([x,y,z])=>[s*x,y,z]),color);
    const root=neo?-5.7:-5.15, x=jet.engineX;
    wing([[1.25,-.78,root],[x,-.44,-2.62],[x,-.39,3.37],[1.25,-.8,6.7]],'#ccd3d6');
    wing([[x,-.44,-2.62],jet.nav,[jet.nav[0],1.29,jet.nav[2]+1.46],[x,-.39,3.37]],'#b4c1c6');
    wing([jet.nav,[jet.tip[0],jet.tip[1],jet.tip[2]-.51],jet.tip,[jet.nav[0],1.29,jet.nav[2]+1.46]],primary);
    wing([[.7,.74,end-7],[neo?6.2:7.1,1.5,end-2.8],[neo?6.2:7.1,1.56,end-1.29],[.7,1,end-3.45]],'#b8c1c7');
    wing([[x-.14,-.38,-2.2],[x+.14,-.38,-2.2],[x+.19,-1.62,-3.3],[x-.2,-1.62,-3.3]],'#83949e');
    const fan=neo?1.26:1.02;
    barrel(b,[[-5.45,fan*.88],[-5.21,fan,neo?fan:.94],[-3.13,fan,neo?fan:.94],
      [-1.25,fan*.68],[-.65,.43]],s*x,neo?-1.8:-1.64,12,
      j=>j===1?'#a8b3b8':j===4?'#74828a':'#e6e9ea');
    const doors=neo?[front+.6,-4.5,4.3,back-.5]:[front+.6,back-.5];
    for(let z=front+.33;z<back-.25;z+=.79){
      if(doors.some(door=>Math.abs(door-z)<.59))continue;
      b.face([[s*r,.17,z],[s*r,.17,z+.34],[s*(r-.06),.5,z+.34],[s*(r-.06),.5,z]],'#334c5c');
    }
    for(const z of doors)b.face([[s*r,-.65,z-.38],[s*r,-.65,z+.38],[s*r,.72,z+.38],[s*r,.72,z-.38]],'#c5ced1');
    const fin=(points,color)=>b.face(points.map(([y,z])=>[s*.15,y,end+z]),color);
    fin([[1.12,neo?-9.7:-11],[8.18,-4.1],[8.39,-1.54],[.75,-1.6]],primary);
    fin([[4.1,-7.2],[6.8,-4.45],[7.1,-2.3],[6.3,-3.3]],accent);
  }
  return b;
}

function makeGear(type) {
  const {noseGear,axle,tyre,clearance}=trafficTypes[type];
  const b = new MeshBatch();
  for (const [x,z,r] of [[0,noseGear,.43],[-2.83,axle,tyre],[2.83,axle,tyre]]) {
    const cy = -clearance + r;
    for (const side of [-.21,.21]) {
      const wheel = {
        face(points, color) {
          b.face(points.map(([u,v,w]) => [x+side+w*.68, cy+v, z-u]), color);
        },
      };
      barrel(wheel,[[-.27,r*.83],[-.22,r],[.22,r],[.27,r*.83]],0,0,12,() => '#31383a');
    }
    b.face([[x-.13,cy,z],[x+.13,cy,z],[x+.13,-1,z],[x-.13,-1,z]], '#869499');
    b.face([[x,cy,z-.13],[x,cy,z+.13],[x,-1,z+.13],[x,-1,z-.13]], '#869499');
  }
  return b;
}

export function createTrafficModels() {
  const material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: .62 });
  const geometries = new Map();
  function geometry(key, batch) {
    if (!geometries.has(key)) {
      const mesh = batch().finish(new Group(), material, key);
      geometries.set(key, mesh.geometry);
    }
    return geometries.get(key);
  }
  return {
    create(airlineId,type='B738') {
      const body = new Mesh(geometry(airlineId+'-'+type, () => makeBody(airlineId,type)), material);
      const gear = new Mesh(geometry('gear-'+type, ()=>makeGear(type)), material);
      body.add(gear);
      body.userData.type=type;
      return { body, gear };
    },
    dispose() {
      for (const geo of geometries.values()) geo.dispose();
      geometries.clear();
      material.dispose();
    },
  };
}
