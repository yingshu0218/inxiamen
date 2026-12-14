import layout from './huli-creative-layout.json' with { type: 'json' };
import { ellipse, localFrame, paveFootprint, rect, up } from './landmark-forms.js';
import { box, cylinder, groundY, litSurface, mix, prism, signedArea } from './scenery-mesh.js';

const materials = {
  factory: ['#9a9280', '#8e8b7b', litSurface.hallWindow],
  brick: ['#8d5847', '#817467', litSurface.hallWindow],
  hall: ['#bbbfc0', '#c8c3ad', litSurface.railGlass],
  office: ['#d3cfc0', '#777975', litSurface.office],
  port: ['#a09f92', '#737870', litSurface.office],
  atrium: ['#b2afa1', '#ccc5b3', litSurface.shopfront],
  concrete: ['#9f9e94', '#a8a394', 0],
  roof: ['#797c76', '#6c736e', 0],
};

function facade(batch, ring, floor, height, finish) {
  const edges = signedArea(ring) > 0 ? ring : ring.toReversed();
  const office = finish === 'office' || finish === 'port';
  const levels = office ? (finish === 'office' ? 6 : 5) : 1;
  for (const [i, a] of edges.entries()) {
    const b = edges[(i + 1) % edges.length], dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (length < 9) continue;
    const bays = Math.max(2, Math.round(length / (office ? 4.1 : 5.3)));
    const pane = (u, y) => [mix(a[0], b[0], u) + .08 * dz / length,
      floor + y, mix(a[1], b[1], u) - .08 * dx / length];
    for (let storey = 0; storey < levels; storey++) {
      const row = storey * height / levels, opening = storey ? 1.65 : Math.min(height - 1.5, 2.8);
      for (let bay = 0; bay < bays; bay++) {
        const u = (bay + .13) / bays, v = (bay + (office ? .86 : .79)) / bays;
        const y = row + (storey ? 1.05 : .38);
        const glaze = finish === 'port' && (bay + 2 * storey) % 4 === 1 ? '#607d80' : '#465b5c';
        batch.face([pane(u,y), pane(u,y+opening), pane(v,y+opening), pane(v,y)],
          glaze, storey ? litSurface.office : litSurface.shopfront);
      }
    }
  }
}

function building(batch, geo, obstacles, tier, initial, part) {
  const { ring, finish, height, roofDetails = [] } = part;
  const levels = ring.map(point => groundY(geo, ...point)).sort((a,b) => a-b);
  const floor = levels[levels.length >> 1];
  const [wall, roof, style] = materials[finish];
  const detailed = tier === 2 && !['roof', 'concrete', 'hall'].includes(finish);
  prism(batch, ring, levels[0] - .55, floor + height, wall, roof, tier && !detailed ? style : 0);
  if (detailed) facade(batch, ring, floor, height, finish);
  if (initial) obstacles.add(ring, floor + height);
  if (!tier) return;
  for (const detail of roofDetails) {
    const [rim, cap] = materials[detail.finish];
    prism(batch, detail.ring, floor + detail.bottom, floor + detail.bottom + detail.height, rim, cap);
  }
}

function grounds(batch, geo, parts) {
  for (const { ring, color } of parts) {
    paveFootprint(batch, ring, (x,z) => groundY(geo,x,z) + .24, color, 2, litSurface.railPlaza);
  }
}

function fashionHall(batch, geo, tier) {
  const x = -3219.94, z = -3928.3, floor = groundY(geo,x,z);
  for (const [length, angle, [cx, cz]] of [[26.3, Math.PI/2, [x,z]], [31.5, 0, [-3203.6,-3914.45]]]) {
    const xy = localFrame([cx,cz], angle);
    const count = tier === 2 ? Math.round(length / 1.55) : Math.round(length / 3.1);
    for (let i = 0; i < count; i++) {
      const u = -length/2 + length*i/count, v = -length/2 + length*(i+1)/count;
      const shift = angle ? 1 : -1;
      const base = up(xy(u,0),floor+.48), peak = up(xy((u+v)/2,.94*shift),floor+10.1);
      const next = up(xy(v,0),floor+.48);
      batch.face([base,up(xy(u,0),floor+9.95),peak,next],'#c9ccc5',litSurface.graniteMall);
      batch.face([peak,up(xy(v,0),floor+9.95),next],'#9da9a7',litSurface.graniteMall);
    }
  }
}

