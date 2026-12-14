import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';
import school from '../src/ordinary-surveys/xm-028-yunding.json' with {type:'json'};
const world=await openWorld(process.cwd(),true,{packed:true});
const {load,geo,scenery,three:T}=world;
try{
  const {pavementHeightAt}=await load('src/road-pavement.js');
  const {venueViews}=await load('src/route.js');
  const out={probes:0,buildings:[],views:[]};
  for(const body of school.buildings){
    const [[w,n],,[e,s]]=body.rings[0];
    const row={id:body.id,min:Infinity,max:0,road:0,water:0,probes:0};
    for(let x=w+.08;x<e;x+=.5)for(let z=n+.08;z<s;z+=.5){
      const base=geo.heightAt(x,z),h=scenery.obstacleHeight(x,z)-base;
      row.min=Math.min(row.min,h);
      row.max=Math.max(row.max,h);
      row.probes++;out.probes++;
      if(geo.waterAt(x,z))row.water++;
      if(pavementHeightAt(geo,x,z,geo.roadTerrainAt(x,z))!==null)row.road++;
    }
    out.buildings.push(row);
  }
  for(const id of ['island-park-location-yunduan','yunding-campus-west']){
    const matches=venueViews.filter(v=>v.id===id);
    assert.equal(matches.length,1);
    const v=matches[0];
    for(const [w,h] of [[960,540],[390,844]]){
      const t=T.MathUtils.clamp((.98-w/h)/.5,0,1);
      const c=new T.PerspectiveCamera(v.fov+t*v.portraitFovBoost,w/h,.3,82000);
      const base=geo.heightAt(v.x,v.z),eye=p=>new T.Vector3(p.x,base+p.y,p.z);
      c.position.copy(eye(v.view)).lerp(eye(v.portraitView??v.view),t);
      c.lookAt(v.x,base+v.focusHeight,v.z);
      c.updateMatrixWorld();
      const {x,y,z}=c.position,clearance=y-Math.max(scenery.obstacleHeight(x,z),geo.heightAt(x,z));
      let span=0;
      if(id==='yunding-campus-west'){
        for(const b of school.buildings)for(const [x,z] of b.rings[0]){
          const p=new T.Vector3(x,geo.heightAt(x,z)+b.height,z).project(c);
          span=Math.max(span,Math.abs(p.x),Math.abs(p.y));
        }
      }
      out.views.push({id,w,clearance,span,note:v.locationNote,eye:c.position.toArray()});
    }
  }
  console.log(JSON.stringify(out,null,2));
  assert(out.views.every(r=>r.clearance>20 && r.note?.includes('待核') && r.span<.94));
  assert(out.buildings.every(r=>r.min>5 && !r.road && !r.water));
}finally{await world.close();}
