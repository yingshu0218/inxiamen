// West quay faces traced against the island coastline and the World Imagery mosaic.
// Coordinates are local metres. Depth ends at the first service aisle/back of the apron.
const outerBend = [-4750,-3397];
const bulkStart = [-4376,-4711];
const bulkCorner = [-4179,-5402];
const sections = [
  ['海天南段',[-5252,-2387],outerBend,138,'container',[188,301,440,664,711,809,961]],
  ['海天与象屿',outerBend,bulkStart,166,'container',[13,159,187,221,265,460,595,638,681,964,1095,1205,1245,1301]],
  ['石湖山散杂货',bulkStart,bulkCorner,130,'bulk',[24,156,190,221,267]],
  ['国贸散杂货',[-4181,-5497],[-4027,-5989],112,'general',[46,303]],
  ['现代码头',[-3786,-6718],[-3208,-7410],146,'roro',[276,420,457,491,550,618]],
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

// Keep station zero at the east end on the south-facing wharves. Inland is
// always positive, exactly as at Dongdu. The survey is in local metres.
export const bayQuays = [
  ['海沧码头西段',[-10673,3919],[-12316,3552],
    [109,136,165,194,222,267,315,658,833,861,971,1150,1180,1212,1244,1278]],
  ['海沧码头东段',[-8470,4307],[-10108,4225],
    [48,81,187,361,506,577,677,747,810,885,1024,1065,1096,1127,1158,1189,1375,1520]],
].map(([name,start,end,cranes])=>{
  const length=Math.hypot(end[0]-start[0],end[1]-start[1]);
  const dx=(end[0]-start[0])/length,dz=(end[1]-start[1])/length;
  const point=(u,v)=>[start[0]+dx*u-dz*v,start[1]+dz*u+dx*v];
  return {name,start,end,length,dx,dz,point,depth:39,type:'container',cranes};
});

// Mix out the false land in the coarse coastal DEM on the water side of
// each wall. The -10 m display channel at berth 16 also covers the approach.
// All patch edges follow 25/50 m DEM cells. No change to inland grades.
function waterGrade(bounds,sections) {
  return {bounds,grade(x,z,height) {
    for (const section of sections) {
      const {start,dx,dz,length}=section;
      const ax=x-start[0],az=z-start[1];
      const u=ax*dx+az*dz,r=-ax*dz+az*dx;
      if(u< -8 || u>length+8 || r< -170) continue;
      if(r>=2) {
        // On the western quay a run of 10 m DEM returns cuts through
        // the seaward crane rail. Grade the hardstanding under the deck,
        // blending back before the first mapped truck lane (r >= 40 m).
        if(section===bayQuays[0] && r<36){
          const fade=Math.max(0,Math.min(1,(u+8)/10,(length+8-u)/10,(36-r)/20));
          height+=fade*(Math.min(height,3.05)-height);
        }
        continue;
      }
      const reach=section===portSections[1] && u>920 ? 170 : 69;
      const weight=Math.max(0,Math.min(1,(u+8)/9,(length+8-u)/9,(r+reach)/22));
      height+=weight*(Math.min(height,-10)-height);
    }
    return height;
  }};
}
export const portWaterGrades=[
  waterGrade([-5450,-6150,-3800,-2250],portSections.slice(0,4)),
  waterGrade([-3950,-7550,-3050,-6550],portSections.slice(4)),
  waterGrade([-12450,3400,-10550,4100],bayQuays.slice(0,1)),
  waterGrade([-10250,4050,-8350,4500],bayQuays.slice(1)),
];
