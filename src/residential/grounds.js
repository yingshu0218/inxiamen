import {courtFinish} from './court-finish.js';
import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three';
import { readCityPacket } from '../city-blocks.js';
import { addGroveCell, clearedIslandStem } from '../scenery-groves.js';
import files from './grounds-index.json';

// One indexed, opaque surface per near tile. The pre-clipped layers meet
// edge to edge, below the public sidewalks and hand-mapped gate detail.
const finishes = [
  ['#b2aa9c',22], ['#bdbbb0',17], ['#849263',0], ['#657c4d',0], ['#696f6e',49], ['#b39479',17],
  ['#c5ad8c',17], ['#999790',22], // pedestrian spine, drop-off apron
  ['#a59f91',0], ['#cec6b6',0],
].map(([hex,style]) => ({rgb:new Color(hex).toArray().map(c=>Math.round(c*255)),style}));

export async function addResidentialGround(tile,group,context,signal,checkpoint) {
  const file=files[tile.id];
  if(!file)return;
  const [id,layers,trees,edges]=await readCityPacket('/geo/residential-grounds/'+file,signal);
  signal.throwIfAborted();
  if(id!==tile.id || (layers.length!==6 && layers.length!==8))throw Error('住宅地面分块不匹配 '+file);
  const {geo,material,groveMaterial,vegetationBlocked}=context;
  const west=tile.grid[0]*1080, north=tile.grid[1]*1080;
  let count=0,length=0;
  for(const [coords,indices] of layers){
    count+=coords.length/2;
    length+=indices.length;
  }
  // Each short garden rim shares its top vertices with both vertical faces.
  // Leave gaps between runs for gates and paths. No full-sized boundary walls
  // are inferred from land-use lines.
  const stepsAt=i=>Math.ceil(Math.hypot(edges[i+2]-edges[i],edges[i+3]-edges[i+1])/300);
  for(let i=0;i<edges.length;i+=4){
    const steps=stepsAt(i);
    count+=4*(steps+1);
    length+=18*steps;
  }
  const position=new Float32Array(count*3),normal=new Int8Array(count*3);
  const colors=new Uint8Array(count*3),surface=new Uint8Array(count*2);
  const uv=new Float32Array(count*2);
  const index=count<65536?new Uint16Array(length):new Uint32Array(length);
  let v=0,f=0,begin=performance.now();
  function vertex(x,y,z,finish) {
    const {rgb,style}=finishes[finish];
    position[3*v]=x;position[3*v+1]=y;position[3*v+2]=z;
    normal[3*v+1]=127;
    if(finish===2 || finish===3) {
      // Vary canopy cover gently across a bed, independent of tile loading.
      const shade=.97+.075*Math.cos(x*.17+z*.13)+.085*Math.sin(x*.29-z*.38);
      for(let j=0;j<3;j++)colors[v*3+j]=Math.round(rgb[j]*shade);
    }else colors.set(rgb,v*3);
    surface[2*v]=courtFinish(style);
    uv[v*2]=x;uv[v*2+1]=z;
    v++;
  }
  async function pause(){
    await checkpoint();
    signal.throwIfAborted();
    begin=performance.now();
  }
  await pause();
  for(let k=0;k<layers.length;k++){
    const [coords,indices]=layers[k],offset=v;
    for(let i=0;i<coords.length;i+=2){
      const x=west+coords[i]*.02,z=north+coords[i+1]*.02;
      vertex(x,geo.roadTerrainAt(x,z)+.245,z,k);
      if((v&511)===0 && performance.now()-begin>1.65)await pause();
    }
    for(const i of indices)index[f++]=offset+i;
  }
  // The edges lie on the inside of a planting, set back from the kerb.
  for(let i=0;i<edges.length;i+=4){
    const dx=(edges[i+2]-edges[i])*.02,dz=(edges[i+3]-edges[i+1])*.02;
    const run=Math.hypot(dx,dz),steps=stepsAt(i);
    const ox=-dz*.135/run,oz=dx*.135/run;
    for(let j=0;j<=steps;j++){
      const t=(.28+(run-.56)*j/steps)/run;
      const x=west+edges[i]*.02+dx*t,z=north+edges[i+1]*.02+dz*t;
      const y=geo.roadTerrainAt(x,z);
      const n=v;
      vertex(x-ox,y+.08,z-oz,8);
      vertex(x-ox,y+.68,z-oz,9);
      vertex(x+ox,y+.68,z+oz,9);
      vertex(x+ox,y+.08,z+oz,8);
      if(j)for(let a=n;a<n+3;a++){
        index[f++]=a-4;index[f++]=a-3;index[f++]=a;
        index[f++]=a-3;index[f++]=a+1;index[f++]=a;
      }
    }
    if((i&127)===0 && performance.now()-begin>1.65)await pause();
  }
  if(v!==count || f!==length)throw Error('住宅地面索引不匹配 '+file);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(position,3));
  geometry.setAttribute('normal',new BufferAttribute(normal,3,true));
  geometry.setAttribute('color',new BufferAttribute(colors,3,true));
  geometry.setAttribute('uv',new BufferAttribute(uv,2));
  geometry.setAttribute('surfaceData',new BufferAttribute(surface,2));
  geometry.setIndex(new BufferAttribute(index,1));
  geometry.computeBoundingSphere();
  const mesh=new Mesh(geometry,material);
  mesh.receiveShadow=true;
  mesh.name='住宅院落 · 车行支路、石材步道与绿地';
  group.add(mesh);
  if(!groveMaterial)return;
  const data={p:[],v:[]};
  for(let i=0;i<trees.length;i+=2){
    if((i&255)===0 && performance.now()-begin>1.65)await pause();
    const x=west+trees[i]*.02,z=north+trees[i+1]*.02;
    if(clearedIslandStem(x,z) || vegetationBlocked?.(x,z,1.3) || geo.waterAt(x,z))continue;
    const seed=(Math.imul(trees[i],73856093)^Math.imul(trees[i+1],19349663))>>>0;
    const shrub=seed%5===0;
    const scale=shrub?2.55+(seed%13)*.11:5.5+(seed%17)*.18;
    data.p.push(x,geo.roadTerrainAt(x,z)+.21,z);
    data.v.push(scale,(shrub?8:0)+(seed>>>8)%4,.35+(seed%19)*.009);
  }
  addGroveCell(group,groveMaterial,data,'住宅院落 · 沿街乔灌木');
}
