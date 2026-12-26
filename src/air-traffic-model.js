import { DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, TextureLoader } from 'three';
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
// The main axle is also the ground rotation pivot in airport-flight-motion.js.
export const trafficTypes={
  B738:{label:'737-800',length:39.5,span:35.8,radius:1.88,clearance:3.34,noseGear:-15.35,axle:.25,tyre:.55,
    tip:[17.9,3.55,7.8],nav:[17.05,1.3,6.45],engineX:4.85},
  A21N:{label:'A321neo',length:44.51,span:35.8,radius:1.98,clearance:3.74,noseGear:-17.18,axle:-.26,tyre:.61,
    tip:[17.9,3.16,7.48],nav:[16.58,1.25,5.75],engineX:5.72},
};
// One shared atlas for both types. The four rows are laid out in metres by
// tools/prepare-traffic-paint.py. All unpainted parts sample a white patch.
const atlasUV = (x,y) => [x/2048,y/1280];
const neutral = atlasUV(1830,1100);
const white = '#ffffff';

function hull(batch, jet, neo) {
  const end = jet.length/2, r = jet.radius;
  // [station, half breadth, half height, vertical offset]. The 737 has a
  // sharper radome and a break below the windscreen, the Airbus a round nose.
  const stations = [
    [-end,.034,.045,neo?-.54:-.67],
    [-end+.40,neo?.88:.69,neo?.65:.45,neo?-.41:-.55],
    [-end+1.54,neo?1.44:1.19,neo?1.13:.90,-.33],
    [-end+2.94,neo?1.75:1.52,neo?1.57:1.37,-.15],
    [-end+4.76,r*.96,r*.94,-.04], [-end+6.7,r,r,0], [end-8.2,r,r,0],
    [end-5.45,r*.88,r*.83,.23], [end-1.65,.74,.80,.59], [end,.18,.2,.85],
  ];
  // Separate UVs along the spine and keel; share vertices everywhere else.
  for (const side of [-1,1]) {
    const points=[], normals=[], indices=[], uvs=[];
    const row=(neo?2:0)+(side>0?1:0);
    for (let j=0;j<stations.length;j++) {
      const [z,w,h,lift] = stations[j];
      const a=stations[Math.max(0,j-1)], b=stations[Math.min(j+1,stations.length-1)];
      for (let i=0;i<=8;i++) {
        const angle=(i-4)*TAU/16;
        const c=i===0 || i===8 ? 0 : side*Math.cos(angle), s=Math.sin(angle), y=lift+h*s;
        const nx=c/w, ny=s/h;
        const nz=-(nx*c*(b[1]-a[1])+ny*(s*(b[2]-a[2])+b[3]-a[3]))/(b[0]-a[0]);
        const d=Math.hypot(nx,ny,nz);
        points.push([w*c,y,z]);
        normals.push([nx/d,ny/d,nz/d]);
        const u=24+2000*(z+end)/jet.length;
        uvs.push(atlasUV(u,row*224+(2.4-y)*224/4.8));
        if (j && i) {
          const k=j*9+i;
          indices.push(...(side>0?[k-10,k-9,k,k-10,k,k-1]:[k-10,k,k-9,k-10,k-1,k]));
        }
      }
    }
    batch.indexedSurface(points,normals,indices,white,0,0,uvs);
  }
  for (const [z,w,h,lift] of [stations[0],stations.at(-1)]) {
    const cap=Array.from({length:16},(_,i)=>[w*Math.cos(i*TAU/16),lift+h*Math.sin(i*TAU/16),z]);
    batch.face(z<0?cap.reverse():cap,z<0?'#f8f9f9':'#536065',0,0,cap.map(()=>neutral));
  }
}

