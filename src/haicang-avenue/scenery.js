import { ShapeUtils, Vector2 } from 'three';
import { drawLandmarkPart, landmarkTier } from '../landmark-detail.js';
import { residentialFacades, residentialFloorPitch } from '../residential-facades.js';
import { box, prism, ringRect, litSurface as style } from '../scenery-mesh.js';
import sites from './survey.json' with { type: 'json' };

const rad = Math.PI / 180;
const limestone = '#e7e1d5', aluminium = '#eef1f1', plant = '#858f93';
const housing = {
  home: ['#e8dfcd', '#b7ad9b', '#a79577'],
  balcony: ['#d8d7cc', '#aeb4b2', '#859ca4'],
  ochre: ['#e5c797', '#b7a089', '#ac784e'],
  red: ['#e4c8b0', '#bf9981', '#a45840'],
};
const offices = {
  silver: '#7494a3', platinum: '#758e98', ocean: '#487e99', curve: '#89a8ae',
  atrium: '#83a4af', gallery: '#a9a8a1', sand: '#d4c5a9', club: '#c3ac8f',
};

// Cut the crown back from the edge of each of the four uppermost plates.
// On the east pair daylight passes right through the space under the cap.
function crown(batch, b, ring, y, tier) {
  const x = ring.reduce((n, p) => n + p[0], 0) / ring.length;
  const z = ring.reduce((n, p) => n + p[1], 0) / ring.length;
  const a = b.az * rad;
  const open = b.crown === 'open';
  const inset = ring.map(([u,v]) => [x + .94*(u-x), z + .94*(v-z)]);
  const top = y + (open ? 5 : 6.5);
  if (open) {
    for (const [u,v] of ringRect(x,z,29,29,a)) box(batch,u,v,1,1,y,top-.9,plant,null,0,0,a);
    box(batch,x,z,13,8,y,top-.9,plant,null,0,0,a);
  } else {
    prism(batch, inset, y, top-.9, '#587684', null, style.terminalGlass);
  }
  prism(batch, inset, top-.9, top, aluminium, aluminium, style.bayRim);
  if (tier && open) underside(batch, inset, top-.9);
  box(batch,x,z,21,14,top,top+.4,plant,'#657e88',0,0,a);
  if (tier) {
    for (let i=-3; i<=3; i++) {
      box(batch,x+3*i*Math.cos(a),z+3*i*Math.sin(a),.28,14,top+.4,top+.64,plant,aluminium,0,0,a);
    }
  }
  return top+.64;
}

function underside(batch, ring, y) {
  for (const tri of ShapeUtils.triangulateShape(ring.map(p => new Vector2(...p)), []))
    batch.face(tri.map(i => [ring[i][0], y, ring[i][1]]), '#b1bbc0');
}

function shipping(batch, b, base, bottom, register, tier, seed) {
  const plates = b.steps ?? [[b.height, b.ring]];
  let floor = b.low ?? 0;
  for (const [height, ring] of plates) {
    const y = base + height;
    // Setbacks follow the floor slabs, with longer vertical runs sharing
    // one wall. Keep a separate clearance polygon for every terrace.
    const levels = Math.max(1, Math.round((height-floor)/4));
    prism(batch,ring,base+floor,y,'#587585',aluminium,style.bayGlass,seed,0,0,[],0,4*levels);
    if (floor > b.low && tier) underside(batch,ring,base+floor);
    if (!floor) prism(batch,ring,bottom,base,'#87959d',null);
    let high = y;
    if (height === b.height && b.crown && b.crown !== 'low') high = crown(batch,b,ring,y,tier);
    register?.add(ring, high);
    floor = height;
  }
}

