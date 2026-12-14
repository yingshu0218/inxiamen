import survey from './survey.json' with { type: 'json' };
import east from './hubian-east.json' with { type: 'json' };
import { measuredPath } from '../../measured-path.js';
import { trailProfile } from '../linhai/scenery.js';
import {bridgesByWay,roadClearanceAt,guanhuEastJunction} from './bridges.js';

export const sharedJunction = [3058.3, -3297.5];
export const hubianJunction = guanhuEastJunction;
export const hubianSharedBridge = '1231732562';
const key = (x, z) => x.toFixed(1) + ',' + z.toFixed(1);
const sharedKey = key(...sharedJunction);
export const yunhaiTracks = [...survey,...east].map(([id, kind, points]) => ({
  id, kind, points, path: measuredPath(points),
  width: kind === 'hemei' ? 3.8 : 2.6,
}));

// The through alignment crosses these arterial carriageways at grade-separated
// points. Stations follow the measured paths; the added rises use the game DEM.
const arterialSpans = {
  '895819338': [[401,461]],             // 嘉禾路
  '895819334': [[490,533],[882,941]],   // 成功大道及匝道
};

export function yunhaiProfile(geo, shared=trailProfile(geo)) {
  const terrain = (x, z) => Math.max(geo.heightAt(x, z), geo.roadTerrainAt(x, z));
  const sharedHeight = shared.find(track => track.source === '839802289').rows[0].y;
  const junctions = new Map();
  const groundEnds = new Set([sharedKey,key(...hubianJunction)]);
  for (const track of yunhaiTracks) {
    if (track.kind === 'ground'||track.kind==='owned') for (const p of track.points) groundEnds.add(key(...p));
  }

  const paths = yunhaiTracks.map(track => {
    const { kind, path, points, width, id } = track;
    const rows = path.sections(kind === 'stairs' ? .33 : 3);
    const bridge=bridgesByWay.get(id);
    const railHeight=bridge?.rail ? Math.max(...bridge.rail.map(s=>{
      const p=path.sample(s);return terrain(p.x,p.z)+.6;
    })) : -Infinity;
    for (const row of rows) {
      const { x, z, rx, rz, s } = row;
      const half = width / 2;
      const ground = Math.max(terrain(x, z), terrain(x - rx * half, z - rz * half), terrain(x + rx * half, z + rz * half));
      let rise = .38;
      if (kind === 'deck') {
        rise = 3.8;
        const ends = [[points[0], s], [points.at(-1), path.length - s]];
        for (const [point, distance] of ends) {
          if (groundEnds.has(key(...point))) rise = Math.min(rise, .38 + distance * .09);
        }
      }
      if (arterialSpans[id]?.some(([start,end]) => s>=start && s<=end)) rise = Math.max(rise,6.3);
      row.y = ground + rise;
      if(bridge){
        const [start,end]=bridge.main;
        if(bridge.kind==='truss'){
          const a=path.sample(start),b=path.sample(end);
          const heightA=terrain(a.x,a.z)+4.2,heightB=terrain(b.x,b.z)+6;
          const weight=Math.max(0,1-Math.max(0,start-s,s-end)/24);
          const spanT=Math.max(0,Math.min(1,(s-start)/(end-start)));
          row.y=Math.max(row.y,(heightA+(heightB-heightA)*spanT)*weight+row.y*(1-weight));
        }
        const roadHeight=roadClearanceAt(geo,bridge,row);
        row.y=Math.max(row.y,roadHeight+5.25+bridge.depth);
        if(bridge.rail && bridge.windows.some(([start,end])=>s>=start&&s<=end))
          row.y=Math.max(row.y,railHeight+8.1+bridge.depth);
      }
      if (kind === 'hex') {
        // The three OSM ways run from the east upper landing to the west foot.
        const [bottom, top] = {
          '895819369': [terrain(-5228.1, -407.8) + .38, 23],
          '895819368': [23, 29],
          '895819367': [29, 34],
        }[id];
        row.y = Math.max(row.y, top + (bottom - top) * s / path.length);
        if (id === '895819369' && s < 157) row.y = Math.max(row.y, 18.5);
      }
      if (kind === 'hemei') {
        const t = s / path.length;
        row.y = Math.max(row.y, terrain(...points[0]) * (1 - t) + terrain(...points.at(-1)) * t + 3,
          31.5 + 2 * Math.sin(Math.PI * t));
      }
      const k = key(x, z);
      if (!junctions.has(k)) junctions.set(k, []);
      junctions.get(k).push(row);
    }
    return { ...track, rows };
  });

  const joins = [...junctions.values()].filter(rows => rows.length > 1);
  const join = () => {
    for (const rows of joins) {
      const height = Math.max(...rows.map(row => row.y));
      for (const row of rows) row.y = height;
    }
  };
  for (let pass = 0; pass < 5; pass++) {
    join();
    for (const { kind, rows } of paths) {
      if (kind === 'stairs' || kind === 'hex') continue;
      const grade = kind === 'ground'||kind==='owned' ? .28 : .115;
      for (let i = 1; i < rows.length; i++) rows[i].y = Math.max(rows[i].y, rows[i-1].y - grade * (rows[i].s - rows[i-1].s));
      for (let i = rows.length-1; i > 0; i--) rows[i-1].y = Math.max(rows[i-1].y, rows[i].y - grade * (rows[i].s - rows[i-1].s));
    }
  }
  join();
  // Join the existing rendered deck rather than drawing across the shared way.
  const link = paths.find(path => path.id === '839802289').rows;
  const correction = link.at(-1).y - sharedHeight;
  for (const row of link) row.y -= correction * Math.max(0, 1 - (link.at(-1).s - row.s) / 24);
  const shore=shared.find(path=>path.source===hubianSharedBridge);
  const steps=paths.find(path=>path.id==='1231732561').rows;
  const ramp=paths.find(path=>path.id==='1231732558').rows;
  const levelAt=row=>shore.rows.find(r=>key(r.x,r.z)===key(row.x,row.z)).y;
  const stepHead=levelAt(steps[0]),stepEnd=steps.at(-1);
  for(const row of steps){
    const along=row.s/stepEnd.s;
    row.y=stepHead*(1-along)+stepEnd.y*along;
  }
  // The stair branches from the earlier deck vertex. Keep the separately
  // mapped approach without steps through the park, at the exact deck joint.
  const rampHead=levelAt(ramp[0]);
  for(const row of ramp)row.y=Math.max(row.y,rampHead-row.s*.11);
  return paths;
}

