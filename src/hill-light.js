import {InterleavedBuffer, InstancedInterleavedBuffer, InterleavedBufferAttribute} from 'three';

// Eight horizon tangents plus a terrain normal and topographic position.
// Attribute zero disables the field on the mainland, Gulangyu and flat tiles.
// Keeping the samples in vertex buffers leaves the terrain's last sampler
// available for PCF even on devices with only 16 texture units.
const stride=12;
const byte=x=>Math.round(Math.max(0,Math.min(1,x))*255);
const axes=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const ranges=[1,2,3,4,6,9,13,19,27,38,53,72];
export function hillField(grid, heights, inside) {
  const {width:w,height:h,xmin,zmin,stepMetres:step}=grid;
  const samples=new Uint8Array(heights.length*stride);
  const rays=axes.map(([x,z])=>({
    x,z,delta:x+z*w,metres:step*Math.hypot(x,z),
  }));
  for(let j=6;j<h-6;j++)for(let i=6;i<w-6;i++){
    const c=j*w+i,y=heights[c],p=c*stride;
    if(y<5 || !inside(xmin+step*i,zmin+step*j))continue;
    const dx=(heights[c-1]-heights[c+1])/(2*step);
    const dz=(heights[c-w]-heights[c+w])/(2*step);
    let relief=0;
    for(let k=0;k<8;k++){
      const {x,z,delta,metres}=rays[k];
      let tangent=0;
      for(const r of ranges){
        if(i+r*x<0 || i+r*x>=w || j+r*z<0 || j+r*z>=h)break;
        tangent=Math.max(tangent,(heights[c+delta*r]-y)/(metres*r));
      }
      samples[p+4+k]=byte(tangent);
      // Compare a 50 m shoulder and a 150 m neighbourhood. Subtracting
      // opposite samples cancels a steady incline on a planar slope.
      relief+=y-.62*heights[c+delta*2]-.38*heights[c+delta*6];
    }
    const ramp=Math.max(0,Math.min(1,(y-23)/47));
    samples[p]=byte(ramp*ramp*(3-2*ramp));
    samples[p+1]=byte(.5+.5*dx);
    samples[p+2]=byte(.5+.5*dz);
    samples[p+3]=byte(.5+relief/(8*30));
  }

  return function attach(geometry, centers=geometry.attributes.position){
    let data;
    for(let n=0;n<centers.count;n++){
      if(centers.getY(n)<=23)continue;
      const a=(centers.getX(n)-xmin)/step,b=(centers.getZ(n)-zmin)/step;
      if(a<0 || a>=w-1 || b<0 || b>=h-1)continue;
      const i=Math.floor(a),j=Math.floor(b),p=(j*w+i)*stride,q=p+w*stride;
      if(!samples[p]&&!samples[p+stride]&&!samples[q]&&!samples[q+stride])continue;
      data??=new Uint8Array(centers.count*stride);
      const u=a-i,v=b-j;
      for(let k=0;k<stride;k++){
        data[n*stride+k]=Math.round(
          (samples[p+k]*(1-u)+samples[p+stride+k]*u)*(1-v)+
          (samples[q+k]*(1-u)+samples[q+stride+k]*u)*v);
      }
    }
    if(!data)return;
    const Buffer=centers.isInstancedBufferAttribute?InstancedInterleavedBuffer:InterleavedBuffer;
    const buffer=new Buffer(data,stride);
    for(const [name,offset] of [['hillForm',0],['hillEast',4],['hillWest',8]])
      geometry.setAttribute(name,new InterleavedBufferAttribute(buffer,4,offset,true));
  };
}

export const hillDefaults={hillForm:[0,0,0,0],hillEast:[0,0,0,0],hillWest:[0,0,0,0]};
export const hillVertex=`
  attribute vec4 hillForm;
  attribute vec4 hillEast;
  attribute vec4 hillWest;
  // Returns exposure relative to a horizontal clearing, crest / hollow,
  // and the fraction of direct light screened by higher ground.
  vec3 hillExposure(vec3 sun){
    if(hillForm.x<=.001)return vec3(0.);
    vec2 gradient=hillForm.yz*2.-1.;
    vec3 n=normalize(vec3(gradient.x,1.,gradient.y));
    float exposure=clamp(dot(n,sun)-sun.y,-.57,.48);
    float crest=hillForm.w*2.-1.;
    float blocked=0.;
    float reach=length(sun.xz);
    if(reach>.001 && sun.y<.72 && sun.y>0.){
      // A circular interpolation with no seam as the azimuth crosses east.
      float angle=mod(atan(sun.z,sun.x)*1.273239545,8.);
      int k=int(floor(angle))%8;
      vec4 series=k<4?hillEast:hillWest;
      vec4 next=k<4?hillWest:hillEast;
      int slot=k%4;
      float tangent=mix(series[slot],slot==3?next.x:series[(slot+1)%4],fract(angle));
      blocked=smoothstep(.02,.15,tangent*reach-sun.y);
    }
    float day=smoothstep(.01,.17,sun.y);
    return vec3(exposure*day,crest,blocked*day)*hillForm.x;
  }
`;
