import {openWorld} from './streaming-headless-world.mjs';
import {writeFileSync as write} from 'node:fs';
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,scenery,load}=world;
try{
  const {expoIslands}=await load('src/parks/yuanbo-ground/layout.js');
  const names=new Map(),output={terrain:[],dedicated:[],parks:expoIslands.map(s=>s.ring)};
  const area=(x,z)=> (x< -1000 && x> -8300 && z< -9600 && z> -13900) ||
    (x>7180&&x<9900&&z<-7130&&z>-10030)||(x< -7100&&x>-9750&&z<590&&z>-2610);
  function collect(root,isTerrain){
    root.traverse(o=>{
      const g=o.geometry;
      if(!o.isMesh||o.isInstancedMesh||!g?.index||!g.attributes.position)return;
      const p=g.attributes.position.array,idx=g.index.array;
      const name=o.name.split(' · ')[0];
      if(!isTerrain && (!g.attributes.surfaceData || name.includes('外缘街区')))return;
      for(let i=0;i<idx.length;i+=3){
        const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
        const x=p[a],z=p[a+2];
        if(!area(x,z))continue;
        const twice=(p[b]-x)*(p[c+2]-z)-(p[c]-x)*(p[b+2]-z);
        if(Math.abs(twice)<.01)continue;
        if(!isTerrain){
          names.set(name,(names.get(name)??0)+1);
          if(!/集美|园博|金砖|厦门大桥|翔安|海沧|滨海街巷|高集|杏林|敏悟|厦门北|桥头/.test(name))continue;
          if(p[a+1]-geo.roadTerrainAt(x,z)>3.2 || p[a+1]-geo.roadTerrainAt(x,z)<-.15) continue;
          output.dedicated.push([[x,z],[p[b],p[b+2]],[p[c],p[c+2]]]);
        }else{
          output.terrain.push([a,b,c].map(k=>[p[k],p[k+1],p[k+2]]));
        }
      }
    });
  }
  collect(geo.group,true);collect(scenery.group,false);
  // A 5 m rejection mask for open water. The fitted road later uses the
  // actual triangulated ground, including all 10 m shoreline refinements.
  output.water=[];
  for(const [x0,z0,x1,z1]of [[-8100,-13800,-1200,-9700],[7300,-9900,9710,-7230],[-9610,-2460,-7300,450]]){
    for(let z=z0;z<=z1;z+=5){
      let start=null;
      for(let x=x0;x<=x1+5;x+=5){
        const wet=x<=x1 && (geo.waterAt(x,z) || geo.coastDistance(x,z)<6 || geo.roadTerrainAt(x,z)<.24);
        if(wet && start===null) start=x;
        if(!wet && start!==null){output.water.push([start-5,z-5,x,z+5]);start=null;}
      }
    }
  }
  // Avoid projecting the at-grade street onto the existing bridge head
  // under the elevated Jimei approaches, including collision envelopes.
  output.overpass=[];
  for(let z=-12600;z<=-11120;z+=4){
    let start=null;
    for(let x=-2680;x<=-1216;x+=4){
      const built=x<=-1220 && scenery.obstacleHeight(x,z)>geo.roadTerrainAt(x,z)+1.76;
      if(built && start===null)start=x;
      if(!built && start!==null){output.overpass.push([start-4,z-4,x,z+4]);start=null;}
    }
  }
  console.log([...names.entries()].sort((a,b)=>b[1]-a[1]).slice(0,40));
  console.log(Object.entries(output).map(([k,v])=>[k,v.length]));
  write(process.argv[2]+'/base.json',JSON.stringify(output));
}finally{await world.close();}
