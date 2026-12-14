import {ShapeUtils, Vector2} from 'three';
import {MeshBatch} from './scenery-mesh.js';
import tiles from './residential-frontage-index.json';
import { readCourt } from './streaming/court-base.js';
import { addResidentialGround } from './residential/grounds.js';

// The street provider owns public sidewalks and main carriageways. These rings
// are already clipped against their surface, the roof index and surveyed courts.
const colours = {
  forecourt:'#b3a99b', walk:'#b1ada1', concrete:'#adaea8', stone:'#b9ada1',
  parking:'#9d9c96', earth:'#a79578', planting:'#637745', lawn:'#79905b'
};
const midpoint = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2];
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);

function* surface(batch,geo,kind,rings) {
  const loops=rings.map(r=>r.map(([x,z])=>new Vector2(x,z)));
  const points=rings.flat();
  const triangles=ShapeUtils.triangulateShape(loops[0],loops.slice(1));
  const pending=triangles.map(face=>face.map(index=>points[index]));
  const height=([x,z])=>geo.roadTerrainAt(x,z)+.39;
  const planting=kind==='planting'||kind==='lawn';
  while(pending.length) {
    const tri=pending.pop();
    const lengths=tri.map((p,i)=>distance(p,tri[(i+1)%3]));
    const i=lengths.indexOf(Math.max(...lengths));
    const a=tri[i], b=tri[(i+1)%3], c=tri[(i+2)%3], m=midpoint(a,b);
    // Flat courts can span more than one terrain triangle. Subdivide only
    // where the slope changes or an edge could skip an entire terrain cell.
    if(lengths[i]>20 || (lengths[i]>2 && Math.abs(height(m)-(height(a)+height(b))/2)>.045)) {
      pending.push([m,b,c],[a,m,c]);
    } else {
      batch.top(tri.map(p=>[p[0],height(p),p[1]]),colours[kind],planting?0:17);
    }
    yield;
  }
}

function* boundary(batch,geo,kind,line) {
  const fence=kind==='fence', hedge=kind==='hedge';
  const half=hedge ? .23 : fence ? .055 : .13;
  const colour=hedge?'#576d44':fence?'#747c77':'#a9a495';
  const height=hedge?1.05:fence?1.15:1.35;
  for(let i=1;i<line.length;i++) {
    const a=line[i-1], b=line[i], length=distance(a,b);
    if(length<.01)continue;
    const steps=Math.ceil(length/2.5);
    const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
    const at=(s,t)=>[a[0]+dx*s-dz*t,a[1]+dz*s+dx*t];
    function strip(lo,hi,base,top) {
      const corners=[at(lo,-half),at(hi,-half),at(hi,half),at(lo,half)];
      const row=h=>corners.map(([x,z])=>[x,geo.roadTerrainAt(x,z)+h,z]);
      const low=row(base),high=row(top);
      batch.top(high,colour);
      for(let j=0;j<4;j++){
        const k=(j+1)%4;
        batch.face([low[j],high[j],high[k],low[k]],colour);
      }
    }
    for(let n=0;n<steps;n++){
      const lo=length*n/steps,hi=length*(n+1)/steps;
      if(fence){
        strip(lo,Math.min(hi,lo+.09),.02,height);
        strip(lo,hi,.55,.62);
        strip(lo,hi,height-.07,height);
      }else strip(lo,hi,-.05,height);
      yield;
    }
  }
}

export async function addResidentialFrontage(tile,level,group,context,{signal,checkpoint}) {
  if(level==='near' && !await readCourt(tile,group,context,signal,checkpoint))
    await addResidentialGround(tile,group,context,signal,checkpoint);
  const file=tiles[tile.id];
  if(!file)return;
  checkpoint.suspend?.();
  const response=await fetch('/geo/residential-frontage/'+file,{signal});
  signal.throwIfAborted();
  if(!response.ok)throw Error('住宅院落地块读取失败 '+file);
  const bytes=await response.text();
  signal.throwIfAborted();
  await checkpoint();
  const rows=JSON.parse(bytes);
  const batch=new MeshBatch();
  let ticks=0,begin=performance.now();
  for(const [kind,rings] of rows){
    const steps=Object.hasOwn(colours,kind)?surface(batch,context.geo,kind,rings):boundary(batch,context.geo,kind,rings[0]);
    for(const _ of steps){
      if(++ticks%32===0 && performance.now()-begin>1.7){
        await checkpoint();signal.throwIfAborted();begin=performance.now();
      }
    }
  }
  signal.throwIfAborted();
  const mesh=batch.finish(group,context.material,'住宅围墙与院内铺地 · '+level);
  if(mesh)mesh.receiveShadow=true;
}
