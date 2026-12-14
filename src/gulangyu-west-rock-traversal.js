// Occupied space at camera height, measured against the actual rendered cliff.
// Keep a little viewing distance around the eye, including its near plane.
const eyeRadius=.28, forwardRoom=2.12;
const distanceSq=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return (x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2;
};

function cliffFaces(batch,first,end) {
  const faces=[], pos=batch.positions, ix=batch.indices;
  for(let i=first;i<ix.length;i+=3){
    const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2];
    const x0=Math.min(pos[a],pos[b],pos[c]), x1=Math.max(pos[a],pos[b],pos[c]);
    const z0=Math.min(pos[a+2],pos[b+2],pos[c+2]), z1=Math.max(pos[a+2],pos[b+2],pos[c+2]);
    if(x1<end[0]-6||x0>end[0]+6||z1<end[1]-6||z0>end[1]+6)continue;
    const points=[a,b,c].map(k=>pos.slice(k,k+3));
    const ys=points.map(p=>p[1]);
    faces.push({points,y0:Math.min(...ys),y1:Math.max(...ys),x0,x1,z0,z1});
  }
  return faces;
}

function cliffDistance(x,y,z,faces) {
  let nearest=eyeRadius*eyeRadius;
  for(const {points,y0,y1,x0,x1,z0,z1} of faces){
    if(y<y0||y>=y1||x<x0-eyeRadius||x>x1+eyeRadius||z<z0-eyeRadius||z>z1+eyeRadius)continue;
    const span=[];
    for(let i=0;i<3;i++){
      const a=points[i],b=points[(i+1)%3];
      if((a[1]>y)===(b[1]>y))continue;
      const t=(y-a[1])/(b[1]-a[1]);
      span.push([a[0]+t*(b[0]-a[0]),a[2]+t*(b[2]-a[2])]);
    }
    if(span.length===2)nearest=Math.min(nearest,distanceSq(x,z,span[0],span[1]));
  }
  return Math.sqrt(nearest);
}

export function westStairTraversal(_geo,batch,first,{start,end,rows,stations,toe,arm}) {
  const faces=cliffFaces(batch,first,end);
  const last=stations.at(-1), maxClearance=2;
  const ceiling=Math.max(...rows.flatMap(row=>row.levels))+maxClearance;
  const minX=Math.min(start[0],end[0])-arm.width, maxX=Math.max(start[0],end[0])+arm.width;
  const minZ=Math.min(start[1],end[1])-arm.width, maxZ=Math.max(start[1],end[1])+arm.width;
  const station=(x,z)=>(x-start[0])*arm.ux+(z-start[1])*arm.uz;
  const offset=(x,z)=>(z-start[1])*arm.ux-(x-start[0])*arm.uz;
  // Read the same section edges the street mesh draws, including the taper.
  const sections=rows.map((row,i)=>({
    start:i?stations[i-1]:toe,end:stations[i],levels:row.levels,
    left0:offset(...row.edge[0]),left1:offset(...row.next[0]),right:offset(...row.edge[1]),
  }));
  function tread(s,n){
    const row=sections.find(row=>s>=row.start && s<=row.end);
    if(!row)return;
    const t=(s-row.start)/(row.end-row.start),left=row.left0+(row.left1-row.left0)*t;
    if(n<left || n>row.right)return;
    const [a,b]=row.levels;
    return a+(b-a)*(n-left)/(row.right-left);
  }

  return function moveOnStairs(from,to){
    if(from.y!==to.y || from.y>ceiling || Math.max(from.x,to.x)<minX || Math.min(from.x,to.x)>maxX ||
      Math.max(from.z,to.z)<minZ || Math.min(from.z,to.z)>maxZ)return null;
    const dx=to.x-from.x,dz=to.z-from.z;
    const along=dx*arm.ux+dz*arm.uz, across=dz*arm.ux-dx*arm.uz;
    if(along<=2*Math.abs(across))return null;
    const s0=station(from.x,from.z),n0=offset(from.x,from.z);
    const first=Math.max(s0,toe),finish=Math.min(s0+along,last);
    if(finish<=first)return null;
    const sideAt=s=>n0+(s-s0)*across/along;
    // A lateral entry or a course leaving through a side remains a free flyby.
    // Test the whole uphill sightline so this decision is independent of FPS.
    let previousFloor=tread(first,sideAt(first));
    if(previousFloor===undefined)return null;
    for(const row of sections){
      if(row.end<=first)continue;
      const side=sideAt(row.end);
      if(side<row.left1 || side>row.right)return null;
    }

    const entry=(first-s0)/along;
    let x=from.x+dx*entry,z=from.z+dz*entry,y=from.y,followed=false;
    const distance=Math.hypot(dx,dz)*(finish-first)/along;
    const count=Math.ceil(distance/.16);
    for(let i=1;i<=count;i++){
      const s=i===count?finish:first+(finish-first)*i/count;
      const tx=from.x+dx*(s-s0)/along,tz=from.z+dz*(s-s0)/along;
      const floor=tread(s,sideAt(s));
      if(floor===undefined)return null;
      const clearance=y-floor;
      if(clearance>=-.18 && clearance<=maxClearance){
        // Keep the low eye above the rising stone. Higher passes and
        // positions below the masonry use ordinary free-camera movement.
        const ny=Math.max(y,floor+Math.max(.45,Math.min(1.5,y-previousFloor)));
        const room=(px,pz)=>Math.min(cliffDistance(px,ny,pz,faces),
          cliffDistance(px+arm.ux*forwardRoom,ny,pz+arm.uz*forwardRoom,faces));
        if(s>last-4 && room(tx,tz)<room(x,z)-1e-6)return {x,y,z};
        y=ny;followed=true;
      }
      x=tx;z=tz;previousFloor=floor;
    }
    // Returning null leaves the original single-step terrain and camera
    // controls intact, including their handling of a large frame delta.
    return followed && s0+along<=last?{x,y,z}:null;
  };
}
