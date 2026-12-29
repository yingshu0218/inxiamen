// Compare the actual terrain triangles and game height query, including
// the fallback mesh and the high-altitude index of the installed packet.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {openWorld} from './streaming-headless-world.mjs';
import grid from '../public/geo/xiamen-relief.json' with {type:'json'};
import survey from '../src/island-outcrops.json' with {type:'json'};
import {buildOutcrops} from '../src/island-outcrops.js';
import {hillField} from '../src/hill-light.js';
import {islandScenicViews} from '../src/island-scenic-views.js';
import {BufferGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, PerspectiveCamera} from 'three';

const {width:w,stepMetres:step,xmin,zmin}=grid;
const toCell=(x,z)=>Math.floor((z-zmin)/step)*w+Math.floor((x-xmin)/step);
const base=new Int16Array(Uint8Array.from(read('public/geo/'+grid.file)).buffer);

// A ridge running north to south must block rising sunlight on its
// western slope. The westward ray stays open even with a small grid.
const size=31,field=new Float32Array(size*size).fill(90);
for(let z=0;z<size;z++)field[z*size+17]=121;
const g=new BufferGeometry();
g.setAttribute('position',new Float32BufferAttribute([375,90,375,425,121,375,475,90,375],3));
hillField({width:size,height:size,xmin:0,zmin:0,stepMetres:25},field,()=>true)(g);
assert(g.attributes.hillEast.getX(0)>.6);
assert.equal(g.attributes.hillWest.getX(0),0);
assert(g.attributes.hillForm.getW(1)>.8);
assert(g.attributes.hillWest.getX(2)>.6);

function measure(geo,ridges,mode){
  const fans=new Uint8Array(ridges.length);
  let faces=0,maxError=0;
  for(const mesh of geo.group.children){
    if(mesh.name!=='厦门本岛山地与平原')continue;
    const {index,drawRange,attributes:{position:p,hillForm}}=mesh.geometry;
    const end=drawRange.start+Math.min(drawRange.count,index.count);
    for(let i=drawRange.start;i<end;i+=3){
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      const mid=ids.find(k=>Math.abs(p.getX(k)%step)===step/2 && Math.abs(p.getZ(k)%step)===step/2);
      if(mid===undefined)continue;
      const t=toCell(p.getX(mid),p.getZ(mid));
      assert(ridges[t] && hillForm?.getX(mid)>0);
      assert(Math.abs(p.getY(mid)-.05*(base[t+1]+base[t+w]+ridges[t]))<.00005);
      fans[t]++;
      const centroid=axis=>ids.reduce((sum,k)=>sum+p[axis](k),0)/3;
      const x=centroid('getX'),z=centroid('getZ'),y=centroid('getY');
      maxError=Math.max(maxError,Math.abs(geo.heightAt(x,z)-y),
        Math.abs(geo.roadTerrainAt(x,z)-y),Math.abs(geo.islandSurfaceHeightAt(x,z)-y));
      assert(!geo.waterAt(x,z));
      faces++;
    }
  }
  for(const [t,value] of ridges.entries())if(value)assert.equal(fans[t],4);
  assert.equal(faces,4*16641);
  assert(maxError<.00005);
  console.log(mode,{faces,maxError});
}

for(const packed of [true,false]){
  const world=await openWorld(process.cwd(),false,{packed});
  try {
    const {geo,load}=world;
    const {ridgeFile,readRidgeCells}=await load('src/geography.js');
    const data=read('public/geo/'+ridgeFile);
    assert(ridgeFile.includes(createHash('sha256').update(data).digest('hex').slice(0,12)));
    const ridges=readRidgeCells(grid,Uint8Array.from(data).buffer);
    assert.throws(()=>readRidgeCells(grid,new Uint32Array([0]).buffer));
    measure(geo,ridges,packed?'packed':'fallback');
    if(!packed)continue;
    const camera=new PerspectiveCamera(55,16/9,.5,82000);
    camera.position.y=5000;
    geo.selectTerrain(camera,1080,true);
    assert(geo.terrainStats().distant);
    measure(geo,ridges,'distant');
    const views=islandScenicViews.filter(v=>v.aliases?.includes('岛内山地'));
    assert.equal(views.length,4);
    for(const v of views)for(const {x,y,z} of [v.view,v.portraitView])
      assert(y>geo.heightAt(x,z)+50);
    const group=new Group(),material=new MeshBasicMaterial();
    const {ObstacleIndex}=await load('src/scenery-mesh.js');
    const index=new ObstacleIndex();
    const rockGap=buildOutcrops(group,geo,material,index);
    assert.equal(group.children.length,survey.length);
    let faces=0;
    for(const {geometry} of group.children){
      const {position:p}=geometry.attributes;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const h=geo.heightAt(x,z);
        assert(h>45 && y>h-3 && y<h+15);
      }
      faces+=geometry.index.count/3;
    }
    const ledges=survey.flat();
    assert.equal(ledges.length,127);
    for(const [x,z] of ledges)assert(rockGap(x,z));
    for(const [x,z] of ledges)assert(index.heightAt(x,z)>geo.heightAt(x,z));
    console.log('granite',{sites:survey.length,patches:ledges.length,faces});
  }finally{await world.close();}
}
