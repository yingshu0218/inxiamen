import {MeshBatch,litSurface} from '../scenery-mesh.js';
import {registerStreetSurface} from '../scenery-streets.js';
import {pavementHeightAt} from '../road-pavement.js';
import source from './outer-roads.json' with {type:'json'};

// Bake into the ordinary street packet. This fallback only opens the survey
// when rebuilding that packet or rendering from a raw road manifest.
export async function buildOuterStreets(group,geo,material) {
  const response=await fetch(source.file);
  if(!response.ok)throw Error('岛外道路分片读取失败');
  let stream=response.body;
  if(!response.headers.get('Content-Encoding'))stream=stream.pipeThrough(new DecompressionStream('gzip'));
  const districts=await new Response(stream).json();
  for(const {label,surfaces} of districts){
    const batch=new MeshBatch();
    for(const [i,[mm,indices]] of surfaces.entries()){
      const xyz=mm.map(row=>row.map(v=>v*.001));
      batch.indexedSurface(xyz,xyz.map(()=>[0,1,0]),indices,i?'#969485':'#676d6e',
        i?17:litSurface.streetAsphalt,0,xyz.map(([x,,z])=>[x,z]));
    }
    const mesh=batch.finish(group,material,'外缘街区 · '+label);
    mesh.receiveShadow=true;
    registerStreetSurface(geo,mesh);
  }
}

// The main-island vegetation grid omits the northern and western shores.
// Query the loaded pavement there and at the rebuilt Haicang landfall,
// where the old canopy samples include trees through the low approach.
export function outerPavement(geo,x,z,padding=0) {
  if(!(x< -1130 && x> -8170 && z< -9640 && z> -13800 ||
       x>7290 && x<9760 && z< -7210 && z> -9900 ||
       x> -4250 && x< -4010 && z> -1590 && z< -1410 ||
       x< -7140 && x> -14620 && z<4620 && z> -3420))return false;
  const on=(x,z)=>pavementHeightAt(geo,x,z,0)!==null;
  const r=Math.min(3.2,padding);
  return on(x,z) || (r>0 && (on(x-r,z)||on(x+r,z)||on(x,z-r)||on(x,z+r)));
}
