import yanwu from './yanwu-plan.json' with { type: 'json' };
import passageLanes from './island-passage-lanes.json' with {type:'json'};
import laneAlignments from './island-lane-alignments.json' with {type:'json'};
import divided from './island-divided-sections.json' with { type: 'json' };
import repairs from './island-street-repairs.json' with { type: 'json' };

// Reviewed residuals from the anonymous street tiles, after both survey
// passes. Key the *whole* row, including level, ramp flags and direction.
// A changed source must be reviewed again, not removed by proximity.
const replacements = new Map(), sections = new Map();
const starts = new Set(), adjustedStarts = new Set();
for (const {source, points, width, lanes, taper} of Object.values(repairs).flat()) {
  starts.add(source[3]);
  const row = points && [...source.slice(0,3), ...points.flat()];
  replacements.set(source.join(','), row ?? null);
  if (row) {
    adjustedStarts.add(row[3]);
    // Positive lengths narrow the start, negative ones the end. Stop
    // the paint before the oblique nose enters the adjoining surface.
    const nose = taper > 0 ? points[0] : taper < 0 ? points.at(-1) : null;
    sections.set(row.join(','), {width, lanes, nose, taper: Math.abs(taper ?? 0)});
  }
}

// Reviewed display-only lanes. Retain the source width, endpoint topology
// and layer. In particular these are not two-lane carriageways.
for (const {source, points} of laneAlignments) {
  const key = source.join(',');
  if (replacements.has(key)) throw new Error('重复登记支巷');
  starts.add(source[3]);
  replacements.set(key, [...source.slice(0,3), ...points.flat()]);
}

// The input to this pass is the previously reviewed row. Cross-sections
// must also work on plain arrays read back from streamed street cells.
const clearances = new Map(), passageStarts = new Set();
for (const [source, points, width] of passageLanes) {
  const row = points ? [...source.slice(0, 3), ...points.flat()] : source;
  const key = source.join(',');
  if (clearances.has(key) || source[0] > 1 || source[1] || source[2])
    throw new Error('支巷修正记录重复或层级不符');
  passageStarts.add(source[3]);
  clearances.set(key, row);
  if (width) {
    adjustedStarts.add(row[3]);
    sections.set(row.join(','), {width});
  }
}

export function passageLane(row) {
  return row && passageStarts.has(row[3]) ? clearances.get(row.join(',')) ?? row : row;
}

// Opposing traces from the anonymous tiles were both given a full road
// width. Match the complete directed record, including bridge and layer.
// Optional [station, offset, width?] controls move only the paving beside
// close frontages on Dianqian 3rd Road and the Gaoqi approach. At Xiagang
// taper the two single-lane ramps independently into the split road mouths.
// Keep the surveyed paving at the ends of the bridge models. through
// is a closed station interval along this one directed row, in metres.
// The two Haicang exit traces share an absolute deck profile. The
// first 20 m of the upper ramp already lie inside the main deck.
const joints=new Map();
for(const [row,width,lanes,offsets,through,deck] of divided){
  adjustedStarts.add(row[3]);
  const slip=lanes===1 && !!(row[1]&2);
  const end=deck?.joint==='end';
  const section={width,lanes,offsets,through,deck,exit:!!deck?.height && end,slip};
  sections.set(row.join(','),section);
  if(!deck?.joint)continue;
  if(deck.approach){
    // The modelled Yanwu ramps and the four directed Chenggong decks
    // share a transverse section. Keep the original row as the lookup key.
    const ramp=yanwu[deck.mouth];
    const [x,z]=end?ramp[0]:ramp.at(-1);
    const [a,b]=end?ramp[1]:ramp.at(-2);
    const sign=end?-1:1, length=Math.hypot(x-a,z-b);
    section.axis={ux:sign*(x-a)/length,uz:sign*(z-b)/length};
    const path=deck.approach.flat();
    section.alignment=end?[...path,x,z]:[x,z,...path];
    section.landing=[x,z];
    continue;
  }
  if(deck.mouth){
    // Meet the two halves of the Xiamen Bridge abutment with the
    // bridge's tangent, extending only the terminal paving section.
    const sign=end?-1:1;
    section.axis={ux:.718087*sign,uz:.695954*sign};
    continue;
  }
  // Share one cross-section for both panels, even at a bend. This
  // prevents a triangular slit in the outside wheel track.
  const a=end ? row.length-4 : 3;
  const dx=row[a+2]-row[a],dz=row[a+3]-row[a+1],len=Math.hypot(dx,dz);
  const id=(end ? row.slice(-2) : row.slice(3,5)).join(',');
  const other=joints.get(id);
  if(!other)joints.set(id,{section,x:dx/len,z:dz/len});
  else{
    const x=other.x+dx/len,z=other.z+dz/len,l=Math.hypot(x,z);
    section.axis=other.section.axis={ux:x/l,uz:z/l};
  }
}

export function deckJoint(section,first,last){
  if(section?.axis && (section.deck.joint==='end' ? last : first))return section.axis;
}

export function deckProfile(samples,station){
  for(let i=1;i<samples.length;i++){
    const [s1,h1]=samples[i];
    if(station>s1)continue;
    const [s0,h0]=samples[i-1];
    return h0+(h1-h0)*(station-s0)/(s1-s0);
  }
  return samples.at(-1)[1];
}

export function frontageSection(section,station){
  const points=section?.offsets;
  // The first station can specify the width of a narrow ramp landing.
  if (!points || station<points[0][0]) return;
  for(let i=1;i<points.length;i++){
    const [end,right,w1=section.width]=points[i];
    if(station>end)continue;
    const [start,left,w0=section.width]=points[i-1];
    const t=(station-start)/(end-start);
    return {offset:left+(right-left)*t,width:w0+(w1-w0)*t};
  }
}

export function correctedStreet(row) {
  if (!starts.has(row[3])) return row;
  const replacement = replacements.get(row.join(','));
  return replacement === undefined ? row : replacement;
}

// Stored tile rows are plain arrays. Recover the cross section on either
// the offline bake or the live fallback, without assigning a synthetic OSM ID.
export function streetSection(row) {
  if (!row.way && adjustedStarts.has(row[3])) return sections.get(row.join(','));
}

// On Hubin South the outer traffic is separated by a narrow planted strip.
// Use the actual edge stations of the divided road; a second independent
// wide strip crossed through trees and painted right over the through lanes.
const hubinSides = new Map([
  [404848630, [98, 1244]], [551785540, [56, 1212]],
  [404848631, [124, 924]], [435316238, [966, 1779]],
]);

export function hubinSideLane(way, station, at) {
  const limits = hubinSides.get(way?.id);
  if (!limits) return;
  // The old façades near the west end pinch out the service lane.
  // Bring it back into the carriageway ahead of the obstruction.
  const west = way.id === 551785540 ? Math.abs(station-492)-16 : Infinity;
  const distance = Math.min(station-limits[0], limits[1]-station, west);
  const fraction = Math.max(0,Math.min(1,distance/35));
  const median = way.id === 404848631 ? .28+Math.abs(station-526)/52 : 1;
  const split = Math.max(0,Math.min(1,median,(distance-33)/16));
  const inner = way.width/2 + 1.65*split;
  return {fraction, split, inside:at(inner), outside:at(inner+3.65*fraction)};
}
