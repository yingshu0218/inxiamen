import { groundMaterials } from './ground-materials.js';
import * as THREE from 'three';
import { elevationField } from './geography.js';
import { packedNormal } from './render-memory.js';

export function makeRegionalMesh(geo,map,buffer){
  const [xmin,xmax,zmin,zmax,cols,rows]=new Int32Array(buffer,0,6);
  const heights=new Int16Array(buffer,24);
  if(heights.length!==cols*rows)throw new Error('进场地形尺寸不匹配');
  const bounds={xmin,xmax,zmin,zmax,width:cols,height:rows};
  const b=geo.bounds,dx=(xmax-xmin)/(cols-1),dz=(zmax-zmin)/(rows-1);
  const sx=(b.xmax-b.xmin)/(b.width-1),sz=(b.zmax-b.zmin)/(b.height-1);
  const nx=dx/sx,nz=dz/sz;
  if(![nx,nz,(b.xmin-xmin)/dx,(b.xmax-xmin)/dx,(b.zmin-zmin)/dz,(b.zmax-zmin)/dz].every(Number.isInteger))
    throw new Error('外围地形网格与主图边缘不匹配');
  const positions=[],uvs=[],indices=[],border=new Set(),rims=new Map();
  const displayed=Float32Array.from(heights,h=>Math.max(.88,h));
  const floor=geo.rimHeightAt;
  // Axis-aligned rim vertices are shared by all triangles in adjacent cells.
  function vertex(x,z,y){
    const id=positions.length/3;
    positions.push(x,y,z);
    uvs.push((x-xmin)/(xmax-xmin),1-(z-zmin)/(zmax-zmin));
    return id;
  }
  const grid=new Int32Array(cols*rows);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const x=xmin+col*dx,z=zmin+row*dz,i=row*cols+col;
    const inside=x>=b.xmin&&x<=b.xmax&&z>=b.zmin&&z<=b.zmax;
    if(inside && x!==b.xmin && x!==b.xmax && z!==b.zmin && z!==b.zmax)continue;
    const y=inside?floor(x,z):Math.max(.88,heights[i]);
    grid[i]=vertex(x,z,y);
    if(inside){border.add(x+','+z);displayed[i]=y;}
  }
  for(let row=0;row<rows-1;row++)for(let col=0;col<cols-1;col++){
    const x=xmin+col*dx,z=zmin+row*dz,i=row*cols+col;
    const inX=x>=b.xmin&&x<b.xmax,inZ=z>=b.zmin&&z<b.zmax;
    if(inX&&inZ)continue;
    const a=grid[i],c=grid[i+cols],d=grid[i+cols+1],e=grid[i+1];
    const splits=[inZ&&x===b.xmax?nz:1,inX&&z+dz===b.zmin?nx:1,
      inZ&&x+dx===b.xmin?nz:1,inX&&z===b.zmax?nx:1];
    if(!splits.some(n=>n>1)){indices.push(a,c,e,e,c,d);continue;}
    const corners=[a,c,d,e],ring=[];
    for(let k=0;k<4;k++){
      const lo=corners[k],hi=corners[(k+1)%4],n=splits[k];
      ring.push(lo);
      for(let j=1;j<n;j++){
        const px=positions[lo*3]+(positions[hi*3]-positions[lo*3])*j/n;
        const pz=positions[lo*3+2]+(positions[hi*3+2]-positions[lo*3+2])*j/n;
        const y=floor(px,pz);
        ring.push(vertex(px,pz,y));border.add(px+','+pz);
      }
    }
    const mid=vertex(x+dx/2,z+dz/2,(positions[c*3+1]+positions[e*3+1])/2);
    const begin=indices.length;
    for(let k=0;k<ring.length;k++)indices.push(mid,ring[k],ring[(k+1)%ring.length]);
    rims.set(i,[begin,indices.length]);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.setIndex(indices);g.computeVertexNormals();
  g.setAttribute('normal',packedNormal(g.attributes.normal.array));
  map.colorSpace=THREE.NoColorSpace;
  const mat=new THREE.MeshStandardMaterial({map,alphaTest:.5,roughness:1});
  // Let the detailed distance field own the mask on the joint. Fade to
  // the regional sea mask over the first strip of the coarse outer terrain.
  mat.onBeforeCompile=shader=>{
    shader.uniforms.rimShore={value:geo.coastTexture};
    shader.uniforms.rimBounds={value:new THREE.Vector4(b.xmin,b.zmin,b.xmax-b.xmin,b.zmax-b.zmin)};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 rimXZ;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nrimXZ=position.xz;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec2 rimXZ;uniform sampler2D rimShore;uniform vec4 rimBounds;')
      .replace('#include <common>',`#include <common>
${groundMaterials}`)
      .replace('#include <alphatest_fragment>',`
        float grain,thicket;
        vec3 plot=diffuseColor.rgb;
        vec3 ground=shadeGround(plot,rimXZ,grain,thicket);
        vec3 reservoir=vec3(.041,.105,.105)*(.92+.16*thicket);
        diffuseColor.rgb=mix(reservoir,ground,smoothstep(.01,.12,plot.g));
        vec2 rimUV=(rimXZ-rimBounds.xy)/rimBounds.zw;
        vec2 edgeUV=clamp(rimUV,vec2(0.),vec2(1.));
        float outsideMetres=length((rimUV-edgeUV)*rimBounds.zw);
        float mask=texture2D(rimShore,vec2(edgeUV.x,1.-edgeUV.y)).r;
        diffuseColor.a=mix(smoothstep(126./255.,130./255.,mask),diffuseColor.a,smoothstep(0.,120.,outsideMetres));
        #include <alphatest_fragment>`);
  };
  const terrain=new THREE.Mesh(g,mat);
  terrain.name='厦漳海湾与远山';
  terrain.userData.rimVertices=border.size;
  const outerHeight=elevationField(bounds,displayed);
  // Match the exact diagonal on the coarse grid and the fan along its seam.
  function heightAt(x,z){
    if(x>=b.xmin&&x<=b.xmax&&z>=b.zmin&&z<=b.zmax)return geo.heightAt(x,z);
    const i=Math.floor((z-zmin)/dz)*cols+Math.floor((x-xmin)/dx);
    const range=rims.get(i);
    if(range){
      const ids=g.index.array,xyz=g.attributes.position.array;
      for(let j=range[0];j<range[1];j+=3){
        const a=ids[j]*3,b=ids[j+1]*3,c=ids[j+2]*3;
        const u=xyz[b]-xyz[a],v=xyz[b+2]-xyz[a+2],w=xyz[c]-xyz[a],q=xyz[c+2]-xyz[a+2];
        const area=u*q-v*w;
        const l=((x-xyz[a])*q-(z-xyz[a+2])*w)/area;
        const m=(u*(z-xyz[a+2])-v*(x-xyz[a]))/area;
        if(l>=-1e-6&&m>=-1e-6&&l+m<=1.000001)
          return Math.max(0,xyz[a+1]*(1-l-m)+l*xyz[b+1]+m*xyz[c+1]);
      }
    }
    return Math.max(0,outerHeight(x,z));
  }
  terrain.userData.geography={bounds,heightAt};
  return terrain;
}

export async function loadArrivalTerrain(geo){
  const [map,buffer]=await Promise.all([
    new THREE.TextureLoader().loadAsync('/geo/arrival-materials.webp'),
    fetch('/geo/arrival-relief.bin').then(r=>{
      if(!r.ok)throw new Error('进场区域地形加载失败');
      return r.arrayBuffer();
    }),
  ]);
  return makeRegionalMesh(geo,map,buffer);
}