const pathCells = new Map();
const cell = 64;
const cellKey = (x,z) => x * 4096 + z;
for (const track of yunhaiTracks) {
  if(track.kind==='owned')continue;
  for (let i=1;i<track.points.length;i++) {
    const [x,z]=track.points[i-1],[ex,ez]=track.points[i];
    const dx=ex-x,dz=ez-z,len=Math.hypot(dx,dz);
    if(len<.05)continue;
    const segment={x,z,dx,dz,len,bridge:track.kind==='deck'||track.kind==='hemei'||track.kind==='hex'};
    for(let cx=Math.floor((Math.min(x,ex)-5)/cell);cx<=Math.floor((Math.max(x,ex)+5)/cell);cx++)
      for(let cz=Math.floor((Math.min(z,ez)-5)/cell);cz<=Math.floor((Math.max(z,ez)+5)/cell);cz++){
        const key=cellKey(cx,cz);
        if(!pathCells.has(key))pathCells.set(key,[]);
        pathCells.get(key).push(segment);
      }
  }
}
function isAlongYunhai(x,z,margin,accept) {
  const nearby=pathCells.get(cellKey(Math.floor(x/cell),Math.floor(z/cell)));
  return nearby?.some(track=>{
    if(!accept(track))return false;
    const {x:sx,z:sz,dx,dz,len}=track;
    const t=Math.max(0,Math.min(1,((x-sx)*dx+(z-sz)*dz)/(len*len)));
    return (sx+t*dx-x)**2+(sz+t*dz-z)**2<margin*margin;
  })??false;
}
export function replacesYunhaiFootway(x,z,ux,uz,bridge) {
  return isAlongYunhai(x,z,3.4,line=>line.bridge===bridge && Math.abs(ux*line.dx+uz*line.dz)>.86*line.len);
}
export function yunhaiTreeGap(x,z) {
  return isAlongYunhai(x,z,3.6,()=>true);
}
