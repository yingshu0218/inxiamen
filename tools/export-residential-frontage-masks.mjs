import {writeFileSync} from 'node:fs';
import {openWorld} from './streaming-headless-world.mjs';

const [root,output]=process.argv.slice(2);
const {geo,scenery,scene,load,three,close}=await openWorld(root);
try {
  const [{sportsSites},{partRing}]=await Promise.all([load('src/sports/index.js'),load('src/sports/geometry.js')]);
  const sports=sportsSites.filter(s=>s.status==='built'&&s.parts).map(s=>({id:s.id,rings:s.parts.map(partRing).filter(r=>r.length>=3)}));
  const windows=[[-1965,-1305,-1650,-1090],[-1465,-1110,-1380,-1010],[5540,-3460,6050,-2950]];
  const pavement=[];
  for(const window of windows){
    const [west,north,east,south]=window,x=(west+east)/2,z=(north+south)/2;
    const cam=new three.PerspectiveCamera(55,16/9,.55,82000);
    cam.position.set(x-70,geo.heightAt(x,z)+160,z+95);cam.lookAt(x,10,z);cam.updateMatrixWorld(true);
    for(let i=0;i<1500&&(i<48||scenery.streaming.busy);i++){
      scenery.updateView(1/60,cam,720);await new Promise(r=>setTimeout(r,3));
    }
    if(scenery.streaming.busy)throw Error('街区尚未加载');
    scene.updateMatrixWorld(true);
    const triangles=[];
    scene.traverseVisible(mesh=>{
      if(!mesh.isMesh||!(/^(街边过渡|已测绘人行道|滨海街巷)/).test(mesh.name))return;
      const {attributes,index}=mesh.geometry,p=attributes.position, v=new three.Vector3();
      for(let i=0;i<index.count;i+=3){
        const row=[0,1,2].map(j=>v.fromBufferAttribute(p,index.getX(i+j)).applyMatrix4(mesh.matrixWorld).toArray());
        if(row.every(v=>v[0]<west)||row.every(v=>v[0]>east)||row.every(v=>v[2]<north)||row.every(v=>v[2]>south))continue;
        if(!row.every(([x,y,z])=>Math.abs(y-geo.roadTerrainAt(x,z))<1.6))continue;
        const normal=attributes.normal;
        if(normal && normal.getY(index.getX(i))<.7)continue;
        triangles.push(row.map(([x,,z])=>[x,z]));
      }
    });
    pavement.push({window,triangles});
  }
  const {siliParcels,siliStreets}=await load('src/sili-layout.js');
  const protectedCourts=Object.values(siliParcels);
  const localStreets=siliStreets.map(({ring})=>ring);
  writeFileSync(output,JSON.stringify({sports,pavement,protectedCourts,localStreets}));
}finally{await close();}