function nacelle(batch, cx, neo) {
  const r=neo?1.27:1.04, cy=neo?-1.83:-1.67;
  // Recessed inlet, polished lip, fan case, exhaust. Clip the bottom of
  // the CFM56 cowl on the lower-slung 737.
  const profile=[[-5.13,.78],[-5.47,.89],[-5.25,1],[-2.68,.98],[-1.27,.65],[-.64,.4]];
  const rings=profile.map(([z,w])=>Array.from({length:12},(_,i)=>{
    const angle=i*TAU/12;
    const s=Math.sin(angle);
    return [cx+r*w*Math.cos(angle),cy+r*w*(neo?s:Math.max(-.84,s)),z];
  }));
  const colors=['#43515e','#b4c1c9','#f7f8f8','#cdd4d7','#66717a'];
  for(let j=0;j<rings.length-1;j++) {
    const slope=(profile[j][1]-profile[j+1][1])*r;
    const dz=profile[j+1][0]-profile[j][0], d=Math.hypot(slope,dz);
    const n=i=>[dz*Math.cos(i*TAU/12)/d,dz*Math.sin(i*TAU/12)/d,slope/d];
    for(let i=0;i<12;i++) {
      const k=(i+1)%12;
      batch.face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],colors[j],0,0,
        [neutral,neutral,neutral,neutral],[n(i),n(k),n(k),n(i)]);
    }
  }
  const disk=rings[0].toReversed();
  batch.face(disk,white,0,0,disk.map(([x,y])=>atlasUV(1264+198*(x-cx)/r,1088-198*(y-cy)/r)));
  batch.face(rings.at(-1),'#232831',0,0,rings[0].map(()=>neutral));
}

function xiamenTail(batch, side, end, neo) {
  const top=neo?8.02:9.20;
  const outline=[[.8,-1.61],[top,-.87],[top,neo?-3.16:-2.32],
    [neo?2.41:2.94,neo?-7.54:-7.45],[neo?1.74:2.35,neo?-8.71:-8.22],
    [1.64,neo?-9.45:-11.76],[.82,-7.1]];
  const skin=outline.map(([y,z])=>[side*(.247-.023*y),y,end+z]);
  const uv=outline.map(([y,z])=>atlasUV((neo?528:0)+512+40*z,1280-40*y));
  // Triangulate the concave dorsal fillet from the aft root.
  batch.face(skin,white,0,0,uv);
  if (side<0) return;
  for (let i=0;i<5;i++) {
    const a=skin[i], b=skin[i+1];
    batch.face([a,b,[-b[0],b[1],b[2]],[-a[0],a[1],a[2]]],i===2?'#bcc9ce':'#0087cf',0,0,
      [neutral,neutral,neutral,neutral]);
  }
}


