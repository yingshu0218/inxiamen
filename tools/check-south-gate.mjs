import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,load,scenery,three:T}=world;
try{
  const {pavementHeightAt}=await load('src/road-pavement.js');
  const {southGate}=await load('src/sports/south-gate.js');
  const {MeshBatch,inRing}=await load('src/scenery-mesh.js');
  const {fieldLevel,renderSportsSite}=await load('src/sports/geometry.js');
  const {venueViews}=await load('src/route.js');
  const view=venueViews.find(v=>v.id==='sport-city-center-skating');
  const report={view,levels:[],parts:[]};
  const rays=[];
  for(const [i,part] of southGate.entries()){
    const ring=part.corners,level=fieldLevel(geo,ring);
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    const v={kind:part.kind,level,probes:0,water:0,road:0,obstacle:0,other:0,lowest:Infinity,highest:-Infinity};
    report.parts.push(v);
    for(let x=Math.min(...xs)+.11;x<Math.max(...xs);x+=.5)for(let z=Math.min(...zs)+.11;z<Math.max(...zs);z+=.5){
      if(!inRing(x,z,ring))continue;
      v.probes++;
      if(geo.waterAt(x,z))v.water++;
      if(pavementHeightAt(geo,x,z,geo.roadTerrainAt(x,z))!==null)v.road++;
      const h=scenery.obstacleHeight(x,z);
      if(h>level+1)v.obstacle++;
      if(southGate.some((b,j)=>i!==j && inRing(x,z,b.corners)))v.other++;
      v.lowest=Math.min(v.lowest,h);v.highest=Math.max(v.highest,h);
      if(part.kind==='hall')rays.push([x,z,h]);
    }
  }
  if(view){
    for(const tier of [0,1,2]){
      const group=new T.Group(),batch=new MeshBatch();
      batch.landmarkTier=tier;
      let colliders=0;
      renderSportsSite(batch,geo,{parts:southGate},{add(){colliders++;}});
      const mesh=batch.finish(group,new T.MeshBasicMaterial(),'south-gate');
      const v={tier,colliders,triangles:mesh.geometry.index.count/3,holes:0,maxUnder:0,maxOver:0};
      report.levels.push(v);
      for(const [x,z,height] of rays){
        const hits=new T.Raycaster(new T.Vector3(x,90,z),new T.Vector3(0,-1,0)).intersectObject(mesh,false);
        if(!hits.length){v.holes++;continue;}
        v.maxUnder=Math.max(v.maxUnder,hits[0].point.y-height);
        v.maxOver=Math.max(v.maxOver,height-hits[0].point.y);
      }
    }
    for(const c of [view.view,view.portraitView])
      assert(c.y+geo.heightAt(view.x,view.z)>scenery.obstacleHeight(c.x,c.z)+5);
  }
  console.log(JSON.stringify(report,null,2));
  if(!process.argv.includes('--before')){
    assert(view && view.locationNote);
    assert(report.parts.every(r=>!r.other && !r.road && !r.water && r.obstacle===(r.kind==='hall'?r.probes:0)));
    assert(report.levels.every(r=>!r.holes && r.maxUnder<.08 && r.maxOver<1.6 && (r.tier?!r.colliders:r.colliders>0)));
  }
}finally{await world.close();}
