import {inRing,litSurface} from '../../scenery-mesh.js';
import {measuredPath,ribbon} from '../../measured-path.js';
import {trailProfile} from '../linhai/scenery.js';
import {lawnLinks,shangliLawns} from './shangli-layout.js';

export function buildShangliShore(batch,geo){
  const turf=(x,z)=>Math.max(58.22,geo.roadTerrainAt(x,z)+.12);
  const turfTones=['#75895a','#788c5c','#7d8f60','#7a8c5c'];
  // Small terrain-conforming triangles and dry-bank tests preserve the bays
  // of the existing reservoir water mesh.
  for(const ring of shangliLawns){
    const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    for(let x=Math.min(...xs);x<Math.max(...xs);x+=2.5)
      for(let z=Math.min(...zs);z<Math.max(...zs);z+=2.5){
        const a=[x,z],b=[x+2.5,z],c=[x+2.5,z+2.5],d=[x,z+2.5];
        const tone=turfTones[Math.abs(Math.round(x*2+z*3))%4];
        for(const tri of [[a,b,c],[a,c,d]]){
          if(!tri.every(p=>inRing(...p,ring)&&!geo.waterAt(...p)))continue;
          batch.top(tri.map(([px,pz])=>[px,turf(px,pz),pz]),tone);
        }
      }
  }
  const rows=trailProfile(geo).filter(w=>w.kind==='park').flatMap(w=>w.rows);
  for(const {from,points,width} of lawnLinks){
    const start=rows.find(r=>Math.hypot(r.x-from[0],r.z-from[1])<.03);
    if(!start)throw new Error('未接到上李园路 '+from);
    const path=measuredPath(points);
    ribbon(batch,path.sections(1.25),-width/2,width/2,(x,z,s)=>{
      const terrain=geo.roadTerrainAt(x,z)+.27,t=Math.min(1,s/5);
      return start.y+(terrain-start.y)*t;
    },'#bcb099',litSurface.graniteMall);
  }
  // Narrow, intermittent exposed stone along the existing dry side of the tip.
  const bank=[[-132,3874],[-115,3881],[-101,3902],[-84,3914],[-62,3927],[-50,3942],
    [-36,3958],[-20,3971],[14,3979],[34,3980],[47,3988]];
  const path=measuredPath(bank),sections=path.sections(2.5);
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],b=sections[i];
    if(i%6===0||geo.waterAt(a.x,a.z)||geo.waterAt(b.x,b.z))continue;
    ribbon(batch,[a,b],-.55,.55,(x,z)=>Math.max(58.12,geo.roadTerrainAt(x,z)+.22),'#898877',litSurface.graniteFacing);
  }
}
