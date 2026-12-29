import buildings from './island-passage-buildings.json' with {type:'json'};

// Review the complete envelope after earlier survey edits. Never apply
// yesterday's ground floor to a new outline, an annex or an elevated part.
const byOutline = new Map(), starts = new Set();
const key = (rings, use, height, id) =>
  JSON.stringify([rings, use, Math.round(height * 1000), id ?? null]);
for (const row of buildings) {
  const match = key(row.source, row.use, row.height, row.id);
  if (byOutline.has(match)) throw new Error('重复的街巷楼栋记录 ' + row.key);
  byOutline.set(match, row);
  starts.add(row.source[0][0][0]);
}

export function passageParts(b) {
  if (b.base || !starts.has(b.rings[0][0][0])) return;
  const row = byOutline.get(key(b.rings, b.use, b.height, b.id));
  if (!row) return;

  // Preserve the vertical datum when a wall moves across a sloping lot.
  // Towers sit on the shared podium, with the original absolute roof level.
  const body = {...b, datum:row.datum, verifiedLaneTrim:true, correctedResidentialFootprint:true};
  if (!row.rise) return row.parts.map(rings => ({...body, rings}));
  const upper = {...body, base:row.rise, height:row.top ?? b.height};
  if (!row.parts) return [upper];

  // A continuous roof is not evidence that the whole street is blocked.
  // Lower walls, ceiling and overhead building all use the same local datum.
  upper.roof = {...(b.roof ?? {kind:'flat'}), soffit:true};
  const supports = row.parts.map(rings => ({
    rings, use:b.use, base:0, height:row.rise, datum:row.datum, roofTone:0,
    roof:{kind:'flat', passageWall:true}, verifiedLaneTrim:true, mappedHeight:true
  }));
  return [upper, ...supports];
}
