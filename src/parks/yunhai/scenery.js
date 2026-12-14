import { pathTube } from '../../landmark-haicang.js';
import { cylinder } from '../../scenery-mesh.js';
import { yunhaiProfile } from './layout.js';
import {trailProfile} from '../linhai/scenery.js';
import {onRoad} from '../linhai/structures.js';
import {drawTrailSections,trailTerrain} from '../trail-structures.js';
import {drawLandmarkPart} from '../../landmark-detail.js';
import {bridgesByWay} from './bridges.js';
import {drawYunhaiBridges} from './structures.js';
import {drawWulingRails} from './wuling-rail.js';

const corner=(row,d,rise=0)=>[row.x+d*row.rx,row.y+rise,row.z+d*row.rz];

function deckPaths(paths){
  const branches=new Set(paths.flatMap(path=>[path.rows[0],path.rows.at(-1)])
    .map(row=>row.x.toFixed(1)+','+row.z.toFixed(1)));
  return paths.map(path=>{
    const {id,kind,width}=path,bridge=bridgesByWay.get(id);
    const type=kind==='owned'?'owned':kind==='ground'?'path':kind==='stairs'?'stairs':'bridge';
    const rows=bridge?path.rows.map(row=>{
      const distance=Math.max(0,bridge.main[0]-row.s,row.s-bridge.main[1]);
      const taper=Math.max(0,1-distance/15);
      const widen=1+taper*(bridge.width/width-1);
      return {...row,rx:row.rx*widen,rz:row.rz*widen};
    }):path.rows;
    const skip=bridge?[bridge.main,...(bridge.windows??[])]:[];
    const skipPier=kind==='hex'||kind==='hemei'?()=>false:row=>!onRoad(row.x,row.z)&&!skip.some(([a,b])=>row.s>=a&&row.s<=b);
    const openRailsAt=rows.slice(1,-1).filter(r=>branches.has(r.x.toFixed(1)+','+r.z.toFixed(1))).map(r=>r.s);
    return {id,type,width,rows,spec:{surface:type==='path'?'#aca48e':'#9a8b81',girder:'#b4b8aa',
      depth:kind==='hemei'?1.2:bridge?.depth??.64,detailScale:1.55,
      openRailsAt,pierSpacing:22,pierRadius:.32,pierAt:skipPier}};
  });
}

function trailLights(paths,lamps){
  for(const path of paths){
    if(path.kind!=='hex'&&path.kind!=='hemei')continue;
    let next=0;
    for(const row of path.rows){
      if(row.s<next)continue;
      const [x,y,z]=corner(row,path.width/2,.91);
      lamps.add(x,y,z,'#ffdbad',.43);
      next=row.s+16;
    }
  }
}

function hemei(batch, geo, paths) {
  const span = paths.find(path => path.kind === 'hemei');
  const rows = span.rows, first = rows[0], last = rows.at(-1);
  const bottom = [-3779, geo.roadTerrainAt(-3779,-1428), -1428];
  const heads = [[-3765,bottom[1]+48,-1441],[-3790,bottom[1]+47,-1398]];
  for (const head of heads) pathTube(batch,[bottom,head],t=>1.42-.82*t,'#e1e0d7',9);
  for (const [index, row] of [first,last].entries()) {
    const edge = corner(row,span.width / 2,.15), peak = heads[index];
    const curve = t => [
      edge[0]*(1-t)+peak[0]*t,
      edge[1]*(1-t)+peak[1]*t-12*t*(1-t),
      edge[2]*(1-t)+peak[2]*t,
    ];
    pathTube(batch,Array.from({length:25},(_,i)=>curve(i/24)),.13,'#e6e8df',5);
    for(let i=1;i<=17;i++){
      const t = i/18;
      const along = index ? Math.round((rows.length-1)*(1-t/2)) : Math.round((rows.length-1)*t/2);
      pathTube(batch,[corner(rows[along],span.width / 2,.55),curve(t)],.037,'#e8e8db',4);
    }
  }
  for (const head of heads) for (const [x,z] of [[-3733,-1439],[-3747,-1401]]) {
    pathTube(batch,[head,[x,geo.roadTerrainAt(x,z)+.4,z]],.083,'#dedfd5',5);
  }
}

function hexi(batch, geo, paths) {
  const x = -5141.5, z = -416.5;
  const y = geo.roadTerrainAt(x,z);
  const top = paths.find(path=>path.id==='895819367').rows[0].y + 2.65;
  cylinder(batch,x,z,y-.4,top-.45,2.5,2.5,'#b3b8b1',20);
  cylinder(batch,x,z,top-.45,top,3.1,3.1,'#e2e3d9',24);
  for (let i = 0; i < 9; i++) {
    const angle = Math.PI*2*i/9, dx = 7.8*Math.cos(angle), dz = 7.8*Math.sin(angle);
    pathTube(batch,[[x,top-.4,z],[x+dx,30,z+dz]],.061,'#d6d8d0',4);
  }
}

export function buildYunhai(batch, geo, lamps) {
  const shared=trailProfile(geo);
  const paths=yunhaiProfile(geo,shared);
  drawTrailSections(batch,deckPaths(paths),(x,z)=>trailTerrain(geo,x,z));
  drawLandmarkPart(batch,'和熙楼电梯与螺旋吊索',part=>hexi(part,geo,paths),3);
  drawLandmarkPart(batch,'和美桥 V 塔和单面悬索',part=>hemei(part,geo,paths),4);
  drawYunhaiBridges(batch,geo,paths,shared);
  drawWulingRails(batch,geo);
  trailLights(paths,lamps);
}
