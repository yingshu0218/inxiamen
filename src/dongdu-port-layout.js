// West quay faces traced against the island coastline and the World Imagery mosaic.
// Coordinates are local metres. Depth ends at the first service aisle/back of the apron.
const outerBend = [-4750,-3397];
const bulkStart = [-4376,-4711];
const bulkCorner = [-4179,-5402];
const sections = [
  ['海天南段',[-5252,-2387],outerBend,138,'container',[105,245,490,548,790,845,1008]],
  ['海天与象屿',outerBend,bulkStart,166,'container',[145,208,271,465,515,669,901,1112,1174,1260]],
  ['石湖山散杂货',bulkStart,bulkCorner,130,'bulk',[181,293,494]],
  ['国贸散杂货',[-4181,-5497],[-4027,-5989],112,'general',[117,306]],
  ['现代码头',[-3786,-6718],[-3208,-7410],146,'roro',[]],
];
export const portSections = sections.map(([name,start,end,depth,type,cranes]) => {
  const length = Math.hypot(end[0]-start[0],end[1]-start[1]);
  const dx = (end[0]-start[0])/length, dz = (end[1]-start[1])/length;
  return {name,start,end,depth,type,cranes,length,dx,dz};
});

// At a shared corner both apron slabs terminate on the same bisector.
function insetNormal(a,b) {
  const scale = 1 / (1+a.dx*b.dx+a.dz*b.dz);
  return [-(a.dz+b.dz)*scale,(a.dx+b.dx)*scale];
}
for (const [index,section] of portSections.entries()) {
  const {start,end,dx,dz,length} = section;
  const previous = portSections[index-1], next = portSections[index+1];
  const n0 = previous?.end===start ? insetNormal(previous,section) : [-dz,dx];
  const n1 = next?.start===end ? insetNormal(section,next) : [-dz,dx];
  section.point = (s,r) => {
    const t=s/length;
    return [start[0]+dx*s+(n0[0]*(1-t)+n1[0]*t)*r,
            start[1]+dz*s+(n0[1]*(1-t)+n1[1]*t)*r];
  };
}
export function portReserved(x,z,ring) {
  if(x < -5400 || x > -2940 || z > -2200 || z < -7490) return false;
  const inside=(x,z)=>portSections.some(({start,dx,dz,length,depth}) => {
    const ax=x-start[0],az=z-start[1],s=ax*dx+az*dz,r=-ax*dz+az*dx;
    return s>=-2 && s<=length+2 && r>=-5 && r<=depth+2;
  });
  return inside(x,z) || !!ring?.some(([rx,rz])=>inside(rx,rz));
}

// The relief raster includes crane/stockpile returns up to 16 m. Keep submerged
// samples and taper only the developed quay apron back into measured upland.
export function gradePortAprons(grid,samples) {
  const sx=(grid.xmax-grid.xmin)/(grid.width-1),sz=(grid.zmax-grid.zmin)/(grid.height-1);
  const level=3.6/(grid.metresPerUnit || 1),blend=42;
  for(const {start,point,length,dx,dz,depth} of portSections){
    const corners=[point(0,-4),point(0,depth),point(length,-4),point(length,depth)];
    const xs=corners.map(p=>p[0]),zs=corners.map(p=>p[1]);
    const cols=[Math.max(0,Math.floor((Math.min(...xs)-blend-grid.xmin)/sx)),
      Math.min(grid.width-1,Math.ceil((Math.max(...xs)+blend-grid.xmin)/sx))];
    const rows=[Math.max(0,Math.floor((Math.min(...zs)-blend-grid.zmin)/sz)),
      Math.min(grid.height-1,Math.ceil((Math.max(...zs)+blend-grid.zmin)/sz))];
    for(let j=rows[0];j<=rows[1];j++)for(let i=cols[0];i<=cols[1];i++){
      const idx=j*grid.width+i;
      if(samples[idx]<=0)continue;
      const x=grid.xmin+i*sx-start[0],z=grid.zmin+j*sz-start[1];
      const along=x*dx+z*dz,landward=-x*dz+z*dx;
      const gap=Math.max(0,-along,along-length,-landward-4,landward-depth);
      if(gap<blend)samples[idx]=Math.round(level+(samples[idx]-level)*gap/blend);
    }
  }
}
export const portViews = [
  {id:'dongdu-port',name:'东渡港区全景',kind:'从港外看象屿长岸线与海沧大桥',
    x:-4670,z:-3810,focusHeight:18,fov:62,view:{x:-6740,z:-5670,y:1050},chartName:'东渡港区'},
  {id:'dongdu-haitian',name:'海天与象屿集装箱码头',kind:'低空沿码头看岸桥、货轮和箱列',
    x:-4610,z:-3910,focusHeight:27,fov:54,view:{x:-4940,z:-3690,y:103}},
  {id:'dongdu-bulk',name:'石湖山与国贸码头',kind:'由海上看散杂货岸段与港池折口',
    x:-4250,z:-5260,focusHeight:14,fov:59,view:{x:-4730,z:-4950,y:177}},
  {id:'dongdu-modern',name:'东渡现代码头',kind:'从港外看汽车滚装作业区与北侧港池',
    x:-3486,z:-7070,focusHeight:10,fov:56,view:{x:-3920,z:-7220,y:212}},
];

// Resolved display face of the north container berth. The published quay
// depth is -12.2 to -14.5 m chart datum. This narrow render patch reconciles
// the mixed land/sea DEM cells to the quay wall without changing the apron.
const haitianSection = portSections[1];
export const haitianWaterGrade = {
  // Align with the parent DEM. Ending at -4110 removed the entire
  // [-4125, -4100] cell but left its eastern 10 m without triangles.
  bounds: [-4950,-4850,-4100,-4000],
  grade(x,z,height) {
    const {start,dx,dz}=haitianSection;
    const ax=x-start[0], az=z-start[1];
    const s=ax*dx+az*dz, r=-ax*dz+az*dx;
    if (s<920 || s>haitianSection.length-9 || r>=1 || r<=-170) return height;
    const edge=Math.min(1,(s-920)/30,(haitianSection.length-9-s)/25,(r+170)/45);
    return height+Math.max(0,edge)*(Math.min(-10,height)-height);
  },
};
