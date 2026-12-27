import adjustments from './island-housing-adjustments.json' with {type:'json'};
import roadside from './island-road-reviews.json' with {type:'json'};
import images from './island-image-reviews.json' with {type:'json'};
import sites from './island-site-reviews.json' with {type:'json'};
import alleys from './island-alley-reviews.json' with {type:'json'};
import coast from './island-coast-reviews.json' with {type:'json'};
import neighbours from './island-neighbour-reviews.json' with {type:'json'};

// Matched after the individual block surveys. The whole ground ring, holes
// and use must agree. This also leaves upper floors and neighbouring lots
// alone when a tile is re-exported or a newer survey supersedes the trace.
const replacements=new Map(), starts=new Set();
const key=(rings,use)=>use+'|'+JSON.stringify(rings);
for(const [rings,use,parts] of adjustments) {
  starts.add(rings[0][0][0]);
  replacements.set(key(rings,use),parts);
}

// Inspect the surveyed pieces after the earlier housing edits. A site id is
// for review only. The geometry (including any courtyards) is the stable key.
const edges=new Map(), firstX=new Set();
for(const [,rings,use,parts] of [...roadside,...sites,...images,...neighbours,...alleys,...coast]){
  firstX.add(rings[0][0][0]);
  const shape=key(rings,use);
  if(edges.has(shape))throw new Error('重复登记核对轮廓');
  edges.set(shape,parts);
}

export function roadEdgeBodies({rings,use,base}) {
  if(!base && firstX.has(rings[0][0][0]))return edges.get(key(rings,use));
}

export function adjustedGroundBodies({rings,use,base}) {
  if(!base && starts.has(rings[0][0][0]))return replacements.get(key(rings,use));
}
