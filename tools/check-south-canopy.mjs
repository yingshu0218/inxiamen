import assert from 'node:assert/strict';
import {openWorld} from './streaming-headless-world.mjs';
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,load,scenery,three:T}=world;
try{
  const {pavementHeightAt}=await load('src/road-pavement.js');
  const {southGate}=await load('src/sports/south-gate.js');
  const trees=[];
  const eyes=[[-2303,16,-776,.84,-.49,54],[-2253,geo.heightAt(-2295.9,-799.1)+36,-773,.967,-.50,49]];
  for(const [i,p]of eyes.entries()){
    const [x,y,z,heading,tilt,fov]=p;
    const c=new T.PerspectiveCamera(fov,960/540,.3,82000);
    c.position.set(x,y,z);c.rotation.set(tilt,-heading,0,'YXZ');
    if(i===1)c.lookAt(-2295.9,geo.heightAt(-2295.9,-799.1)+4.5,-799.1);
    c.updateMatrixWorld();eyes[i]=c;
  }
  function clearance(x,z){
    let gap=Infinity;
    for(const part of southGate.filter(p=>p.kind==='hall')){
      const r=part.corners;
      for(let i=0;i<4;i++){
        const [u,v]=r[i], [a,b]=r[(i+1)%4];
        const d=new T.Line3(new T.Vector3(u,0,v),new T.Vector3(a,0,b));
        const c=new T.Vector3(x,0,z);
        gap=Math.min(gap,d.closestPointToPoint(c,true,new T.Vector3()).distanceTo(c));
      }
    }
    return gap;
  }
  scenery.group.traverse(o=>{
    const loc=o.geometry?.attributes.treeCenter,form=o.geometry?.attributes.form;
    if(!loc || !form)return;
    for(let i=0;i<loc.count;i++){
      const x=loc.getX(i),z=loc.getZ(i);
      if(Math.abs(x+2295.9)>23 || Math.abs(z+799.1)>26)continue;
      const y=loc.getY(i),h=form.getX(i),species=form.getY(i);
      // Bound the entire textured card for every roll, tilt and bearing.
      const width=h*(.97+.19*((species*.373)%1)+(species>=3.5?.22:0)+(species>=7.5?.16:0));
      const radius=Math.hypot(width*.5,h*1.04*.60);
      const envelope=clearance(x,z);
      const projections=eyes.map(c=>{
        const pt=new T.Vector3(x,y+.42*h,z).project(c);
        return [(pt.x+1)*480,(1-pt.y)*270];
      });
      trees.push({x,y,z,h,species,radius,envelope,free:envelope-radius,projections,
        road:pavementHeightAt(geo,x,z,geo.roadTerrainAt(x,z)),roof:scenery.obstacleHeight(x,z)});
    }
  });
  console.log(JSON.stringify(trees,null,2));
  if(!process.argv.includes('--before')){
    assert(trees.some(t=>t.x===-2284 && t.z===-775));
    const tree=trees.find(t=>t.h===7.25 && t.species===2 && Math.abs(t.x+2285)<4);
    assert(tree && tree.free>.35 && tree.road===null && !tree.roof);
    assert(trees.every(t=>t.free>=0));
  }
}finally{await world.close();}
