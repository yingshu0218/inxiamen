import links from './island-links.json' with {type:'json'};
import {MeshBatch, litSurface, mix} from '../scenery-mesh.js';

// Measured crossfalls on the target walks, metres of rise per metre.
const bank = new Map([
  ['0,5/15/1',-.39], ['0,4/5/1',-.245], ['-1,3/9/3',-.07], ['3,-4/1/32',.13],
]);

// One permanent seam between a clipped ordinary street and its replacement.
// Rows identify tile / source row / station, use the ordinary street classes,
// and store width at both ends and [east, south, deck]. A null deck follows
// the actual display terrain. These are visual surfaces only.
function tangent(a,b) {
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  return [dx/length,dz/length,length];
}

export function islandLinkFaces(geo,emit) {
  for(const [id,kind,start,end,line] of links){
    const uvWidth=[1.6,3.6,5.4][kind+1];
    // Give the three touching surfaces at the garden junctions distinct
    // depths. Only the western entry meets a lower, sloping driveway.
    const garden=id.startsWith('山麓/')?Number(id.slice(3)):0;
    const gardenLift=!garden?0: garden===7?.086:[2,3,4,12].includes(garden)?.058:.029;
    const dirs=line.slice(1).map((p,i)=>tangent(line[i],p));
    const total=dirs.reduce((s,d)=>s+d[2],0);
    const normals=line.map((_,i)=>{
      const [a,b]=dirs[Math.max(0,i-1)], [c,d]=dirs[Math.min(dirs.length-1,i)];
      const m=Math.max(.7,1.+a*c+b*d);
      return [-(b+d)/m,(a+c)/m];
    });
    let offset=0;
    for(let i=0;i<dirs.length;i++){
      const [x,z,h]=line[i], [u,v,k]=line[i+1], length=dirs[i][2];
      const grade=h!=null && k!=null;
      const steps=grade && kind<0 && Math.abs(h-k)>.20*length;
      const count=steps ? 1+Math.ceil(Math.abs(h-k)/.158) : Math.ceil(length/1.15);
      function section(j,tread){
        const t=j/count, s=offset+t*length;
        const width=mix(start,end,s/total);
        const level=grade?mix(h,k,steps?tread/(count-1):t):0;
        return [-.5,.5].map(side=>{
          const a=mix(x,u,t)+width*side*mix(normals[i][0],normals[i+1][0],t);
          const b=mix(z,v,t)+width*side*mix(normals[i][1],normals[i+1][1],t);
          const ground=geo.roadTerrainAt(a,b);
          // Maintain clearance over a convex section, but do not let a
          // steep, narrow shore DEM trough pull the link down to the tide.
          // Carry the crossfall of the ordinary pavement through the
          // entry. Ease into the hand-built walk over the final metres.
          const edge=level+side*width*(bank.get(id)??0)*Math.max(0,2.*t-1.);
          const distance=t*length;
          const blend=steps ? 1 : id==='0,5/15/1' ? Math.max(0,(distance-length+5)/5)
            : Math.min(1,distance/Math.min(3,length*.48));
          const entry=ground+.39;
          const deck=grade ? mix(entry,Math.max(ground+.20,edge+.018),blend) : entry;
          // Offset the joining lip where both road meshes share a
          // surveyed station, avoiding a depth tie within the junction.
          const lip=id==='东部/2' ? Math.min(1,s/1.4) :
            id==='东部/3' ? Math.max(0,1.-Math.max(0,s-4.)*.25) : 0;
          const apron=garden===1?.144*Math.max(0,1.-s/6.):0;
          return [a,deck+.034*lip+gardenLift-apron,b];
        });
      }
      let last;
      for(let j=0;j<count;j++){
        const left=section(j,j),right=section(j+1,j);
        const quad=[...left,right[1],right[0]];
        const a=offset+j*length/count,b=offset+(j+1)*length/count;
        const uv=[[0,a],[uvWidth,a],[uvWidth,b],[0,b]];
        const rise=last && steps ? [...last,left[1],left[0]] : null;
        emit(id,quad,kind,uv,rise);
        last=right;
      }
      offset+=length;
    }
  }
}

export function addIslandLinks(group,geo,material,occupy) {
  const batch=new MeshBatch();
  islandLinkFaces(geo,(_,quad,kind,uv,rise)=>{
    batch.top(quad,['#a2957d','#787a71','#777d73'][kind+1],litSurface.sideLane,kind+1,uv);
    if(rise)batch.face(rise,'#877965');
    occupy(quad);
  });
  const mesh=batch.finish(group,material,'岛内支巷 · 路口与步道接坡');
  mesh.receiveShadow=true;
}