// The coordinates of the lift / stair tower are inscribed in the roof.
// Its silhouette stays in the base tier even if the vents are unloaded.
function roof(batch, b, y, tier, residential, seed) {
  if (!b.core) return y;
  const [x,z,size,deg] = b.core;
  const a = deg*rad, red = b.type === 'red';
  const h = Math.min(size*.42, b.height*.082, residential ? 4.2 : 5.4);
  const high = y+h;
  const panel = residential ? housing[b.type][0] : '#9aabaf';
  const plan = ringRect(x,z,size,size*.74,a);
  const rise = red ? size*.28 : 0;
  prism(batch,plan,y,high,panel,red ? '#a65c46' : limestone,0,0,rise,0,[],0);
  if (red) return high+rise;
  if (!tier) return high+.66;
  box(batch,x,z,size*.88,size*.58,high,high+.34,plant,'#687980',0,0,a);
  if (tier === 2) {
    for (const offset of [-.27,0,.27]) {
      box(batch,x+offset*size*Math.cos(a),z+offset*size*Math.sin(a),
        size*.18,size*.41,high+.34,high+.66,'#b3bbbb','#c3c9c8',0,seed,a);
    }
  }
  return high+.66;
}

// Place inset stair panels and masonry piers only on sufficiently long
// wall runs, so notches and gaps between the arms stay open.
function piers(batch, ring, y, top, color, tier) {
  for (let i=0; i<ring.length; i++) {
    const [x,z] = ring[i], [u,v] = ring[(i+1)%ring.length];
    const d = Math.hypot(u-x,v-z);
    if (d < 8) continue;
    const dx = (u-x)/d, dz = (v-z)/d;
    function strip(start, width, offset, tint) {
      const p = t => [x+t*dx+offset*dz,z+t*dz-offset*dx];
      const [l,m] = p(start), [r,s] = p(start+width);
      batch.face([[l,y,m],[l,top,m],[r,top,s],[r,y,s]], tint);
    }
    const w = Math.min(1.21, .07*d);
    strip(.2,w,.055,color);
    strip(d-w-.2,w,.055,color);
    if (tier === 2 && d>16) {
      strip(d/2-1.1,2.2,.07,'#718994');
      strip(d/2-.12,.24,.11,limestone);
    }
  }
}

function block(batch, b, base, bottom, register, tier, seed) {
  const { ring, height, floors, type, low = 0 } = b;
  const y = base+low, high = base+height;
  const home = housing[type], frame = type === 'frame';
  const profile = type === 'balcony' || height < 60 ? 'slab' : 'tower';
  const facade = home ? residentialFacades[profile] : frame ? style.bayFrame
    : type === 'club' || type === 'gallery' || type === 'sand' ? style.shopfront : style.bayGlass;
  const pitch = home ? residentialFloorPitch[profile] : 4;
  const band = frame ? .7 : home ? 1.2 : 1.7;
  const rim = !home && !frame && height > 35;
  if (!low) prism(batch, ring, bottom, base, '#9e9c90', null);
  prism(batch,ring,y,high-band,home?.[0] ?? offices[type] ?? '#a99e8c',null,
    facade,facade === style.bayGlass ? 1+seed : seed,0,0,[],0,pitch*floors);
  prism(batch,ring,high-band,high,home?.[2] ?? (frame ? '#998774' : aluminium),
    home?.[1] ?? (frame ? '#b9a78b' : '#9caaac'),rim ? style.bayRim : 0,1+seed);
  if (tier && home) piers(batch,ring,y,high-band,home[2],tier);
  const top = roof(batch,b,high,tier,home,seed);
  register?.add(ring,top);
}

export function buildHaicangAvenue(batch, geo, lamps, obstacles) {
  for (const [name, buildings] of Object.entries(sites)) {
    drawLandmarkPart(batch, name, (part, first) => {
      const tier = landmarkTier(part);
      let base, bottom;
      for (const b of buildings) {
        // Each tower/wing shares its own podium's datum, including on slopes.
        if (!b.low) {
          const levels = b.ring.map(([x,z]) => geo.roadTerrainAt(x,z));
          base = Math.max(...levels);
          bottom = Math.min(...levels)-3;
        }
        const seed = Math.abs(b.ring[0][0] * .17 + b.ring[0][1] * .071) % 1;
        const draw = b.type === 'wave' ? shipping : block;
        draw(part,b,base,bottom,first ? obstacles : null,tier,seed);
      }
    }, .82);
  }
}
