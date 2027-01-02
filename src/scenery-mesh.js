import {packedNormal,surfaceAttribute} from './render-memory.js';
import * as THREE from 'three';

const colorCache = new Map();
const toColor = (value) => {
  if (value?.isColor) return value;
  if (!colorCache.has(value)) colorCache.set(value, new THREE.Color(value));
  return colorCache.get(value);
};

export const TAU = 2 * Math.PI;
export const litSurface = {
  bayGlass: 99, bayFrame: 100, bayRim: 101,
  residentialRoof: 93, sideLane: 102, poolWater: 103, sailTrim: 106, limeWash: 107, dockBrick: 108,
  terminalRoof: 94, terminalPanels: 95, terminalGlass: 96, terminalTrim: 97, standID: 98,
  lianqianLED: 86, hubinAvenue: 87, yanwuRail: 88,
  sunlightStone: 82, sunlightSteel: 83, sunlightTread: 84, sunlightLamp: 85,
  islandHouse: 70, statueStone: 71, sunlightCliff: 72, summitMasonry: 73, monumentStone: 74, monumentFace: 75,
  spine: 9, bridge: 10, road: 11, stone: 12, cable: 18, pylon: 19, glazedTile: 23,
  portico: 24, paleStone: 25, shopfront: 26, office: 27, hallWindow: 28, avenue: 29,
  qilou: 30, carriageway: 31, balustrade: 32, graniteMall: 33, ferryGlass: 34,
  canopyLight: 35, pantile: 36, clockFace: 37, mediaGlass: 38, mediaStone: 39, studioRibbon: 40,
  studioRoof: 41, crownMetal: 42, graniteFacing: 43,
  railGlass: 44, railRoof: 45, railEave: 46, railBallast: 47, railPlaza: 48, streetAsphalt: 49,
  broadcastRoof: 50, ribbedReturn: 51, recessGlass: 52,
  northLanes: 53, northFascia: 54, seaWall: 55, northRail: 56,
  airportConcrete: 57, airportTurf: 58, brtGlass: 59, brtPlatform: 60, brtLight: 61,
  greenGlass: 62,
};
export const geoPoint = (lon, lat) => [(lon - 118.125) * 101220, (24.48 - lat) * 111100];
export const groundY = (geo, x, z) => Math.max(0, geo.heightAt(x, z));
export const mix = (a, b, t) => a + (b - a) * t;
export function randomSource(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function signedArea(points) {
  let area = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    area += points[j][0] * points[i][1] - points[i][0] * points[j][1];
  }
  return area / 2;
}

export function inRing(x, z, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[j], b = points[i];
    if (a[1] > z !== b[1] > z && x < (b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) inside = !inside;
  }
  return inside;
}

export function ringRect(x, z, w, d, angle = 0) {
  const co = Math.cos(angle),
    si = Math.sin(angle);
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([u, v]) => [x + co * u - si * v, z + si * u + co * v]);
}

// Facades, roofs, paint and masonry from a whole city sector can share one draw.
export class MeshBatch {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.uvs = [];
    this.surfaces = [];
    this.indices = [];
  }

  face(points, color, style = 0, seed = 0, uvs, normals) {
    const [a, b, c] = points;
    const ax = b[0] - a[0],
      ay = b[1] - a[1],
      az = b[2] - a[2];
    const bx = c[0] - a[0],
      by = c[1] - a[1],
      bz = c[2] - a[2];
    const nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-5) return;
    const n = [nx / length, ny / length, nz / length],
      first = this.positions.length / 3;
    const crt = toColor(color);
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      this.positions.push(p[0], p[1], p[2]);
      const normal = normals?.[i] || n;
      this.normals.push(normal[0], normal[1], normal[2]);
      this.colors.push(Math.round(crt.r * 255), Math.round(crt.g * 255), Math.round(crt.b * 255));
      this.uvs.push(uvs ? uvs[i][0] : p[0], uvs ? uvs[i][1] : p[2]);
      this.surfaces.push(style, seed);
    }
    for (let i = 1; i < points.length - 1; i++) this.indices.push(first, first + i, first + i + 1);
  }

  // Smooth, world-textured surfaces can share vertices along every grid edge.
  indexedSurface(points, normals, triangles, color, style, seed, uvs) {
    const offset=this.positions.length/3, c=toColor(color);
    const rgb=[c.r,c.g,c.b].map(v=>Math.round(255*v));
    for(let i=0;i<points.length;i++) {
      const p=points[i];
      this.positions.push(...p);
      this.normals.push(...normals[i]);
      this.colors.push(...rgb);
      this.uvs.push(uvs[i][0],uvs[i][1]);
      this.surfaces.push(style,seed);
    }
    for(const index of triangles) this.indices.push(offset+index);
  }

  top(points, color, style = 0, seed = 0, uv) {
    // A counter-clockwise ring in the XZ plane has an upward front in Three.js.
    const a = points[0],
      b = points[1],
      c = points[2];
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (up < 0) this.face(points.toReversed(), color, style, seed, uv?.toReversed());
    else this.face(points, color, style, seed, uv);
  }

  finish(parent, material, name) {
    if (!this.indices.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', packedNormal(this.normals));
    geometry.setAttribute('color', new THREE.Uint8BufferAttribute(this.colors, 3, true));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('surfaceData', surfaceAttribute(this.surfaces, this.landmarkTier===0));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
}

const makeUV = (len, h) => [
  [0, 0],
  [0, h],
  [len, h],
  [len, 0],
];

function convex(ring) {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length],
      c = ring[(i + 2) % ring.length];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -0.1) return false;
  }
  return true;
}

