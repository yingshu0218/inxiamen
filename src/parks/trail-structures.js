import { drawLandmarkPart } from '../landmark-detail.js';
import { cylinder, prism } from '../scenery-mesh.js';

const sectionLength = 160;
const elevatedTypes = new Set(['boardwalk', 'bridge', 'platform']);
const hiddenTypes = new Set(['owned', 'tunnel']);
const corner = (p, side, offset = 0) => [p.x + side * p.rx, p.y + offset, p.z + side * p.rz];

export const trailTerrain = (geo, x, z) => Math.max(geo.heightAt(x, z), geo.roadTerrainAt(x, z));

function trailSections(rows) {
  const sections = [];
  let begin = 0;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].s - rows[begin].s < sectionLength && i < rows.length - 1) continue;
    sections.push(rows.slice(begin, i + 1));
    begin = i;
  }
  return sections;
}

// Keep fixture stations identical at both detail levels and across section joins.
function atStations(rows, spacing, visit, first = spacing / 2) {
  if (!(spacing > 0)) return;
  let station = first + Math.max(0, Math.ceil((rows[0].s - first) / spacing)) * spacing;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    while (station < b.s) {
      const t = (station - a.s) / (b.s - a.s);
      const lerp = k => a[k] + t * (b[k] - a[k]);
      visit({ s: station, x: lerp('x'), y: lerp('y'), z: lerp('z'), rx: lerp('rx'), rz: lerp('rz') });
      station += spacing;
    }
  }
}

function beam(batch, a, b, half, depth, box, tone, endA, endB) {
  const outer = [-half, half];
  const top = outer.map(d => [corner(a, d), corner(b, d)]);
  const ledge = outer.map(d => [corner(a, d, box ? -.2 : -depth), corner(b, d, box ? -.2 : -depth)]);
  const bottom = outer.map(d => [corner(a, d * (box ? .68 : 1), -depth), corner(b, d * (box ? .68 : 1), -depth)]);
  const sides = (upper, lower) => {
    batch.face([upper[0][0], upper[0][1], lower[0][1], lower[0][0]], tone);
    batch.face([upper[1][1], upper[1][0], lower[1][0], lower[1][1]], tone);
  };
  sides(top, ledge);
  if (box) sides(ledge, bottom);
  batch.face([bottom[0][0], bottom[0][1], bottom[1][1], bottom[1][0]], tone);
  for (const [i, end] of [endA, endB].entries()) {
    if (!end) continue;
    const closing = [top[0][i], ledge[0][i], ...(box ? [bottom[0][i], bottom[1][i]] : []), ledge[1][i], top[1][i]];
    batch.face(i ? closing.toReversed() : closing, tone);
  }
}

function skirt(batch, a, b, half, terrain, color) {
  const ground = p => [p[0], Math.min(p[1] - .07, terrain(p[0], p[2]) - .025), p[2]];
  for (const [side, from, to] of [[-half, a, b], [half, b, a]]) {
    const p = corner(from, side), q = corner(to, side);
    batch.face([p, q, ground(q), ground(p)], color);
  }
}

function drawSection(batch, path, rows, terrain, spec) {
  const { type, width } = path;
  const {
    surface = '#908983', girder = '#a7aaa7', rail = '#c9ccc4',
    style = 0, depth = .64, structure = 'box', railHeight = 1.05,
    railing = elevatedTypes.has(type) || type === 'stairs' ? 'bars' : 'none',
    postSpacing = 2.4, pierSpacing = 21, pierRadius = .38, pierPair = false,
    pierAt = () => true, pierFoot = terrain, openRailsAt = [], stripe, crossArm = false,
  } = spec;
  const tier = batch.landmarkTier ?? 2;
  const raised = elevatedTypes.has(type), stair = type === 'stairs', half = width / 2;
  const railsOpen = (start, end) => openRailsAt.some(s => s >= start - width * .7 && s <= end + width * .7);
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    const top = stair ? { ...a, y: b.y } : a;
    const ab = [corner(top, -half), corner(top, half), corner(b, half), corner(b, -half)];
    batch.top(ab, surface, style, 0, [[-half,a.s],[half,a.s],[half,b.s],[-half,b.s]]);
    if (stripe) {
      const { offset = 0, width = .075, color = '#d7cfbb' } = stripe;
      batch.top([corner(a,offset-width/2,.016),corner(a,offset+width/2,.016),
        corner(b,offset+width/2,.016),corner(b,offset-width/2,.016)],color);
    }
    if (stair && Math.abs(a.y - b.y) > .003) {
      const riser = [corner(a,-half), corner(a,half), ab[1], ab[0]];
      batch.face(a.y < b.y ? riser : riser.toReversed(), girder);
    }
    if (raised) {
      beam(batch, a, b, half, depth, structure === 'box', girder, a === path.rows[0], b === path.rows.at(-1));
    } else {
      skirt(batch, top, b, half, terrain, girder);
    }
    if (railing === 'none' || (!tier && railing !== 'solid') || railsOpen(a.s, b.s)) continue;
    for (const side of [-half+.065, half-.065]) {
      const visible = (base, top) => {
        const face = [corner(a,side,base),corner(b,side,base),corner(b,side,top),corner(a,side,top)];
        batch.face(face, rail);
        batch.face(face.toReversed(), rail);
      };
      visible(railHeight-.075, railHeight);
      if (railing === 'solid') visible(.11, railHeight-.13);
      else if (tier === 2) visible(.15,.193);
    }
  }
  if (tier && railing !== 'none') atStations(rows, tier === 2 ? postSpacing : postSpacing * 2, row => {
    if (railsOpen(row.s, row.s)) return;
    for (const side of [-half+.065, half-.065]) {
      const [x,y,z] = corner(row, side);
      cylinder(batch,x,z,y-.018,y+railHeight,.047,.044,rail,4);
    }
  }, postSpacing / 2);

  if (raised) atStations(rows, pierSpacing * (tier ? 1 : 2), row => {
    let supports = 0;
    for (const side of pierPair ? [-half*.44, half*.44] : [0]) {
      const [x,y,z] = corner(row, side, -depth);
      const foot = pierFoot(x, z);
      if (!pierAt(row, x, z) || y - foot < .72) continue;
      supports++;
      cylinder(batch,x,z,foot-.3,y+.02,pierRadius,pierRadius,girder,tier === 2 ? 8 : 5);
      if (tier === 2) cylinder(batch,x,z,foot-.17,foot+.16,pierRadius*1.45,pierRadius*1.32,girder,8);
    }
    if (tier === 2 && crossArm && supports) {
      const cap = [-half * .84, half * .84].map(side => corner(row, side));
      const across = ([x,,z], d) => [x + row.rz * d, z - row.rx * d];
      const ring = [across(cap[0],-.16),across(cap[1],-.16),across(cap[1],.16),across(cap[0],.16)];
      prism(batch,ring,row.y-depth-.17,row.y-depth+.18,girder,girder);
    }
  }, pierSpacing / 2);
}

export function drawTrailSections(batch, paths, terrain) {
  for (const path of paths) {
    if (hiddenTypes.has(path.type) || path.rows.length < 2) continue;
    const spec = path.spec ?? {};
    for (const [i, rows] of trailSections(path.rows).entries()) {
      drawLandmarkPart(batch, `${path.id}/${i + 1}`, detail => drawSection(detail, path, rows, terrain, spec), spec.detailScale ?? 1.45);
    }
  }
}
