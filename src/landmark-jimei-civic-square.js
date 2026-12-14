import layout from './jimei-civic-square-layout.json' with { type: 'json' };
import { civicSquareLocal, civicSquarePoint as point } from './jimei-civic-square-ground.js';
import { drawLandmarkPart, landmarkTier } from './landmark-detail.js';
import { ellipse, paveFootprint, rect, sweptRoof, up } from './landmark-forms.js';
import { measuredPath, ribbon } from './measured-path.js';
import { cylinder, groundY, litSurface, mix, prism, signedArea } from './scenery-mesh.js';
import { civicUnderpassCutsAtCell, civicUnderpassSurfaceWays, clipCivicUnderpassTerrain } from './jimei-civic-underpass.js';
import { drawJimeiUnderpassPavement, drawJimeiUnderpassStructure } from './landmark-jimei-underpass.js';

const stone = '#beb7a8';
const lightStone = '#cec6b6';
const seam = '#9b9385';
const grass = '#748258';
const darkGrass = '#5c7147';
const tile = '#885747';
const concrete = litSurface.paleStone;
const worldRing = ring => ring.map(([u, v]) => point(u, v));

function pavementAroundRamps(batch) {
  return {top(points, color, style, seed, uv) {
    const xs=points.map(p=>p[0]), zs=points.map(p=>p[2]);
    const cuts=civicUnderpassCutsAtCell(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs));
    if(!cuts){ batch.top(points,color,style,seed,uv); return; }
    for(const piece of clipCivicUnderpassTerrain(points,cuts)) batch.top(piece,color,style,seed);
  }};
}

function grade(geo, lift = .20) {
  return (x, z) => groundY(geo, x, z) + lift;
}

function paving(batch, geo, ring, color, splits = 1, lift = .23) {
  paveFootprint(batch, worldRing(ring), grade(geo, lift), color, splits, concrete);
}

function localObject(batch, geo, u, v, w, d, height, wall, cap, style = 0) {
  const floor = groundY(geo, ...point(u, v));
  const ring = rect(point, u, v, w, d);
  prism(batch, ring, Math.min(...ring.map(p => groundY(geo, ...p))) - .1, floor + height, wall, cap, style);
}

function line(batch, geo, path, width, color, lift = .25, style = concrete, step = 5) {
  const rows = measuredPath(worldRing(path)).sections(step);
  ribbon(batch, rows, -width / 2, width / 2, grade(geo, lift), color, style);
}

function tree(batch, geo, u, v, radius, tier, groundCover = false) {
  const [x, z] = point(u, v), y = groundY(geo, x, z);
  const height = 3.9 + radius * 1.24;
  if (groundCover) {
    paving(batch, geo, [[u-4.9,v-4.2],[u+4.9,v-4.2],[u+4.9,v+4.2],[u-4.9,v+4.2]], darkGrass, 1, .32);
  }
  if (tier) cylinder(batch, x, z, y + .05, y + height * .77, radius * .10, radius * .063, '#6d6251', 6);
  const sides = tier === 2 ? 10 : 7;
  const rings = [
    [.57, .50], [.95, .72], [.78, .93], [.31, 1.08],
  ].map(([r, h]) => ellipse(point, u + (h-.5)*.54, v, radius*r, radius*r*.86, sides)
    .map(p => up(p, y+height*h)));
  const greens = ['#566948', '#697954', '#77815a'];
  for (let k = 1; k < rings.length; k++) for (let j = 0; j < sides; j++) {
    const next = (j + 1) % sides;
    batch.face([rings[k-1][j], rings[k][j], rings[k][next], rings[k-1][next]], greens[k-1]);
  }
  batch.top(rings.at(-1), greens.at(-1));
}