function factoryYard(batch, geo, obstacles, tier, initial) {
  grounds(batch,geo,layout.grounds.huamei);
  const [x,z] = [-3078.1,-4056.9], floor = groundY(geo,x,z);
  cylinder(batch,x,z,floor-.2,floor+25.8,1.37,.84,'#90654d',tier ? 16 : 9,0,'#493f35');
  if (tier) cylinder(batch,x,z,floor+25.8,floor+26.22,.96,.96,'#5a5142',16);
  if (initial) obstacles.add(ellipse(localFrame([x,z]),0,0,1.37,1.37,10),floor+26.22);
  if (tier) fashionHall(batch,geo,tier);
}

function stairWing(batch, x, segments, width, tier) {
  const red = '#b62f21';
  for (let i = 1; i < segments.length; i++) {
    const [a,y] = segments[i-1], [b,h] = segments[i];
    const side = edge => [[edge,y-.42,a],[edge,y+.45,a],[edge,h+.45,b],[edge,h-.42,b]];
    const sides = [side(x), side(x + width).reverse()];
    for (const edge of b < a ? sides.map(face => face.reverse()) : sides) batch.face(edge,red,litSurface.studioRibbon);
    if (tier !== 2) {
      batch.top([[x,y+.15,a],[x+width,y+.15,a],[x+width,h+.15,b],[x,h+.15,b]],'#cc4130');
      continue;
    }
    const steps = Math.max(2, Math.ceil(Math.abs(h-y) / .22));
    for (let j = 0; j < steps; j++) {
      const za = mix(a,b,j/steps), zb = mix(a,b,(j+1)/steps), at = mix(y,h,j/steps) + .1;
      batch.top([[x+.08,at,za],[x+width-.08,at,za],[x+width-.08,at,zb],[x+.08,at,zb]],'#b9ab99');
      const next = mix(y,h,(j+1)/steps) + .1;
      batch.face([[x+.08,at,zb],[x+.08,next,zb],[x+width-.08,next,zb],[x+width-.08,at,zb]],'#936f63');
    }
  }
}

function butterfly(batch, geo, tier) {
  const x = -3033.4, z = -3976.1, y = groundY(geo,x,z);
  const wingHeights = [[1.1,6.6], [9.6,6.6], [13.5,10.2], [17.6,13.2], [21.6,16.3], [24.2,19.5]];
  for (const [edge,center] of wingHeights) {
    for (const sign of [-1,1]) {
      const wing = [[z + sign*10.8,y+edge], [z+sign*7.2,y+mix(edge,center,.52)],
        [z+sign*3.1,y+mix(edge,center,.89)], [z,y+center]];
      stairWing(batch,x,wing,tier ? 2.8 : 2.0,tier);
    }
  }
}

function coveredWalk(batch, geo, path, width, tier) {
  for (let i = 1; i < path.length; i++) {
    const [ax,az,a] = path[i-1], [bx,bz,b] = path[i], length = Math.hypot(bx-ax,bz-az);
    const u = width*(bz-az)/(2*length), v = -width*(bx-ax)/(2*length);
    const yo = groundY(geo,ax,az) + a, yt = groundY(geo,bx,bz) + b;
    const corners = [[ax-u,yo,az-v],[ax+u,yo,az+v],[bx+u,yt,bz+v],[bx-u,yt,bz-v]];
    batch.top(corners,'#c7c4b8',litSurface.paleStone);
    for (const [s,t] of [[0,3],[2,1]]) {
      const p = corners[s], q = corners[t];
      batch.face([p,[p[0],p[1]-.65,p[2]],[q[0],q[1]-.65,q[2]],q],'#d2cec0',litSurface.paleStone);
    }
    if (tier && i % 2 === 1) {
      cylinder(batch,ax,az,groundY(geo,ax,az)-.13,yo-.6,.22,.21,'#b1ac9c',6);
    }
  }
}

function banyanCrown(batch, x, z, y, radius, height, tier, color) {
  const sides = tier ? 11 : 8;
  const xy = localFrame([x,z],.18);
  const bands = [
    { r: .56, y: y-height*.65 },
    { r: 1, y: y-height*.08 },
    { r: .88, y: y+height*.48 },
    { r: .35, y: y+height*.91 },
  ].map(band => ellipse(xy,0,0,radius*band.r,radius*band.r*.91,sides).map(p=>up(p,band.y)));
  for (let k=1; k<bands.length; k++) for (let i=0; i<sides; i++) {
    const j=(i+1)%sides;
    batch.face([bands[k-1][i],bands[k][i],bands[k][j],bands[k-1][j]],color);
  }
  batch.top(bands.at(-1),color);
}

