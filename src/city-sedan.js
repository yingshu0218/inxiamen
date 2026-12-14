// Local +X is the nose. All dimensions are metres above the road surface.
import * as THREE from 'three';
import { MeshBatch, box } from './scenery-mesh.js';

export const sedanLights = [[2.28,.70,.60],[-2.28,.725,.61]];
const shapes = new Map();

function geometry(taxi, details) {
  const key = taxi + '/' + details;
  if (shapes.has(key)) return shapes.get(key);
  const batch = new MeshBatch();
  const paint = taxi ? '#299386' : '#d0d7db';
  if (!details) {
    // Boot, rear glass, roof, windscreen and bonnet have separate profiles.
    const sections = [
      [-2.27,.77,.83],[-1.59,.88,.94],[-.93,.69,1.43],
      [.32,.69,1.46],[1.04,.85,.91],[2.27,.77,.79],
    ];
    for (let i=1;i<sections.length;i++) {
      const [a,wa,ya]=sections[i-1], [b,wb,yb]=sections[i];
      const cabin=i>=2 && i<=4;
      batch.top([[a,ya,-wa],[a,ya,wa],[b,yb,wb],[b,yb,-wb]],
        i===2?'#435761':i===4?'#597788':taxi && i===3?'#ece7d7':paint);
      for (const sign of [-1,1]) {
        const sill=(x,w,y)=>[x,Math.min(.87,y-.055),sign*w];
        const sa=sill(a,a===-2.27?.77:.88,ya), sb=sill(b,b===2.27?.77:.88,yb);
        const panel=(vertices,color)=>batch.face(sign===1?vertices:vertices.toReversed(),color);
        panel([[a,.27,sa[2]],[b,.27,sb[2]],sb,sa],paint);
        panel([sa,sb,[b,yb,sign*wb],[a,ya,sign*wa]],cabin?'#374e59':paint);
      }
    }
    for (const [x,w,h] of [sections[0],sections.at(-1)]) {
      const end=[[x,.27,-w],[x,h,-w],[x,h,w],[x,.27,w]];
      batch.face(x>0?end:end.toReversed(),paint);
    }
    if(taxi) box(batch,-.18,0,.50,.67,1.46,1.66,'#ffeabd','#f7f0cc');
  } else {
    for (const side of [-1,1]) {
      // The B-pillar crosses the window between the sill and the roof.
      const pillar=[[-.43,.88,side*.884],[-.34,.88,side*.884],
        [-.34,1.443,side*.696],[-.43,1.441,side*.696]];
      batch.face(side>0?pillar:pillar.toReversed(),'#233339');
      for (const axle of [-1.37,1.38]) {
        const wheel=(i,w)=>[axle+.314*Math.cos(i*Math.PI/4),.314+.314*Math.sin(i*Math.PI/4),side*w];
        const face=Array.from({length:8},(_,i)=>wheel(i,.923));
        batch.face(side>0?face:face.toReversed(),'#272d30');
        for(let i=0;i<8;i++){
          const tread=[wheel(i,.923),wheel(i,.72),wheel(i+1,.72),wheel(i+1,.923)];
          batch.face(side>0?tread:tread.toReversed(),'#252a2c');
        }
        const hub=face.map(([x,y,z])=>[axle+(x-axle)*.5,.314+(y-.314)*.5,z+side*.002]);
        batch.face(side>0?hub:hub.toReversed(),'#92999b');
      }
      for(const [x,y,z] of sedanLights) {
        const center=side*z, panel=[[x,y-.077,center-.17],[x,y+.077,center-.17],
          [x,y+.077,center+.17],[x,y-.077,center+.17]];
        batch.face(x>0?panel:panel.toReversed(),x>0?'#fff1c8':'#cb4639');
      }
    }
  }
  const mesh=batch.finish(new THREE.Group(),undefined,key);
  shapes.set(key,mesh.geometry);
  return mesh.geometry;
}

export function sedanPool(group,material,count,name,taxi=false,fadeEnds=false) {
  function pool(parent,detail) {
    const shape=geometry(taxi,detail);
    const mesh=new THREE.InstancedMesh(fadeEnds?shape.clone():shape,material,count);
    if(fadeEnds) mesh.geometry.setAttribute('instanceCoverage',
      new THREE.InstancedBufferAttribute(new Float32Array(count),1).setUsage(THREE.DynamicDrawUsage));
    mesh.name=detail?name+' · 近景轮灯':name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.count=0;
    parent.add(mesh);
    return mesh;
  }
  const shell=pool(group,false), trim=pool(shell,true);
  return {shell,begin(){shell.count=trim.count=0;},add(matrix,eye,tint,coverage=1){
    const i=shell.count++;
    shell.setMatrixAt(i,matrix);
    if(fadeEnds)shell.geometry.attributes.instanceCoverage.setX(i,coverage);
    if(tint)shell.setColorAt(i,tint);
    const e=matrix.elements;
    if(!eye || (e[12]-eye.x)**2+(e[13]-(eye.y??e[13]))**2+(e[14]-eye.z)**2<=180**2){
      if(fadeEnds)trim.geometry.attributes.instanceCoverage.setX(trim.count,coverage);
      trim.setMatrixAt(trim.count++,matrix);
    }
  },finish(){
    if(fadeEnds)for(const mesh of [shell,trim])mesh.geometry.attributes.instanceCoverage.needsUpdate=true;
    shell.visible=shell.count>0;
    trim.visible=trim.count>0;
    shell.instanceMatrix.needsUpdate=trim.instanceMatrix.needsUpdate=true;
    if(shell.instanceColor)shell.instanceColor.needsUpdate=true;
  }};
}

export function vehicleMatrix(dummy,vehicle,lift=.015,scale=1) {
  dummy.position.set(vehicle.x,vehicle.altitude+lift,vehicle.z);
  dummy.rotation.set(vehicle.roll??0,Math.PI/2-vehicle.heading,vehicle.pitch,'YZX');
  dummy.scale.set(scale,1,1);
  dummy.updateMatrix();
  return dummy.matrix;
}