function forecourt(batch, geo, tier) {
  const uncut=geo.uncutHeightAt??geo.heightAt;
  paveFootprint(pavementAroundRamps(batch), worldRing(layout.main), (x,z)=>uncut(x,z)+.21, stone, 4, concrete);
  const { outerTrees, innerTrees, northTrees, glazed, portals, pavilions, planter } = layout.ornament;
  for (const [u, v] of outerTrees) tree(batch, geo, u, v, 3.6, tier, true);
  for (const [u, v] of innerTrees) tree(batch, geo, u, v, 2.5, tier);
  for (const [u, v] of northTrees) tree(batch, geo, u, v, 5.9, tier, true);
  localObject(batch, geo, ...planter, 24.2, 10.1, .64, '#aea89a', '#798350');
  for (const [u, v] of glazed) {
    localObject(batch, geo, u, v, 5.8, 8.1, .48, '#a09a8e', '#687d7c');
    if (tier) for (const d of [-2.2, 0, 2.2])
      line(batch, geo, [[u-2.7,v+d],[u+2.7,v+d]], .12, '#a5b0aa', .56, 0);
  }
  for (const [u, v] of portals) {
    localObject(batch, geo, u, v, 7.4, 15.1, 1.1, '#a8a397', '#d2c9b9');
    localObject(batch, geo, u, v - 1.1, 5.1, 10.3, 1.17, '#796f64', '#686762');
    if (tier) for (let i = 0; i < 9; i++)
      line(batch, geo, [[u-2.4,v-5.8+i],[u+2.4,v-5.8+i]], .32, '#9e998c', 1.22, 0, 3);
  }
  for (const [u, v] of pavilions) {
    const [x, z] = point(u, v), y = groundY(geo, x, z);
    cylinder(batch, x, z, y+.1, y+2.9, 3.5, 3.25, '#ae9b84', 8);
    cylinder(batch, x, z, y+2.65, y+4.15, 4.15, .95, '#976a52', 8);
  }
  if (!tier) return;
  for (const u of [-28, -7, 16, 40, 61]) {
    const offset = u + (u > 40 ? 0 : 4);
    line(batch, geo, [[u,101],[offset+7,200],[offset+17,304]], .135, seam, .28, 0);
  }
  for (let v = 124; v <= 297; v += 13.6) {
    const offset = .088*(v-124);
    line(batch, geo, [[-35+offset,v],[63+offset,v]], .14, seam, .28, 0);
  }
  for (let v = 337; v <= 366; v += 8.2) {
    line(batch, geo, [[-20,v],[89,v]], .12, seam, .28, 0);
  }
  for (const [u, v] of [[15, 118], [34, 307]]) {
    const rhombus = [[u-6,v],[u,v-6],[u+6,v],[u,v+6],[u-6,v]];
    line(batch, geo, rhombus, .45, lightStone, .29, concrete);
  }
}

function terraceSteps(batch, geo, tier) {
  // Heights follow the public profile under the treads. Curvature and separate
  // end paths preserve the visible downhill connection around the steps.
  const offsets = tier ? [0,2.1,4.2,6.3,8.4,10.5,12.6,14.7,16.8,18.9,21] : [0,7,14,21];
  const row = (u, t) => [u, 376 + t - (u-42)**2*.0033];
  const columns = [-15, 0, 15, 30, 45, 60, 75, 90, 101];
  for (let k = 1; k < offsets.length; k++) for (let i = 1; i < columns.length; i++) {
    const u = columns[i-1], w = columns[i];
    const a = row(u, offsets[k-1]), b = row(w, offsets[k-1]);
    const c = row(w, offsets[k]), d = row(u, offsets[k]);
    const [ap, bp, cp, dp] = worldRing([a,b,c,d]);
    const h = groundY(geo,...ap)+.26, j = groundY(geo,...bp)+.26;
    batch.top([up(ap,h), up(bp,j), up(cp,j), up(dp,h)], k % 2 ? stone : lightStone, concrete);
    batch.face([up(dp, groundY(geo,...dp)+.19),up(dp,h),up(cp,j),
      up(cp,groundY(geo,...cp)+.19)], '#a19a8b', concrete);
  }
}

function roadSurfaces(batch, geo, tier) {
  const surface=pavementAroundRamps(batch), uncut=geo.uncutHeightAt??geo.heightAt;
  const lift=dy=>(x,z)=>uncut(x,z)+dy;
  for (const { osm, path, width, lanes } of layout.roads) {
    if (civicUnderpassSurfaceWays.has(osm)) continue;
    const road = measuredPath(worldRing(path)), rows = road.sections(4);
    const half = width / 2;
    ribbon(surface, rows, -half, half, lift(.27), '#62615e', litSurface.streetAsphalt);
    if (!tier) continue;
    for (const edge of [-half+.27, half-.27])
      ribbon(surface, rows, edge-.056, edge+.056, lift(.32), '#b7b6aa');
    for (let lane = 1; lane < lanes; lane++) {
      const centre = -half + lane * width / lanes;
      for (let s = 5; s+3.3 < road.length; s += 9) {
        const a = road.sample(s), b = road.sample(s+3.2);
        ribbon(surface, [a,b].map(p=>({...p,rx:-p.uz,rz:p.ux})),
          centre-.065, centre+.065, lift(.32), '#c9c6b7');
      }
    }
  }
}

