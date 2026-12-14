import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Mesh,MeshStandardMaterial,ShapeUtils,Vector2} from 'three';
import {signedArea} from '../src/scenery-mesh.js';

const nextTask=()=>Promise.resolve();
function reader(bytes){
  let i=0;
  function uint(){
    let n=0,shift=0;
    for(;;){
      if(i>=bytes.length || shift>28)throw Error('建筑轮廓格式损坏');
      const b=bytes[i++];n|=(b&127)<<shift;
      if(b<128)return n;
      shift+=7;
    }
  }
  return {uint,sint(){const n=uint();return (n>>>1)^-(n&1);},get done(){return i===bytes.length;}};
}

// Three vertices per outline corner preserve the distinct roof and wall colour.
// The flat material gets face normals from derivatives. There are no facade UV,
// per-facade seed or normal buffers at this distance.
function addFarVolume(batch,rings,floor,top,wall,roof){
  const roofVertices=[],contours=[];
  for(const [r,raw] of rings.entries()){
    const ring=(signedArea(raw)>0)===(r===0)?raw:raw.toReversed();
    const contour=[],first=batch.positions.length/3;
    for(const [x,z] of ring){
      roofVertices.push(batch.positions.length/3+2);
      const px=Math.fround(x),pz=Math.fround(z);
      batch.positions.push(px,floor,pz,px,top,pz,px,top,pz);
      batch.colors.push(...wall,...wall,...roof);
      contour.push([px,pz]);
    }
    for(let i=0;i<ring.length;i++){
      const a=first+3*i,b=first+3*((i+1)%ring.length);
      batch.indices.push(a,a+1,b+1,a,b+1,b);
    }
    contours.push(contour);
  }
  function roofFace(a,b,c) {
    // Use the final Float32 coordinates, including narrow edges on cut parcels.
    // Degenerate roof slivers have no area in the GPU buffer.
    const ia=roofVertices[a],ib=roofVertices[b],ic=roofVertices[c],p=batch.positions;
    const cross=(p[ib*3+2]-p[ia*3+2])*(p[ic*3]-p[ia*3])-
      (p[ib*3]-p[ia*3])*(p[ic*3+2]-p[ia*3+2]);
    if(cross>0)batch.indices.push(ia,ib,ic);
    else if(cross<0)batch.indices.push(ic,ib,ia);
  }
  const ring=contours[0];
  const convex=contours.length===1 && ring.every((a,i)=>{
    const b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length];
    return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>=0;
  });
  if(convex){for(let i=1;i<ring.length-1;i++)roofFace(0,i,i+1);}
  else {
    const loops=contours.map(r=>r.map(([x,z])=>new Vector2(x,z)));
    for(const triangle of ShapeUtils.triangulateShape(loops[0],loops.slice(1)))roofFace(...triangle);
  }
}

export async function bakeSkyline(context,base){
  const {manifest,bytes}=base;
  const data=reader(bytes),regions=new Map(),ranges=new Map();
  if(manifest.version!==2 || data.uint()!==2 || data.uint()!==manifest.tiles.length)throw Error('建筑远景版本不兼容');
  const material=new MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.76,metalness:.08});
  material.name='街区远景屋顶与墙面';
  let start=performance.now(),farBodies=0,collisionShapes=0,farTriangles=0;
  async function yieldIfDue(){
    if(performance.now()-start>6){await nextTask();start=performance.now();}
  }
  function finishRegion(id,batch){
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new BufferAttribute(Float32Array.from(batch.positions),3));
    geometry.setAttribute('color',new BufferAttribute(Uint8Array.from(batch.colors),3,true));
    geometry.setIndex(batch.indices);
    geometry.index.setUsage(DynamicDrawUsage);
    geometry.computeBoundingSphere();
    farTriangles+=geometry.index.count/3;

    batch.geometry=geometry;
    delete batch.positions;delete batch.colors;delete batch.indices;
    const mesh=new Mesh(geometry,material);
    mesh.name='厦门街区天际线 '+id;
    context.group.add(mesh);
  }
  const left=new Map();
  const regionId=([gx,gz])=>Math.floor(gx/3)+','+Math.floor(gz/3);
  for(const tile of manifest.tiles){
    const id=regionId(tile.grid);
    left.set(id,(left.get(id)??0)+1);
  }
  for(const tile of manifest.tiles){
    const [gx,gz]=tile.grid,region=regionId(tile.grid);
    let batch=regions.get(region);
    if(!batch){batch={positions:[],colors:[],indices:[],tiles:[],dirty:false};regions.set(region,batch);}
    const rings=[];
    for(let i=data.uint();i>0;i--){
      const meta=data.uint(),step=meta%2?500:1;
      let x=gx*manifest.cellMeters*1000,z=gz*manifest.cellMeters*1000;
      const ring=[];
      for(let n=meta>>1;n>0;n--){x+=data.sint()*step;z+=data.sint()*step;ring.push([x/1000,z/1000]);}
      rings.push(ring);
    }
    const refs=()=>Array.from({length:data.uint()},()=>rings[data.uint()]);
    for(let n=data.uint();n>0;n--){
      const [outer,...holes]=refs();
      context.obstacles.add(outer,data.sint()/10000,holes);
      collisionShapes++;
    }
    const from=batch.indices.length,firstBody=farBodies,levels=[];
    for(let n=data.uint();n>0;n--){
      const outlines=refs(),floor=data.sint()*.01,top=data.sint()*.01;
      addFarVolume(batch,outlines,floor,top,manifest.colors[data.uint()],manifest.colors[data.uint()]);
      levels.push(floor,top);
      farBodies++;
      if(n%32===0 && performance.now()-start>6)await yieldIfDue();
    }
    const range={batch,from,end:batch.indices.length,bodies:farBodies-firstBody,visible:true};
    tile.floorAndRoof=Float32Array.from(levels);
    batch.tiles.push(range);ranges.set(tile.id,range);
    left.set(region,left.get(region)-1);
    if(!left.get(region))finishRegion(region,batch);
    await yieldIfDue();
  }
  if(!data.done)throw Error('城市轮廓未完整解码');
  return {regions,ranges,farBodies,collisionShapes,farTriangles};
}
