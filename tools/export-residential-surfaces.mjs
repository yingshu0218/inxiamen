// Capture hand-built roads, squares and railway surfaces that have no matching
// vector in the street packets. Run before streaming near buildings.
import {writeFileSync} from 'node:fs';
import {openWorld} from './streaming-headless-world.mjs';

const [output]=process.argv.slice(2);
if(!output)throw Error('Provide an output JSON file');
const {scene,geo,three,load,close}=await openWorld(process.cwd());
try {
  const {islandSportsGrades}=await load('src/sports/island-grade.js');
  const terraces=islandSportsGrades.filter(site=>site.step<5);
  const built=[],ballast=[],clear=[],fine=[];
  scene.updateMatrixWorld(true);
  scene.traverseVisible(mesh=>{
    const g=mesh.geometry;
    if(!mesh.isMesh || !g.index || !g.attributes.surfaceData || g.instanceCount ||
       mesh.isInstancedMesh || mesh.name.includes('街区天际线'))return;
    const {position,normal,surfaceData}=g.attributes;
    const v=new three.Vector3();
    const point=i=>v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).toArray();
    const index=g.index.array;
    for(let n=0;n<index.length;n+=3){
      const i=index[n];
      if(normal.getY(i)<.7)continue;
      const style=surfaceData.getX(i);
      const a=point(i);
      if(a[0]<-6300 || a[0]>7800 || a[2]<-9200 || a[2]>6500)continue;
      const b=point(index[n+1]),c=point(index[n+2]);
      if(Math.abs((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))<.1)continue;
      const points=[a,b,c];
      if(points.some(([x,y,z])=>Math.abs(y-geo.roadTerrainAt(x,z))>1.55))continue;
      const target=style===47?ballast:[17,22,31,48,49,86,87].includes(style)?built:clear;
      target.push(points.flatMap(([x,,z])=>[Math.round(x*100),Math.round(z*100)]));
    }
  });
  // Probe the terrain actually used by the game. Subdivide only parent
  // triangles whose interior deviates from linear interpolation on the 25m grid.
  const h=geo.roadTerrainAt;
  for(let x=-6250;x<7750;x+=25)for(let z=-9150;z<6500;z+=25){
    const a=h(x,z),b=h(x+25,z),c=h(x,z+25),d=h(x+25,z+25);
    for(let i=0;i<6;i++) {
      let refine=false;
      for(let j=0;j<6;j++){
        const expected=i+j<=5 ? a+((b-a)*i+(c-a)*j)/5 : d+((c-d)*(5-i)+(b-d)*(5-j))/5;
        if(Math.abs(expected-h(x+5*i,z+5*j))>.045){refine=true;break;}
      }
      if(refine){
        const terrace=terraces.find(({bounds:[w,n,e,s]})=>x>=w && z>=n && x<e && z<s);
        fine.push([x,z,terrace?.step??5]);
        break;
      }
    }
  }
  writeFileSync(output,JSON.stringify({built,ballast,clear,fine}));
  console.log({built:built.length,ballast:ballast.length,clear:clear.length,fine:fine.length});
}finally{await close();}