function plantedParterre(batch, geo, u, v, w, d, tier) {
  paving(batch, geo, [[u-w/2,v-d/2],[u+w/2,v-d/2],[u+w/2,v+d/2],[u-w/2,v+d/2]], darkGrass, 2, .34);
  for (const side of [-1,1]) {
    const rows = Array.from({length: 11}, (_,i) => [u+side*(w*.25+Math.sin(i*Math.PI/2)*1.25),v-d*.42+d*.084*i]);
    line(batch, geo, rows, tier ? 1.26 : 1.7, '#89986b', .47, 0, 4);
  }
}

function lowerSquare(batch, geo, tier) {
  for (const ring of layout.gardenBeds) paving(batch, geo, ring, grass, 3, .18);
  for (const ring of layout.gardenPaths) paving(batch, geo, ring, lightStone, 3, .29);
  for (const [i, path] of layout.paths.entries()) {
    const shore = i === 6 || i === 7;
    line(batch, geo, path, shore ? 4.5 : 6.2, shore ? '#9a8b81' : lightStone, .34);
  }
  for (const path of layout.sidewalks) line(batch, geo, path, 4.9, lightStone, .36);
  paving(batch, geo, [[87,406],[95,406],[95,414],[87,414]], lightStone, 2, .37);
  for (const [u,v] of [[41,490],[52,551],[52,655],[59,713]])
    plantedParterre(batch,geo,u,v,26,47,tier);
  for (const [u,v] of [[42,518],[55,682]])
    line(batch, geo, [[u-12,v],[u+12,v]], 5.1, '#687e47', .35, 0);
  for (const [u,v,r] of [[-26,430,4],[119,432,4],[133,537,4.4],[-14,641,3.8],[142,715,4.6],[105,753,4],[127,751,3.6],[156,753,3.7]])
    tree(batch,geo,u,v,r,tier);
  for (const crossing of layout.crossings) {
    line(batch, geo, crossing, 6.0, '#66635e', .31, litSurface.streetAsphalt, 2);
    const [u,v] = crossing[0];
    paving(batch, geo, [[u-3,v-3],[u+3,v-3],[u+3,v+2],[u-3,v+2]], lightStone, 2, .37);
    if (tier) {
      const [a,,b] = crossing;
      for (let i=0;i<8;i++) {
        const t = (i+.5)/8, u = mix(a[0],b[0],t), v = mix(a[1],b[1],t);
        line(batch, geo, [[u-2.25,v],[u+2.25,v]], .68, '#d2cfc0', .39, 0);
      }
    }
  }
}

function shore(batch, geo, tier) {
  line(batch, geo, layout.bridgeApron, 6.3, lightStone, .35, concrete, 2.5);
  const promenade = measuredPath(worldRing(layout.shoreRail));
  const rows = promenade.sections(4);
  ribbon(batch,rows,-1.7,1.7,grade(geo,.25),'#b2aa98',concrete);
  if (tier) {
    ribbon(batch,rows,-1.45,-1.26,grade(geo,1.06),'#9d9687');
    for (let s=3;s<promenade.length;s+=4) {
      const {x,z,ux,uz} = promenade.sample(s), px=x+uz*1.35, pz=z-ux*1.35;
      const y=groundY(geo,px,pz);
      cylinder(batch,px,pz,y+.17,y+1.06,.043,.043,'#8e897b',5);
    }
  }
  // Fixed offshore nozzle frame traced in the ortho. Use the same sea datum
  // as the surrounding bay and leave the show idle.
  const rig = measuredPath(worldRing(layout.waterRig));
  ribbon(batch,rig.sections(6),-.13,.13,()=>.16,'#8a8e80');
  if (tier) for (let s=0;s<rig.length;s+=4) {
    const {x,z} = rig.sample(s);
    cylinder(batch,x,z,.05,.31,.095,.075,'#82897d',5);
  }
}

function masonryDetail(batch, ring, floor, eave, tier, storeys = Math.floor((eave-floor)/5.5)) {
  const outline = signedArea(ring)>0 ? ring : ring.toReversed();
  for (const [i,a] of outline.entries()) {
    const b = outline[(i+1)%outline.length], dx=b[0]-a[0], dz=b[1]-a[1];
    const length = Math.hypot(dx,dz);
    if (length < 9) continue;
    const bays = Math.max(2,Math.round(length/5.5));
    const at = (u,y,away=.12) => [mix(a[0],b[0],u)+away*dz/length, y, mix(a[1],b[1],u)-away*dx/length];
    const spacing = (eave-floor)/storeys;
    for (let storey=0;storey<storeys;storey++) {
      const y = floor+(storey+.16)*spacing, h = Math.min(4.15,spacing*.71);
      for (let bay=0;bay<bays;bay++) {
        const u=(bay+.17)/bays, v=(bay+.82)/bays;
        batch.face([at(u,y),at(u,y+h),at(v,y+h),at(v,y)], '#ddd3c1', litSurface.paleStone);
        batch.face([at(u+.045/bays,y+.30,.17),at(u+.045/bays,y+h-.29,.17),
          at(v-.045/bays,y+h-.29,.17),at(v-.045/bays,y+.30,.17)], '#5f6b6b', litSurface.hallWindow);
      }
    }
    if(tier===2) for(const y of [floor+.55,floor+spacing,eave-.42])
      batch.face([at(0,y,.27),at(0,y+.42,.27),at(1,y+.42,.27),at(1,y,.27)], '#bcb09d');
  }
}

