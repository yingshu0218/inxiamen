import adjustments from './island-housing-adjustments.json' with {type:'json'};

// Matched after the individual block surveys. The whole ground ring, holes
// and use must agree. This also leaves upper floors and neighbouring lots
// alone when a tile is re-exported or a newer survey supersedes the trace.
const replacements=new Map(), starts=new Set();
const key=(rings,use)=>use+'|'+JSON.stringify(rings);
for(const [rings,use,parts] of adjustments) {
  starts.add(rings[0][0][0]);
  replacements.set(key(rings,use),parts);
}

export function adjustedGroundBodies({rings,use,base}) {
  if(!base && starts.has(rings[0][0][0]))return replacements.get(key(rings,use));
}
