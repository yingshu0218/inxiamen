import { inRing } from '../scenery-mesh.js';

const registered=new WeakMap();

// Save the authoritative ground and overhead volumes once when the far
// silhouette is built. Detail upgrades redraw the facade without changing them.
export function campusCollisions(geo,obstacles) {
  const solids=[];
  function volume(ring,bottom,top) {
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    solids.push({ring,bottom,top,xmin:Math.min(...xs),xmax:Math.max(...xs),zmin:Math.min(...zs),zmax:Math.max(...zs)});
  }
  if(!registered.has(geo)){
    const prior=geo.resolveFreeCameraStep;
    geo.resolveFreeCameraStep=(from,to)=>{
      if(Math.min(from.y,to.y)<65 && Math.max(from.x,to.x)>-3710 && Math.min(from.x,to.x)<-3065 &&
         Math.max(from.z,to.z)>4115 && Math.min(from.z,to.z)<4965){
        const crosses=registered.get(geo).filter(b=>Math.max(from.x,to.x)>=b.xmin && Math.min(from.x,to.x)<=b.xmax &&
          Math.max(from.z,to.z)>=b.zmin && Math.min(from.z,to.z)<=b.zmax && Math.max(from.y,to.y)>=b.bottom-.15 &&
          Math.min(from.y,to.y)<=b.top+.15);
        const inside=(p,b)=>p.y>b.bottom-.15 && p.y<b.top+.15 && inRing(p.x,p.z,b.ring);
        const entering=crosses.filter(b=>!inside(from,b));
        if(entering.length){
          const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
          const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/.21));
          let previous={x:from.x,y:from.y,z:from.z};
          for(let i=1;i<=steps;i++){
            const t=i/steps,p={x:from.x+t*dx,y:from.y+t*dy,z:from.z+t*dz};
            if(entering.some(b=>inside(p,b)))return previous;
            previous=p;
          }
        }
      }
      return prior?.(from,to);
    };
  }
  registered.set(geo,solids);
  return {add(ring,top){obstacles.add(ring,top);volume(ring,-Infinity,top);},overhead:volume};
}
