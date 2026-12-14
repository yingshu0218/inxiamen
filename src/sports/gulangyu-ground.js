import { inRing } from '../scenery-mesh.js';
import { gulangyuSportsGrades } from './gulangyu.js';

const coverage=gulangyuSportsGrades.map(({ring})=>{
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  return [Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
});

export function gulangyuSportsGroundWeight(x,z) {
  if(x<-7000 || x>-5975 || z<3005 || z>4060)return 0;
  const distance=Math.min(...coverage.map(([west,north,east,south])=>
    Math.hypot(Math.max(west-x,0,x-east),Math.max(north-z,0,z-south))));
  const t=Math.max(0,Math.min(1,(distance-14)/14));
  return 1-t*t*(3-2*t);
}

// The 10 m terrain includes adjacent hillsides in otherwise level grounds.
// Grade both the rendered island and height queries through the same samples.
export function gradeGulangyuSports(grid,samples) {
  const { xmin,zmin,width,height,stepMetres:step,metresPerUnit:unit }=grid;
  const core=step*Math.SQRT2;
  const feather=step*.65;
  const buffer=core+feather;
  for(const [index,{ring,height:level}] of gulangyuSportsGrades.entries()) {
    const [west,north,east,south]=coverage[index];
    const i0=Math.max(0,Math.ceil((west-buffer-xmin)/step));
    const i1=Math.min(width-1,Math.floor((east+buffer-xmin)/step));
    const j0=Math.max(0,Math.ceil((north-buffer-zmin)/step));
    const j1=Math.min(height-1,Math.floor((south+buffer-zmin)/step));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++) {
      const x=xmin+i*step,z=zmin+j*step;
      let distance=0;
      if(!inRing(x,z,ring)) {
        distance=Infinity;
        for(let k=0;k<ring.length;k++) {
          const [ax,az]=ring[k],[bx,bz]=ring[(k+1)%ring.length];
          const dx=bx-ax,dz=bz-az;
          const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
          distance=Math.min(distance,Math.hypot(x-ax-t*dx,z-az-t*dz));
        }
      }
      const n=j*width+i;
      // Fill only the playing terrace. Lower paths at its edge remain below
      // the slab and connect through the apron, especially on 晃岩路.
      const start=samples[n]*unit<level ? 0 : core;
      const t=Math.max(0,Math.min(1,(distance-start)/feather));
      const keep=t*t*(3-2*t);
      samples[n]=Math.round(keep*samples[n]+(1-keep)*level/unit);
    }
  }
}
