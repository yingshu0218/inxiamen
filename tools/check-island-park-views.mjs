// Recreate normal free-camera aiming and test its frame against the loaded shoreline and terrain.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { PerspectiveCamera, Vector3 } from 'three';

const vite = await createServer({configFile:false,logLevel:'error',server:{
  ws:false,hmr:false,watch:null,middlewareMode:true,
},optimizeDeps:{noDiscovery:true}});
try {
  const { venueViews } = await vite.ssrLoadModule('/src/route.js');
  const { loadMainlandRoadGeography } = await vite.ssrLoadModule('/tools/mainland-road-geography.mjs');
  const geo = loadMainlandRoadGeography();
  const parks = venueViews.filter(v=>v.id.startsWith('island-park-base-'));
  for (const park of parks) assert(!geo.waterAt(park.x,park.z),park.id+' marker is on water');
  const station = parks.find(v=>v.id==='island-park-base-dailiao');
  const old = {x:1051.12,z:-6030.47,view:{x:905.331295,z:-5793.968323,y:384.377},fov:53,focusHeight:2};
  const water = geo.waterAt(old.x,old.z);
  assert(water,'Control marker is expected in the reservoir');

  function shorelineDistance(x,z) {
    return Math.min(...water.rings.flatMap(ring=>ring.map(([a,b],i)=>{
      const [c,d]=ring[(i+1)%ring.length], dx=c-a,dz=d-b;
      const lengthSquared=dx*dx+dz*dz;
      const t=lengthSquared ? Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/lengthSquared)) : 0;
      return Math.hypot(x-a-t*dx,z-b-t*dz);
    })));
  }
  const round = n=>Math.round(n*1000)/1000;
  const position = ({x,z})=>({x,z,water:!!geo.waterAt(x,z),shoreDistanceM:round(shorelineDistance(x,z))});
  const describe = s=>({target:position(s),view:position(s.view)});
  const before=describe(old), after=describe(station);
  assert(!after.target.water && !after.view.water);
  assert(after.target.shoreDistanceM>=10 && after.view.shoreDistanceM>=10);

  const targets = [];
  for (const aspect of [16/9, 9/16]) {
    const portrait = Math.max(0,Math.min(1,(.98-aspect)/.5));
    const ground = geo.heightAt(station.x,station.z);
    const eye = new Vector3(station.view.x,Math.max(ground+station.view.y,
      geo.heightAt(station.view.x,station.view.z)+2),station.view.z);
    const target = new Vector3(station.x,ground+station.focusHeight,station.z);
    const camera = new PerspectiveCamera(station.fov+portrait*station.portraitFovBoost,aspect,.5,800);
    camera.position.copy(eye);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const projected=target.clone().project(camera);
    assert(Math.abs(projected.x)<.01 && Math.abs(projected.y)<.01,'The viewpoint misses the park target');
    let directClearance=Infinity;
    const distance=eye.distanceTo(target);
    for(let i=0;i<=Math.ceil(distance);i++){
      const point=eye.clone().lerp(target,i/Math.ceil(distance));
      directClearance=Math.min(directClearance,point.y-geo.heightAt(point.x,point.z));
    }
    assert(directClearance>1,'Terrain obscures the park target');
    const hits={land:0,water:0,sky:0};
    for(let j=-10;j<=10;j++)for(let i=-16;i<=16;i++){
      const unit=new Vector3(i/16,j/10,.5).unproject(camera).sub(eye).normalize();
      let found=false;
      for(let s=1;s<=650;s++){
        const point=eye.clone().addScaledVector(unit,s);
        const lake=geo.waterAt(point.x,point.z);
        if(point.y>(lake?.h ?? geo.heightAt(point.x,point.z)))continue;
        hits[lake===water?'water':'land']++;
        found=true;
        break;
      }
      if(!found)hits.sky++;
    }
    assert(hits.land>0 && hits.water>0,'The frame needs both the park path and its reservoir');
    targets.push({aspect:round(aspect),eyeY:round(eye.y),targetY:round(target.y),
      centreRayClearanceM:round(directClearance),terrainProjectionGrid:[33,21],hits});
  }
  console.log(JSON.stringify({registeredParkTargetsDry:parks.length,before,after,targets},null,2));
}finally{
  await vite.close();
}