function theatreFront(batch, geo, floor, tier, obstacles, initial) {
  const brick = '#945e51', trim = '#c9c4b8', glass = '#3e6475';
  const streetFace = (vertices, color, style = 0) => {
    const facing = signedArea(vertices.map(([x, y, z]) => [civicSquareLocal(x, z)[1], y]));
    batch.face(facing > 0 ? vertices.toReversed() : vertices, color, style);
  };
  const towers = [[-79.6,166],[-79.2,233]];
  for (const [u,v] of towers) {
    const ring = rect(point,u,v,8.7,8.9);
    prism(batch,ring,floor-1.6,floor+40.12,brick,'#9b9185');
    prism(batch,rect(point,u,v,9.3,9.55),floor+39.72,floor+40.7,trim,trim);
    if (initial) obstacles.add(ring,floor+40.7);
    if (!tier) continue;
    for (const rise of [3.1, 21.8, 29.1]) {
      prism(batch,rect(point,u,v,9.06,9.15),floor+rise,floor+rise+.65,trim,null);
    }
    const face = (z,y) => up(point(u+4.37,z),floor+y);
    for (const rise of [5,10.5,15.9,21.5,27.0]) {
      streetFace([face(v-1.36,rise),face(v+1.36,rise),
        face(v+1.36,rise+3.3),face(v-1.36,rise+3.3)],glass,litSurface.hallWindow);
    }
    const circle = (r,start,end) => Array.from({length:13},(_,i) => {
      const angle = mix(start,end,i/12);
      return face(v+r*Math.cos(angle),35.2+r*Math.sin(angle));
    });
    const ringOuter=circle(2.15,0,Math.PI*2), ringInner=circle(1.48,0,Math.PI*2);
    for(let i=1;i<ringOuter.length;i++)
      streetFace([ringOuter[i-1],ringOuter[i],ringInner[i],ringInner[i-1]],trim);
    streetFace(ringInner.slice(0,-1),glass,litSurface.hallWindow);
  }
  const frontU = v => -85.16 + 6.5*((v-201)/35)**4;
  for (const v of [172,182,193,209,221,231]) {
    const u=frontU(v)+1.4, pos=point(u,v);
    const ground=groundY(geo,...pos);
    prism(batch,rect(point,u,v,2.4,2.6),ground-.18,floor+1.22,trim,trim);
    cylinder(batch,...pos,floor+.7,floor+20.1,.78,.70,trim,tier ? 10 : 6);
    prism(batch,rect(point,u,v,2.6,2.8),floor+19.9,floor+20.64,trim,trim);
  }
  const profile = [[171,27.0],[182,25.9],[193,25.2],[207,25.2],[221,25.85],[232,27.0]];
  for (let i=1;i<profile.length;i++) {
    const [a,y]=profile[i-1], [b,h]=profile[i];
    const outer=up(point(frontU(a)+2.5,a),floor+y), next=up(point(frontU(b)+2.5,b),floor+h);
    batch.top([outer,next,up(point(frontU(b)-6.4,b),floor+h+1.9),
      up(point(frontU(a)-6.4,a),floor+y+1.9)],tile,litSurface.glazedTile);
    streetFace([up(point(frontU(a)+2.5,a),floor+y-.52),outer,next,
      up(point(frontU(b)+2.5,b),floor+h-.52)],trim);
  }
  if (!tier) return;
  for (const [v,r,h] of [[177,3.8,18],[188,4.0,18],[201,6.1,20.8],[215,4.0,18],[226,3.8,18]]) {
    const at = (u,bump,y) => up(point(frontU(v+bump)+u,v+bump),floor+y);
    const arc = (u, radius) => Array.from({length:11},(_,i) =>
      at(u,-radius*Math.cos(Math.PI*i/10),h+radius*Math.sin(Math.PI*i/10)));
    const inner=arc(.27,r), outer=arc(.29,r+.65);
    streetFace([at(.27,-r,1.08),...inner,at(.27,r,1.08)],glass,litSurface.railGlass);
    for(let i=1;i<inner.length;i++) streetFace([inner[i-1],outer[i-1],outer[i],inner[i]],trim);
    for(const sign of [-1,1]) streetFace([at(.29,sign*r,1.08),at(.29,sign*r,h),
      at(.29,sign*(r+.65),h),at(.29,sign*(r+.65),1.08)],trim);
    if (tier===2) for(const offset of [-.6,-.3,0,.3,.6]) {
      const d=offset*r;
      streetFace([at(.33,d-.045,1.08),at(.33,d-.045,h+Math.sqrt(r*r-d*d)),
        at(.33,d+.045,h+Math.sqrt(r*r-d*d)),at(.33,d+.045,1.08)],'#718288');
    }
  }
}