function portCourt(batch, geo, tier) {
  grounds(batch,geo,layout.grounds.port);
  for (const [x,z,rx,rz] of [[-3244.3,-3726,7.5,4.7],[-3183.8,-3731.7,7.2,4.3]]) {
    const y = groundY(geo,x,z) + 22.3, xy = localFrame([x,z],-.08);
    prism(batch,ellipse(xy,0,0,rx,rz,16),y-.15,y+1.55,'#bab8ad','#505655');
    if (tier) prism(batch,ellipse(xy,0,0,rx-.6,rz-.5,16),y+1.5,y+1.58,'#6c7370','#697672');
  }

  for (const [x,z,r] of [[-3295.9,-3670.2,8.0],[-3213.1,-3688.1,10.6],[-3183.5,-3673.7,7.0]]) {
    const floor = groundY(geo,x,z);
    paveFootprint(batch,ellipse(localFrame([x,z]),0,0,r,r*.79,16), (px,pz) => groundY(geo,px,pz)+.31,'#646b40',1);
    cylinder(batch,x,z,floor-.2,floor+5.4,.51,.28,'#695447',8);
    banyanCrown(batch,x,z,floor+7.3,r*.72,3.8,tier,'#65714a');
    if (tier) {
      banyanCrown(batch,x-r*.41,z+.8,floor+6.7,r*.48,2.8,tier,'#707e52');
      banyanCrown(batch,x+r*.36,z-1.6,floor+7.5,r*.50,3.1,tier,'#59663f');
      banyanCrown(batch,x-.4,z+r*.39,floor+7.0,r*.5,2.8,tier,'#667548');
    }
  }
  coveredWalk(batch,geo,[[-3265,-3671,4.6],[-3255,-3676,5.1],[-3243,-3681,5.2],
    [-3230,-3686,5.2]],4.5,tier);
  coveredWalk(batch,geo,[[-3233,-3686,4.9],[-3228,-3678,5.3],[-3220,-3672,5.9],
    [-3212,-3669,6.4],[-3201,-3669,6.4],[-3196,-3669,6.4]],4.0,tier);
  coveredWalk(batch,geo,[[-3299,-3693.9,4.6],[-3286,-3691,4.6],[-3279,-3686.5,4.7],[-3275,-3680,4.7],
    [-3274,-3674,4.7],[-3275,-3668.5,4.8],[-3280,-3663,4.8]],3.2,tier);

  if (tier === 2) {
    for (const [x,z] of [[-3285,-3678],[-3242,-3668],[-3238,-3668],[-3194,-3688],[-3196,-3687]]) {
      const y = groundY(geo,x,z)+.22;
      prism(batch,rect(localFrame([x,z],-.08),0,0,2.1,.55),y,y+.56,'#5e5448','#927755');
    }
  }
}

export function buildHuliCreativeDistrict(batch, geo, lamps, obstacles, signs) {
  const drawGroup = (label, parts, extras) => {
    const draw = (mesh, initial) => {
      const tier = mesh.landmarkTier ?? 2;
      for (const part of parts) building(mesh,geo,obstacles,tier,initial,part);
      extras(mesh,tier,initial);
    };
    if (batch.landmarkRegister) batch.landmarkRegister(label,draw,1.6);
    else draw(batch,true);
  };
  drawGroup('华美空间旧厂房与时尚馆',layout.factory,
    (mesh,tier,initial) => factoryYard(mesh,geo,obstacles,tier,initial));
  drawGroup('C1／C2 创意办公楼与蝴蝶阶梯',layout.offices,(mesh,tier) => butterfly(mesh,geo,tier));
  drawGroup('联发文创口岸',layout.port,(mesh,tier) => portCourt(mesh,geo,tier));

  const mark = (label, a, b, rise, height, ink) => signs.push({
    label,a,b,y:groundY(geo,...a)+rise,height,ink,
  });
  mark('联发华美空间',[-3220.16,-3935.5],[-3220.16,-3922],10.75,2.4,'#ffffe9');
  mark('联发文创口岸',[-3278.09,-3719.1],[-3278.02,-3703.3],9.2,1.65,'#eeefdf');
}