function makeBody(id,type) {
  const [primary, accent] = paint[id];
  const b = new MeshBatch();
  const jet=trafficTypes[type],neo=type==='A21N',end=jet.length/2,r=jet.radius;
  const front=-end+6.6,back=end-7.5;
  const xm=id==='xiamenair';
  if (xm) hull(b,jet,neo);
  else barrel(b,[[-end,.12,.17,-.37],[-end+1,.92,.75,-.29],[-end+2.9,1.53,1.47],
    [-end+4.8,r*.97,r*.98],[front,r,r],[back,r,r],[end-5,r*.84,r*.83,.23],
    [end-1.6,.72,.84,.59],[end,.17,.22,.85]],0,0,16,(j,i)=>{
    if((j===2||j===3) && [0,1,6,7].includes(i))return '#263e50';
    if(i===8||i===15)return primary;
    return i>8 && i<15?'#bbc5ca':'#f3f4f3';
  });
  for(const s of [-1,1]){
    const wing=(points,color)=>b.face(points.map(([x,y,z])=>[s*x,y,z]),color,0,0,
      xm?points.map(()=>neutral):undefined);
    const root=neo?-5.7:-5.15, x=jet.engineX;
    wing([[1.25,-.78,root],[x,-.44,-2.62],[x,-.39,3.37],[1.25,-.8,6.7]],'#ccd3d6');
    wing([[x,-.44,-2.62],jet.nav,[jet.nav[0],1.29,jet.nav[2]+1.46],[x,-.39,3.37]],'#b4c1c6');
    const tipFront=[jet.tip[0],jet.tip[1],jet.tip[2]-.51];
    const navBack=[jet.nav[0],1.29,jet.nav[2]+1.46];
    if (xm) {
      // Blended 737 winglet / steeper A321 sharklet. Preserve lamp vertices.
      const elbow=[jet.nav[0]+(neo?.44:.36),neo?1.68:1.58,jet.nav[2]+.33];
      const trailing=[elbow[0],elbow[1],navBack[2]-.01];
      wing([jet.nav,elbow,trailing,navBack],'#e0e4e5');
      wing([elbow,tipFront,jet.tip,trailing],'#f3f6f7');
      const nose=[x,-.44,-2.62], lower=[x,-.75,-2.34];
      wing([[1.25,-.78,root],nose,lower,[1.25,-1.14,root+.4]],'#98a5ad');
      wing([nose,jet.nav,lower],'#a3afb6');
      wing([lower,jet.nav,navBack,[x,-.39,3.37]],'#c3cdd2');
      wing([[1.25,-1.14,root+.4],lower,[x,-.39,3.37],[1.25,-.8,6.7]],'#c9d1d6');
      for (const off of [-.13,.13])
        wing([[x+off,-.93,-4.28],[x+off,-.49,-2.54],[x+off,-.44,-.76],[x+off,-1.54,-1.79]],'#c8d1d4');
    } else wing([jet.nav,tipFront,jet.tip,navBack],primary);
    wing([[.7,.74,end-7],[neo?6.2:7.1,1.5,end-2.8],[neo?6.2:7.1,1.56,end-1.29],[.7,1,end-3.45]],'#b8c1c7');
    wing([[x-.14,-.38,-2.2],[x+.14,-.38,-2.2],[x+.19,-1.62,-3.3],[x-.2,-1.62,-3.3]],'#83949e');
    if (xm) {
      xiamenTail(b,s,end,neo);
      nacelle(b,s*x,neo);
      continue;
    }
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

const mainX = 2.83;
const mountY = (main,xm) => main ? (xm ? -.70 : -.60) : -.75;

function makeGear(type, xm) {
  const {noseGear,axle,tyre,clearance}=trafficTypes[type];
  const b = new MeshBatch();
  for (const [x,z,r] of [[0,noseGear,.43],[-mainX,axle,tyre],[mainX,axle,tyre]]) {
    const cy = -clearance + r, top = mountY(x,xm);
    if (xm && !x) {
      for (const s of [-1,1]) {
        const cover=[[s*.28,-1.48,z-1.29],[s*.28,-2.05,z-1.29],[s*.28,-2.20,z-.03],[s*.28,-1.49,z-.03]];
        b.face(cover,'#0089c7',0,0,cover.map(()=>neutral));
      }
    }
    for (const side of [-.21,.21]) {
      const wheel = {
        face(points, color) {
          const cap = points.length > 4;
          const uvs = points.map(([u,v]) => cap ? atlasUV(1600+144*u/r,1088-144*v/r) : neutral);
          const vertices=points.map(([u,v,w]) => [x+side+w*.68, cy+u, z+v]);
          b.face(vertices,cap && xm ? '#f5f7f9' : color,0,0,uvs);
        },
      };
      barrel(wheel,[[-.27,r*.83],[-.22,r],[.22,r],[.27,r*.83]],0,0,xm && !x ? 10 : 12,() => '#31383a');
    }
    const uvs = [neutral, neutral, neutral, neutral];
    b.face([[x-.13,cy,z],[x+.13,cy,z],[x+.04,top,z],[x-.04,top,z]], '#869499',0,0,uvs);
    b.face([[x,cy,z-.13],[x,cy,z+.13],[x,top,z+.13],[x,top,z-.13]], '#869499',0,0,uvs);
    if (xm && x) {
      const brace=x-Math.sign(x)*1.1;
      b.face([[x,cy+.24,z],[x,cy+.43,z],[brace,-.82,z],[brace,-1.10,z]],'#adb7bf',0,0,uvs);
    }
  }
  return b;
}

// Rotate main legs inboard and the nose leg forward. Two relative targets
// encode the sine and cosine terms of each rigid rotation, so a half-folded
// wheel stays round. The fleet still shares one geometry and draw per gear.
function hingeGear(geometry, type, xm) {
  const {position, normal} = geometry.attributes;
  for (const attribute of [position, normal]) {
    const sine=[], cosine=[];
    for (let i=0;i<position.count;i++) {
      const x=position.getX(i), main=Math.abs(x)>1, sign=Math.sign(x);
      const point=attribute===position;
      const dy=attribute.getY(i)-(point ? mountY(main,xm) : 0);
      if (main && Math.abs(x) < 2) {
        // The inboard end of each drag brace stays on the wing.
        sine.push(0,0,0);
        cosine.push(0,0,0);
      } else if (main) {
        const dx=attribute.getX(i)-(point ? sign*mainX : 0);
        sine.push(sign*dy,-sign*dx,0);
        cosine.push(-dx,-dy,0);
      } else {
        const dz=attribute.getZ(i)-(point ? trafficTypes[type].noseGear : 0);
        sine.push(0,-dz,dy);
        cosine.push(0,-dy,-dz);
      }
    }
    geometry.morphAttributes[attribute===position?'position':'normal']=[
      new Float32BufferAttribute(sine,3),new Float32BufferAttribute(cosine,3),
    ];
  }
  geometry.morphTargetsRelative=true;
  geometry.computeBoundingSphere();
}

export function setTrafficGear(gear, extension) {
  gear.visible = extension > .01;
  const angle = (1-extension)*Math.PI/2;
  gear.morphTargetInfluences[0] = Math.sin(angle);
  gear.morphTargetInfluences[1] = 1-Math.cos(angle);
}

export function createTrafficModels() {
  const material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: .62 });
  const xiamenMaterial = material.clone();
  const geometries = new Map();
  let atlas;
  function bodyMaterial(id) {
    if (id !== 'xiamenair') return material;
    if (!atlas && typeof document !== 'undefined' && document.createElementNS) {
      atlas = new TextureLoader().load('/aircraft/xiamenair-traffic.webp', texture => {
        if (texture !== atlas) return;
        texture.colorSpace = SRGBColorSpace;
        texture.flipY = false;
        texture.anisotropy = 4;
        xiamenMaterial.map = texture;
        xiamenMaterial.needsUpdate = true;
      });
    }
    return xiamenMaterial;
  }
  function geometry(key, batch, prepare) {
    if (!geometries.has(key)) {
      const mesh = batch().finish(new Group(), material, key);
      prepare?.(mesh.geometry);
      geometries.set(key, mesh.geometry);
    }
    return geometries.get(key);
  }
  return {
    create(airlineId,type='B738') {
      const body = new Mesh(geometry(airlineId+'-'+type, () => makeBody(airlineId,type)), bodyMaterial(airlineId));
      const xm = airlineId === 'xiamenair';
      const gearGeometry=geometry((xm?'mf-gear-':'gear-')+type,
        ()=>makeGear(type,xm), geo=>hingeGear(geo,type,xm));
      const gear = new Mesh(gearGeometry, body.material);
      body.add(gear);
      body.userData.type=type;
      return { body, gear };
    },
    dispose() {
      for (const geo of geometries.values()) geo.dispose();
      geometries.clear();
      atlas?.dispose();
      atlas = undefined;
      xiamenMaterial.dispose();
      material.dispose();
    },
  };
}