function publicBuilding(batch, geo, obstacles, tier, initial, building) {
  const { ring, parts, eave } = building;
  const theatre = building.id === 'jiageng-arts-centre';
  const heights = ring.map(p=>groundY(geo,...p)).sort((a,b)=>a-b);
  const floor = heights[heights.length >> 1], baseTop = floor+eave;
  const wall = theatre ? '#a0705e' : '#a77a68';
  prism(batch,ring,heights[0]-1,baseTop,wall,'#a38d80');
  if (initial) obstacles.add(ring,baseTop+(theatre ? 4.9 : 0));
  if (tier) masonryDetail(batch,ring,floor,baseTop,tier);
  for (const { r, roof:form, rise, height, bottom = eave-.16, levels } of parts) {
    const minU=Math.min(...r.map(p=>p[0])), maxU=Math.max(...r.map(p=>p[0]));
    const minV=Math.min(...r.map(p=>p[1])), maxV=Math.max(...r.map(p=>p[1]));
    const u=(minU+maxU)/2,v=(minV+maxV)/2,w=maxU-minU,d=maxV-minV;
    const footprint = worldRing(r), roof = height ? floor+height : baseTop;
    if (height) {
      prism(batch,footprint,floor+bottom,roof,wall,'#a49d8e');
      if (tier) masonryDetail(batch,footprint,floor+bottom,roof,tier,levels);
      if (initial) obstacles.add(footprint,roof+(rise ?? 4.15));
    }
    if (form === 'hip') {
      const crown = rise ?? Math.min(5.3,d*.18);
      if (tier) sweptRoof(batch,point,u,v,w,d,roof+.1,crown-.95,tile,'#9b6b51',.65);
      else prism(batch,footprint,roof-.45,roof+.2,tile,tile,0,0,crown,litSurface.glazedTile);
      continue;
    }
    const inner = rect(point,u,v,w*.51,d*.55);
    prism(batch,footprint,roof-.2,roof+.6,tile,null);
    const rim = rect(point,u,v,w*.94,d*.92);
    for(let i=0;i<4;i++) {
      const n=(i+1)%4;
      batch.top([up(rim[i],roof+.55),up(rim[n],roof+.55),up(inner[n],roof+4.15),up(inner[i],roof+4.15)],
        tile,litSurface.glazedTile);
    }
    paveFootprint(batch,inner,()=>roof+.27,'#87928c',0,litSurface.railGlass);
  }
  if (theatre) theatreFront(batch,geo,floor,tier,obstacles,initial);
}

export function buildJimeiCivicSquare(batch, geo, lamps, obstacles) {
  drawLandmarkPart(batch,'主广场与道路入口',(mesh) => {
    const tier = landmarkTier(mesh);
    forecourt(mesh,geo,tier);
    terraceSteps(mesh,geo,tier);
    roadSurfaces(mesh,geo,tier);
  },1.2);
  drawLandmarkPart(batch,'杏林湾路双向下穿路面',(mesh,initial) => {
    drawJimeiUnderpassPavement(mesh,geo,landmarkTier(mesh),initial);
  },1.35,{shadows:false});
  drawLandmarkPart(batch,'杏林湾路双向下穿洞体',mesh => {
    drawJimeiUnderpassStructure(mesh,geo,landmarkTier(mesh));
  },1.35);
  drawLandmarkPart(batch,'下广场与杏林湾岸',(mesh) => {
    const tier = landmarkTier(mesh);
    lowerSquare(mesh,geo,tier);
    shore(mesh,geo,tier);
  },1.2);
  drawLandmarkPart(batch,'嘉庚艺术中心与市民中心界面',(mesh,initial) => {
    const tier = landmarkTier(mesh);
    for(const building of layout.buildings) publicBuilding(mesh,geo,obstacles,tier,initial,building);
  },1.55);
}
