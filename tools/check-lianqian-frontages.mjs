import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { PerspectiveCamera, Vector3 } from 'three';

const file = p => readFile(new URL('../'+p,import.meta.url));
const json = async p => JSON.parse(await file(p));
const buffer = b => b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
const survey = await json('src/lianqian-survey.json');
const ruijing = await json('src/ruijing-survey.json');
const server = await createServer({
  configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,hmr:false,watch:null},
});
try {
  const [city,model,terrain,mesh,route,views,residential,courts] = await Promise.all(
    ['city-layout','lianqian-frontages','geography','scenery-mesh','route','lianqian-views',
      'residential-blocks','residential-courts'].map(name => server.ssrLoadModule('/src/'+name+'.js')));
  const [relief,elevations,layout,islands,plans] = await Promise.all([
    json('public/geo/xiamen-relief.json'), file('public/geo/xiamen-relief.bin'), file('public/geo/city-layout.bin'),
    json('public/geo/islands.json'), json('public/geo/residential-blocks.json'),
  ]);
  const heightAt=terrain.elevationField(relief,new Int16Array(buffer(elevations)),relief.metresPerUnit);
  const native=city.decodeCityLayout(buffer(layout));
  const active=courts.applyResidentialCourts(residential.applyResidentialBlocks(
    courts.deduplicateResidentialFootprints(native,islands.xiamen),plans.blocks));
  const keys=rows=>Array.from(rows).map(b=>model.lianqianFootprintPieces(b)).filter(Boolean);
  const matched=keys(native), live=keys(active);
  const nativeKeys=new Set(native.map(b=>JSON.stringify(b.rings)));
  const ruijingNative=ruijing.retire.filter(b=>nativeKeys.has(JSON.stringify(b.rings)));
  assert.equal(matched.length,survey.road.retire.length+survey.hq.retire.length+ruijingNative.length);
  const checks={nativeMatches:matched.length,afterResidential:live.length,preservedPieces:live.flat().length,sites:{},views:{}};
  for (const [name,build] of [['road',model.buildLianqianFrontages],['hq',model.buildXiamenairHQ]]) {
    const batch=new mesh.MeshBatch(), index=new mesh.ObstacleIndex();
    build(batch,{heightAt},new mesh.LampBatch(),index);
    assert(batch.positions.every(Number.isFinite) && batch.uvs.every(Number.isFinite));
    assert(batch.indices.length && batch.indices.every(i=>i>=0 && i<batch.positions.length/3));
    checks.sites[name]={triangles:batch.indices.length/3,volumes:survey[name].buildings.length};
    if(name==='road') {
      assert.equal(index.heightAt(-640,-180),0);
      assert.equal(index.heightAt(425,42),0);
      const mainWing=survey.road.buildings[0];
      const levels=mainWing.rings[0].map(p=>heightAt(...p)).sort((a,b)=>a-b);
      const roof=levels[levels.length>>1]+mainWing.height;
      assert(Math.abs(index.heightAt(-789,-180)-roof-3.62)<.01);
      assert(Math.abs(index.heightAt(-661,-23)-roof-4.02)<.01);
      assert(index.heightAt(-763,-66)<roof-5);
    } else {
      for (const [i,[x,z]] of [[5499.5,-3560.3],[5614,-3591]].entries()) {
        const height=index.heightAt(x,z)-heightAt(x,z);
        assert(Math.abs(height-[185,140][i])<4);
      }
    }
  }
  // West, middle and east road controls, followed by the two distinct HQ towers and podium.
  const anchors={
    'lianqian-west':[[-1149,172,199],[-830,56,160],[-660,22,-170]],
    'mingfa-plaza':[[-763,26,-66],[-643,17,-165],[-785,36,-187],[-673,32,-23],[-684,39,43],[-647,39,100]],
    'mingfa-plaza-top':[[-763,26,-66],[-643,17,-165],[-785,36,-187],[-673,32,-23],[-486,28,-133],[-647,39,100]],
    'lianqian-school':[[-120,78,-60],[425,19,38],[489,80,50]],
    'lianqian-east':[[2259,40,69],[1946,60,-6],[1550,112,64]],
    'xiamenair-hq':[[5500,198,-3560],[5614,154,-3591],[5564,38,-3572]],
  };
  for(const view of views.lianqianViews) {
    assert.equal([...route.tourStops,...route.venueViews].filter(s=>s.id===view.id).length,1);
    const maxOffset=[];
    for (const aspect of [16/9,9/16]) {
      const portrait=Math.max(0,Math.min(1,(.98-aspect)/.5));
      const camera=new PerspectiveCamera(view.fov+portrait*(view.portraitFovBoost??14),aspect,.1,22000);
      camera.position.copy(view.view).lerp(view.portraitView,portrait);
      camera.lookAt(view.x,view.focusHeight,view.z);
      camera.updateMatrixWorld();
      assert(camera.position.y>heightAt(camera.position.x,camera.position.z)+90);
      const points=anchors[view.id].map(p=>new Vector3(...p).project(camera));
      assert(points.every(p=>p.z>0 && p.z<1 && Math.max(Math.abs(p.x),Math.abs(p.y))<.99));
      maxOffset.push(+Math.max(...points.map(p=>Math.max(Math.abs(p.x),Math.abs(p.y)))).toFixed(3));
    }
    checks.views[view.id]={landscapeAndPortraitMaxNDC:maxOffset};
  }
  console.log(JSON.stringify(checks,null,2));
} finally {
  await server.close();
}
