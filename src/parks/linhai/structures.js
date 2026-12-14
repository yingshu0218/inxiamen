import roads from '../../island-road-survey.json' with { type: 'json' };
import { litSurface } from '../../scenery-mesh.js';
import { drawTrailSections, trailTerrain } from '../trail-structures.js';
import { existingGround } from './layout.js';
import { guanhuEastJunction, guanhuShoreExits, yunhaiBridges } from '../yunhai/bridges.js';

// Alignments that use a road or the other branch's existing hardscape stay in
// the route graph. They have no second deck above the ordinary road.
const urban = new Set(['839802289', '1231732555', '1231732567', '1231732595']);
const bridges = new Set(['1231732562','1231732566','1231732569','1231732570','1231732573','1231732574',
  '1236365794','1236365797','1236365801','1236365798','1236365800']);
const lookout = new Set(['1231732651','1231732604','1231732571']);
const lakeDeck = new Set(['1231732651','1231732566']);
const slenderViaduct = new Set(['1231732625','1236365794','1231732658','1236365799','1491743830']);
const guanhu = yunhaiBridges.guanhu;

const grid = new Map(), cellSize = 64;
const cellKey = (x,z) => x + ',' + z;
for (const way of roads.ways) {
  if (way.flags & 1 || way.layer !== 0 || way.kind < 2) continue;
  const radius = way.width / 2 + .75;
  for (let i=1;i<way.points.length;i++) {
    const [x,z]=way.points[i-1],[u,v]=way.points[i];
    const dx=u-x,dz=v-z,len2=dx*dx+dz*dz;
    if (!len2) continue;
    const segment={x,z,dx,dz,len2,radius};
    for (let a=Math.floor((Math.min(x,u)-radius)/cellSize);a<=Math.floor((Math.max(x,u)+radius)/cellSize);a++) {
      for (let b=Math.floor((Math.min(z,v)-radius)/cellSize);b<=Math.floor((Math.max(z,v)+radius)/cellSize);b++) {
        const key=cellKey(a,b);
        if (!grid.has(key)) grid.set(key,[]);
        grid.get(key).push(segment);
      }
    }
  }
}

export function onRoad(x,z) {
  return grid.get(cellKey(Math.floor(x/cellSize),Math.floor(z/cellSize)))?.some(q=>{
    const t=Math.max(0,Math.min(1,((x-q.x)*q.dx+(z-q.z)*q.dz)/q.len2));
    return (x-q.x-t*q.dx)**2+(z-q.z-t*q.dz)**2<q.radius*q.radius;
  }) ?? false;
}

export function linhaiStructureType({source, kind}) {
  if (existingGround.has(source)) return 'owned';
  if (kind==='stairs') return 'stairs';
  if (kind==='spiral' || lookout.has(source)) return 'platform';
  if (kind==='viaduct') return urban.has(source) || bridges.has(source) ? 'bridge' : 'boardwalk';
  return 'ground';
}

export function linhaiStructurePaths(paths, geo) {
  const attachments = new Map();
  for (const {kind, anchor, points, joinEnd} of paths) {
    if (kind!=='stairs') continue;
    if (!attachments.has(anchor)) attachments.set(anchor,[]);
    attachments.get(anchor).push(points.at(joinEnd));
  }
  return paths.map(path=>{
    const {source, kind} = path;
    const type = linhaiStructureType(path);
    const pierAt = (row, x = row.x, z = row.z) => !onRoad(x,z);
    const openRailsAt = (attachments.get(source)??[]).map(([x,z])=>path.path.nearest(x,z).s);
    if(source===guanhu.way)openRailsAt.push(path.path.nearest(...guanhuEastJunction).s);
    if(source==='1231732562')openRailsAt.push(...guanhuShoreExits.map(point=>path.path.nearest(...point).s));
    const spec = {pierAt, openRailsAt};
    if (type==='ground' || type==='stairs') Object.assign(spec, {
      surface:kind==='crest'?'#b4aaa0':kind==='park'?'#bca58a':'#ab9a88',
      girder:'#95836e', style:kind==='crest'?litSurface.graniteMall:0,
    });
    if (urban.has(source)) Object.assign(spec, {surface:'#8b8b82',girder:'#a8a99d',depth:.82,pierSpacing:24,
      pierRadius:.42, stripe:{offset:0,width:.06,color:'#b7b3a5'}});
    if (source===guanhu.way) {
      const [from,to]=guanhu.main;
      Object.assign(spec,{depth:guanhu.depth,pierAt:(row,x,z)=>
        (row.s<from||row.s>to)&&!onRoad(x,z)});
    }
    if (slenderViaduct.has(source)) Object.assign(spec, {surface:'#9e8174',girder:'#8d9189',depth:.69,
      pierRadius:.30,pierSpacing:19,crossArm:true});
    if (lakeDeck.has(source)) Object.assign(spec, {surface:'#9f9e94',girder:'#babcb4',depth:.42,
      structure:'slab',pierSpacing:11,pierPair:true,pierRadius:.24});
    if (kind==='spiral') Object.assign(spec, {surface:'#a3a39b',girder:'#acb2ad',depth:.32,
      structure:'slab',railing:'solid',pierSpacing:0});
    if (source==='1231732604') Object.assign(spec, {surface:'#a76a60',girder:'#d3cfc5',depth:.58,pierSpacing:0});
    if (source==='1231732571') Object.assign(spec, {surface:'#b6b5ab',depth:.4,pierSpacing:0});
    if (source==='1236365801') Object.assign(spec, {surface:'#a99e8d',depth:.46,pierSpacing:16});
    if (source==='1236365794') Object.assign(spec, {pierPair:true,pierSpacing:21,pierRadius:.33});
    // The lake columns must reach the rendered bed, rather than end at water level.
    if (lakeDeck.has(source)) spec.pierFoot = (x,z) => geo.roadTerrainAt(x,z);
    return {...path,id:source,type,spec};
  });
}

export function drawLinhaiStructures(batch, geo, paths) {
  drawTrailSections(batch,linhaiStructurePaths(paths,geo),(x,z)=>trailTerrain(geo,x,z));
}
