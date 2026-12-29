import survey from './island-outcrops.json' with {type:'json'};
import {MeshBatch, TAU, inRing} from './scenery-mesh.js';

// Local X/Z, two approximate radii and bearing clockwise from east. Only
// exposed patches are surveyed. Relief above the forest floor is modelled.
// Use the weathered granite finish shared with the Gulangyu shoreline.
const granite=13;
const palette=['#ad9781','#9d8e82','#9c9585','#afa193','#a4977f','#8e897b'];
const names=['云顶岩北坡','云顶岩东坡','植物园东部山脊','植物园北侧山坡','东坪山东坡','云顶岩东南坡'];

const sector=(x,z)=>Math.floor(x/64)*2048+Math.floor(z/64);
function slab(batch,geo,obstacles,gaps,x,z,rx,rz,angle,seed){
  const c=Math.cos(angle),s=Math.sin(angle);
  const height=geo.heightAt(x,z);
  const rise=Math.min(8.5,rx*(.47+.16*Math.sin(5.3*seed))+.55);
  const top=[x,height+rise,z];
  const rim=[],shoulder=[],cap=[];
  // Keep the foot sunk into the actual slope. The crown follows part of
  // the dip, so more of the joint face is visible on the downhill side.
  for(let i=0;i<10;i++){
    const a=-TAU*i/10+.055*Math.sin(seed+3*i);
    const r=1+.09*Math.sin(3*a+seed)+.057*Math.cos(4*a-seed);
    const u=rx*r*Math.cos(a),v=rz*r*Math.sin(a);
    const dx=u*c-v*s,dz=u*s+v*c;
    const ground=geo.heightAt(x+dx,z+dz);
    const facet=.5+.5*Math.sin(2*a+seed);
    const point=(k,y)=>[x+dx*k,y,z+dz*k];
    rim.push(point(1,ground-1.6));
    shoulder.push(point(.89+.048*facet,ground*.68+height*.32+rise*(.42+.2*facet)));
    cap.push(point(.49+.19*facet,height+.35*(ground-height)+rise*(.77+.17*facet)));
  }
  // Tree trunks must also clear the buried rim. The general obstacle
  // check allows up to two metres of clearance for minor street fixtures.
  const ring=rim.map(([u,,v])=>[u,v]);
  const radius=Math.max(rx,rz)*1.16;
  for(let i=Math.floor((x-radius)/64);i<=Math.floor((x+radius)/64);i++)
    for(let j=Math.floor((z-radius)/64);j<=Math.floor((z+radius)/64);j++){
      const key=i*2048+j;
      if(!gaps.has(key))gaps.set(key,[]);
      gaps.get(key).push(ring);
    }
  const tone=palette[Math.floor(seed*11)%palette.length];
  const style=32+seed%9;
  for(let i=0;i<10;i++){
    const j=(i+1)%10;
    batch.face([top,cap[i],cap[j]],tone,granite,style);
    for(const [a,b,color] of [[cap,shoulder,tone],[shoulder,rim,'#786e5e']]){
      batch.face([a[i],b[i],b[j]],color,granite,style);
      batch.face([a[i],b[j],a[j]],color,granite,style);
    }
    // Keep a low pass clear of the joint, including its uphill lip.
    const tip=Math.max(top[1],cap[i][1],cap[j][1],shoulder[i][1],shoulder[j][1]);
    obstacles.add([[x,z],[rim[i][0],rim[i][2]],[rim[j][0],rim[j][2]]],tip);
  }
}

export function buildOutcrops(group,geo,material,obstacles){
  const gaps=new Map();
  for(const [area,rows] of survey.entries()){
    const batch=new MeshBatch();
    for(const [x,z,rx,rz,degrees] of rows){
      const angle=degrees*Math.PI/180;
      const seed=Math.abs(Math.sin(x*.113+z*.271))*17;
      if(rx<7){
        slab(batch,geo,obstacles,gaps,x,z,rx,rz,angle,seed);
      }else{
        // A stepped joint separates a larger shoulder from its apron.
        const dx=rx*Math.cos(angle),dz=rx*Math.sin(angle);
        slab(batch,geo,obstacles,gaps,x-.29*dx,z-.29*dz,.69*rx,rz,angle,seed);
        slab(batch,geo,obstacles,gaps,x+.58*dx,z+.58*dz,.44*rx,.76*rz,angle-.21,seed+.91);
      }
    }
    const mesh=batch.finish(group,material,names[area]+' · 花岗岩露头');
    mesh.castShadow=mesh.receiveShadow=true;
  }
  return (x,z)=>gaps.get(sector(x,z))?.some(ring=>inRing(x,z,ring)) ?? false;
}