// top() tests the first triangle for winding, then face() takes its normal
// from the reversed ring. Neither end may be collinear or slightly reflex.
function validRoofFan(ring) {
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
  const n=ring.length;
  return turn(ring[0],ring[1],ring[2])>1e-5 && turn(ring[n-3],ring[n-2],ring[n-1])>1e-5;
}

export function supportsHipRoof(ring) {
  return ring.length<=8 && convex(signedArea(ring)<0?ring.toReversed():ring);
}

export function prism(
  batch,
  input,
  bottom,
  top,
  wall,
  roof,
  style = 0,
  seed = 0,
  ridgeHeight = 0,
  roofStyle = 0,
  holes = [],
  eaveOverhang = .055,
  wallUvHeight = top - bottom
) {
  const ring = signedArea(input) < 0 ? input.toReversed() : input;
  const inner = holes.map(r => signedArea(r) > 0 ? r.toReversed() : r);
  const wallStyle = typeof style === 'function' ? style : null;
  for (const boundary of [ring, ...inner]) {
    for (let j = 0; j < boundary.length; j++) {
      const a = boundary[j], b = boundary[(j + 1) % boundary.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) continue;
      batch.face(
        [[a[0],bottom,a[1]], [a[0],top,a[1]], [b[0],top,b[1]], [b[0],bottom,b[1]]],
        wall, wallStyle ? wallStyle(a, b, len) : style, seed, makeUV(len, wallUvHeight)
      );
    }
  }
  if (!roof) return;
  const isConvex = !inner.length && convex(ring);
  if (ridgeHeight > 0 && ring.length <= 8 && isConvex) {
    const mx = ring.reduce((a, p) => a + p[0], 0) / ring.length;
    const mz = ring.reduce((a, p) => a + p[1], 0) / ring.length;
    let ax = 1,
      az = 0,
      longest = 0;
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j],
        b = ring[(j + 1) % ring.length],
        dx = b[0] - a[0],
        dz = b[1] - a[1];
      const l = Math.hypot(dx, dz);
      if (l > longest) {
        longest = l;
        ax = dx / l;
        az = dz / l;
      }
    }
    const projection = ring.map((p) => (p[0] - mx) * ax + (p[1] - mz) * az);
    const depth = Math.min(...projection) * -0.38,
      along = Math.max(...projection) * 0.38;
    const edge = ring.map(([x, z]) => [x + (x - mx) * eaveOverhang, top, z + (z - mz) * eaveOverhang]);
    const ends = [
      [-depth, top + ridgeHeight],
      [along, top + ridgeHeight],
    ].map(([d, y]) => [mx + ax * d, y, mz + az * d]);
    for (let j = 0; j < ring.length; j++) {
      const k = (j + 1) % ring.length,
        ea = projection[j] < 0 ? 0 : 1,
        eb = projection[k] < 0 ? 0 : 1;
      const verts = ea === eb ? [edge[j], edge[k], ends[ea]] : [edge[j], edge[k], ends[eb], ends[ea]];
      if (roofStyle === litSurface.pantile) {
        const dx=edge[k][0]-edge[j][0], dz=edge[k][2]-edge[j][2], len=Math.hypot(dx,dz);
        const uv=verts.map(p=>[((p[0]-edge[j][0])*dx+(p[2]-edge[j][2])*dz)/len,p[1]-top]);
        batch.top(verts, roof, roofStyle, seed, uv);
      } else batch.top(verts, roof, 5, seed);
    }
  } else if (isConvex && validRoofFan(ring)) {
    batch.top(
      ring.map(([x, z]) => [x, top, z]),
      roof,
      roofStyle,
      seed
    );
  } else {
    const points = inner.length ? [ring,...inner].flat() : ring;
    const vectors = r => r.map(p => new THREE.Vector2(...p));
    const triangles = THREE.ShapeUtils.triangulateShape(vectors(ring), inner.map(vectors));
    for (const tri of triangles)
      batch.top(
        tri.map((i) => [points[i][0], top, points[i][1]]),
        roof,
        roofStyle,
        seed
      );
  }
}

