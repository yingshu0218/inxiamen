import {prism} from '../scenery-mesh.js';

export function beam(batch,a,b,width,lo,hi,top,wall='#696961'){
  const dx=b[0]-a[0], dz=b[1]-a[1], w=width*.5/Math.hypot(dx,dz);
  const side=([x,z],sign)=>[x-sign*dz*w,z+sign*dx*w];
  prism(batch,[side(a,1),side(a,-1),side(b,-1),side(b,1)],lo,hi,wall,top);
}

// The low piers meet the higher quay via narrow sloping gangways.
export function gangway(batch,a,b,width,lo,hi){
  const dx=b[0]-a[0], dz=b[1]-a[1], w=width*.5/Math.hypot(dx,dz);
  const edge=([x,z],y,k)=>[x-k*dz*w,y,z+k*dx*w];
  const p=[edge(a,lo,-1),edge(a,lo,1),edge(b,hi,1),edge(b,hi,-1)];
  batch.top(p,'#b59b7b');
  for(let j=0;j<4;j++){
    const v=p[j],q=p[(j+1)%4];
    batch.face([v,q,[q[0],q[1]-.34,q[2]],[v[0],v[1]-.34,v[2]]],'#726f67');
  }
}

// Small moored craft give scale to the slips. Occupancy, colours and
// superstructures are illustrative. None belong to the moving vessel routes.
export function cruiser(batch,obstacles,x,z,dx,dz,len,i){
  const w=len*.147;
  const ring=(s,k,t)=>[[-.46,-.72],[-.13,-1],[.21,-.93],[.37,-.62],
    [.54,0],[.37,.62],[.21,.93],[-.13,1],[-.46,.72]].map(([a,b])=>{
      const u=(a*s+t)*len, v=b*k*w;
      return [x+u*dx-v*dz,z+u*dz+v*dx];
    });
  const h=len*.072, hull=ring(1,1,0);
  prism(batch,hull,-.34,h,i%7?'#cdd6d9':'#445e70','#e9e6db');
  prism(batch,ring(.51,.8,-.01),h,h*1.91,'#354e61','#f9f8ee');
  if(i%3===1)prism(batch,ring(.25,.52,-.05),h*1.91,h*2.4,'#66808e','#f3f4ee');
  obstacles.add(hull,h*(i%3===1?2.4:1.91));
}
