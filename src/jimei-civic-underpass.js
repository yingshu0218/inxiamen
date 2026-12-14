import layout from './jimei-civic-square-layout.json' with { type: 'json' };
import { civicSquarePoint as point } from './jimei-civic-square-ground.js';
import { measuredPath } from './measured-path.js';
import { inRing, mix, signedArea } from './scenery-mesh.js';
import { subtractTerrainCut } from './terrain-cut.js';

// The OSM portal positions are tied to the open edges in the 2025-05-30 ortho.
// Approach grades, curb widths and structural clearances are estimated.
const width = 6.05;
const westRampU = -213;
const eastRampU = 118;
export const civicUnderpassClearance = 5.1;
const roadLip = .27;
const surfaceWays = new Map(layout.roads.map(road => [road.osm, road]));
const definitions = [
  { tunnel: '662590080', west: '662586102', east: '662590083', towardsEast: true },
  { tunnel: '662590082', west: '662590081', east: '258733682', towardsEast: false },
];

function ascending(path) {
  return path[0][0] < path.at(-1)[0] ? path : path.toReversed();
}

function insertStation(path, u) {
  const i = path.findIndex(p => p[0] > u);
  const a = path[i - 1], b = path[i];
  path.splice(i, 0, [u, mix(a[1], b[1], (u - a[0]) / (b[0] - a[0]))]);
}

function compileWay(definition) {
  const { tunnel, west, east } = definition;
  const [a, b] = ascending(layout.tunnels.find(way => way.osm === tunnel).path);
  const approachA = surfaceWays.get(west), approachB = surfaceWays.get(east);
  const local = [...ascending(approachA.path).slice(0,-1), a, b, ...ascending(approachB.path).slice(1)];
  insertStation(local, westRampU);
  insertStation(local, eastRampU);
  const path = measuredPath(local.map(p => point(...p)));
  const station = u => path.nearest(...point(...local.find(p => p[0] === u))).s;
  const westRamp = station(westRampU), westPortal = station(a[0]);
  const eastPortal = station(b[0]), eastRamp = station(eastRampU);
  return { ...definition, path, westRamp, westPortal, eastPortal, eastRamp,
    westHalfWidth: approachA.width / 2, eastHalfWidth: approachB.width / 2 };
}

export const civicUnderpassWays = definitions.map(compileWay);
export const civicUnderpassSurfaceWays = new Set(definitions.flatMap(({ west, east }) => [west, east]));

function around(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function transition(a, b, slopeA, slopeB, length, t) {
  const blend = t*t*(3-2*t);
  return mix(a,b,blend) + length*t*(1-t)*(slopeA*(1-t)-slopeB*t);
}

// Each pavement datum is captured before subtracting the open cuts.
export function civicUnderpassProfile(way, uncutHeightAt) {
  const { path, westRamp, westPortal, eastPortal, eastRamp } = way;
  const surface = (s, offset = 0) => {
    const { x, z, ux, uz } = path.sample(s);
    return uncutHeightAt(x - uz*offset, z + ux*offset) + roadLip;
  };
  const west = surface(westRamp), east = surface(eastRamp);
  const westSlope = around((surface(westRamp)-surface(westRamp-5))/5,-.05,0);
  const eastSlope = around((surface(eastRamp+5)-surface(eastRamp))/5,-.05,.025);
  const westFloor = 6.63, eastFloor = 6.28, insideSlope = (eastFloor-westFloor)/(eastPortal-westPortal);
  function height(s, offset = 0) {
    if (s < westRamp || s > eastRamp) return surface(s, offset);
    if (s < westPortal) {
      const length = westPortal-westRamp, t = (s-westRamp)/length;
      return transition(west,westFloor,westSlope,insideSlope,length,t)
        + (surface(westRamp,offset)-west)*(1-t)**3;
    }
    if (s > eastPortal) {
      const length = eastRamp-eastPortal, t = (s-eastPortal)/length;
      return transition(eastFloor,east,insideSlope,eastSlope,length,t)
        + (surface(eastRamp,offset)-east)*t**3;
    }
    return mix(westFloor,eastFloor,(s-westPortal)/(eastPortal-westPortal));
  }
  return { height };
}

export function civicUnderpassHalfWidth(way, s) {
  const { westRamp, eastRamp, westHalfWidth, eastHalfWidth, path } = way;
  if(s<westRamp) return mix(westHalfWidth,width,s/westRamp);
  if(s>eastRamp) return mix(width,eastHalfWidth,(s-eastRamp)/(path.length-eastRamp));
  return width;
}

const edgeAt = (row, offset) => [row.x + row.rx*offset, row.z + row.rz*offset];

export function civicUnderpassEdge(way, s, offset) {
  const { x,z,ux,uz } = way.path.sample(s);
  return [x-uz*offset,z+ux*offset];
}

const cuts = civicUnderpassWays.flatMap(way => {
  const rows = way.path.sections(Number.MAX_VALUE);
  return [[way.westRamp,way.westPortal],[way.eastPortal,way.eastRamp]].flatMap(([start,end]) => {
    const section = rows.filter(row => row.s >= start-.001 && row.s <= end+.001);
    return section.slice(1).map((b,i) => {
      const a = section[i];
      const corners = [edgeAt(a,-width),edgeAt(b,-width),edgeAt(b,width),edgeAt(a,width)];
      const ring = signedArea(corners)>0 ? corners : corners.toReversed();
      const bounds = [Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),
        Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))];
      const edges = ring.map(([x,z],n)=>{
        const [ex,ez]=ring[(n+1)%ring.length];
        return ([px,,pz])=>(ex-x)*(pz-z)-(ez-z)*(px-x);
      });
      return { way, bounds, ring, edges };
    });
  });
});
const bounds = [
  Math.min(...cuts.map(cut=>cut.bounds[0])), Math.min(...cuts.map(cut=>cut.bounds[1])),
  Math.max(...cuts.map(cut=>cut.bounds[2])), Math.max(...cuts.map(cut=>cut.bounds[3])),
];

export function civicUnderpassCutsAtCell(x0,z0,x1,z1) {
  const [w,n,e,s] = bounds;
  if (x1<w || x0>e || z1<n || z0>s) return null;
  const local = cuts.filter(({bounds:[w,n,e,s]})=>x1>=w && x0<=e && z1>=n && z0<=s);
  return local.length ? local : null;
}

export function clipCivicUnderpassTerrain(polygon, opening) {
  let visible = [polygon];
  for (const {edges} of opening) visible = visible.flatMap(piece=>subtractTerrainCut(piece,edges));
  return visible;
}

export function civicUnderpassRampHeight(x,z,original,uncutHeightAt) {
  const [west,north,east,south] = bounds;
  if (x<west || x>east || z<north || z>south) return original;
  const cut = cuts.find(({bounds:[w,n,e,s],ring})=>x>w&&x<e&&z>n&&z<s&&inRing(x,z,ring));
  if(!cut) return original;
  const {way}=cut, hit=way.path.nearest(x,z);
  if(hit.s<=way.westRamp+.01 || hit.s>=way.eastRamp-.01) return original;
  return Math.min(original,civicUnderpassProfile(way,uncutHeightAt).height(hit.s,hit.side)-.16);
}