export function box(batch, x, z, w, d, bottom, top, wall, roof, style = 0, seed = 0, angle = 0) {
  prism(batch, ringRect(x, z, w, d, angle), bottom, top, wall, roof, style, seed);
}

export function cylinder(
  batch,
  x,
  z,
  bottom,
  top,
  rb,
  rt,
  color,
  sides = 12,
  phase = 0,
  topColor = color,
  style = 0
) {
  const ring = [];
  for (let i = 0; i < sides; i++) {
    const a = phase + (TAU * i) / sides,
      b = phase + (TAU * (i + 1)) / sides;
    const p = [x + rb * Math.cos(a), bottom, z + rb * Math.sin(a)],
      q = [x + rt * Math.cos(a), top, z + rt * Math.sin(a)];
    const r = [x + rt * Math.cos(b), top, z + rt * Math.sin(b)],
      s = [x + rb * Math.cos(b), bottom, z + rb * Math.sin(b)];
    if (rt <= 0.001) batch.face([p, q, s], color, style);
    else batch.face([p, q, r, s], color, style);
    ring.push(q);
  }
  if (rt > 0.001) batch.top(ring, topColor);
}

export class ObstacleIndex {
  constructor() {
    this.cells = new Map();
  }
  key(ix, iz) {
    return ix * 2048 + iz;
  }
  add(points, height, holes = [], attachedRoof = false) {
    const xs = points.map((p) => p[0]),
      zs = points.map((p) => p[1]);
    const bounds = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const object = { points, height, bounds, holes };
    if (attachedRoof) object.attachedRoof = true;
    for (let x = Math.floor(bounds[0] / 100); x <= Math.floor(bounds[1] / 100); x++)
      for (let z = Math.floor(bounds[2] / 100); z <= Math.floor(bounds[3] / 100); z++) {
        const k = this.key(x, z);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(object);
      }
  }
  heightAt(x, z) {
    const candidates = this.cells.get(this.key(Math.floor(x / 100), Math.floor(z / 100)));
    let height = this.baseHeightAt?.(x,z) ?? 0;
    if (!candidates) return height;
    for (const { bounds: b, points: p, height: h, holes } of candidates) {
      if (h <= height || x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
      if (inRing(x,z,p) && !holes.some(r => inRing(x,z,r))) height = h;
    }
    return height;
  }
}

export class LampBatch {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.strength = [];
    this.profiles = [];
  }
  add(x, y, z, color = '#ffe1a3', radius = 2, profile) {
    this.positions.push(x, y, z);
    const c = toColor(color);
    this.colors.push(c.r, c.g, c.b);
    this.strength.push(radius);
    if (profile) this.profiles.push(Math.round(255*profile.start), Math.round(255*profile.end), Math.round(255*profile.gain));
    else this.profiles.push(0, 255, 0);
  }
  finish(parent, darkness, climate={value:new THREE.Vector4(1,1,1,0)}) {
    if (!this.positions.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('lampProfile', new THREE.Uint8BufferAttribute(this.profiles, 3, true));
    g.setAttribute('strength', new THREE.Float32BufferAttribute(this.strength, 1));
    const m = new THREE.ShaderMaterial({
      vertexColors: true,
      transparent: true,
      fog: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), dusk: darkness, streetClimate:climate },
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float strength; attribute vec3 lampProfile;
        uniform float dusk; uniform vec4 streetClimate; varying vec3 tint; varying float alpha;
        #ifdef FOG_EXP2
        uniform float fogDensity;
        #endif
        void main(){
          vec4 mv=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*mv;
          #include <logdepthbuf_vertex>
          float size=clamp(strength*760./max(1.,-mv.z)+2.15*dusk,1.55,18.);
          gl_PointSize=size;
          tint=color;alpha=(.11+1.31*dusk)*(1.-.70*smoothstep(2900.,12000.,-mv.z));
          if(lampProfile.z>0.){
            float on=smoothstep(lampProfile.x,lampProfile.y,dusk);
            alpha=on*(.56+.44*smoothstep(.78,1.,dusk))*lampProfile.z*(1.-.83*smoothstep(1200.,6500.,-mv.z));
            // Promenade and platform fixtures retain a low all-night level.
            if(lampProfile.x>.19)alpha*=streetClimate.z;
            gl_PointSize=clamp(strength*760./max(1.,-mv.z)+1.8*on,1.55,16.);
          }
          #ifdef FOG_EXP2
          alpha*=exp(-fogDensity*fogDensity*mv.z*mv.z);
          #endif
        }`,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 tint; varying float alpha;
        void main(){
          #include <logdepthbuf_fragment>
          vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;
          gl_FragColor=vec4(tint*(.28+3.4*exp(-r*11.)),clamp(alpha,0.,1.)*exp(-r*3.3));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const dots = new THREE.Points(g, m);
    dots.name = '跑道、桥面及码头灯';
    dots.renderOrder = 5;
    parent.add(dots);
    return dots;
  }
}
