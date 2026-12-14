import * as THREE from 'three';
import { box, MeshBatch, prism, TAU } from './scenery-mesh.js';

const white='#edf0e9', glass='#385360', rubber='#272e32', navy='#1b416b', red='#b62931';
export const emergencyTypes={
  police:{label:'警车',text:'公安 110',color:'#163b65',length:4.8,width:1.86},
  fire:{label:'消防车',text:'消防救援 119',color:'#fff5dd',length:8.35,width:2.48},
  ambulance:{label:'救护车',text:'急救 120',color:'#ab232a',length:5.93,width:2.12},
};

export function createEmergencyVehicle(parent,material,kind,markings) {
  const {length,width}=emergencyTypes[kind], half=width/2;
  const batch=new MeshBatch();
  const part=(x,z,l,w,b,t,color,cap=color)=>box(batch,x,z,l,w,b,t,color,cap);
  const tapered=(x0,x1,w0,w1,b,t,color)=>prism(batch,[[x0,-w0],[x1,-w1],[x1,w1],[x0,w0]],b,t,color);
  const lamps=[];
  function lightbar(x,y){
    part(x,0,.29,width*.74,y,y+.08,'#323a40');
    for(const [side,color] of [[-1,'#1377ff'],[1,'#fc3c44']]){
      const z=side*width*.184;
      part(x,z,.25,width*.345,y+.08,y+.225,color);
      lamps.push({x,y:y+.228,z,color});
    }
  }
  if(kind==='police'){
    tapered(-2.40,2.40,half*.89,half*.85,.32,.96,white);
    tapered(-1.29,1.23,half*.87,half*.76,.96,1.42,glass);
    tapered(-1.04,.88,half*.72,half*.70,1.42,1.49,white);
    for(const side of [-1,1]){
      part(0,half*.90*side,3.30,.06,.49,.65,navy);
      part(.09,half*.81*side,.09,.07,.97,1.42,'#a5bac3');
      part(.97,(half+.11)*side,.20,.22,1.03,1.16,navy);
    }
    lightbar(-.08,1.49);
  }else{
    const fire=kind==='fire', paint=fire?red:white, front=length/2;
    part(-.05,0,length-.26,width-.13,.38,fire?1.08:1.14,paint);
    tapered(front-2.14,front,half-.01,half-.14,1.02,1.78,paint);
    tapered(front-1.99,front-.19,half-.035,half-.17,1.78,2.34,glass);
    part(front-1.13,0,1.90,width-.15,2.34,2.45,paint);
    const boxLength=length-(fire?2.40:1.63), boxCenter=-length/2+boxLength/2+.12;
    part(boxCenter,0,boxLength,width,.89,fire?3.23:2.73,paint,fire?'#b6bdbd':'#f8f6ec');
    for(const side of [-1,1]){
      const z=side*(half+.012);
      part(boxCenter,z,boxLength-.18,.043,fire?2.65:1.15,fire?2.77:1.31,fire?'#eddb83':red);
      if(fire){
        for(const x of [-2.94,-1.31,.32]){
          part(x,z,1.44,.06,1.08,2.57,'#a4b1b6');
          for(let y=1.16;y<2.55;y+=.115)part(x,z+side*.034,1.39,.015,y,y+.026,'#78898f');
        }
      }else{
        part(-1.23,z,.91,.041,1.59,2.19,glass);
        part(-2.8,z,.051,.04,.92,2.60,'#a0a9a5');
      }
    }
    if(fire){
      for(const z of [.26,.82])part(-1.08,z,5.26,.10,3.29,3.44,'#d7dde0');
      for(let x=-3.5;x<1.65;x+=.37)part(x,.54,.076,.58,3.31,3.43,'#c0cad4');
      part(-1.92,-.60,2.3,.68,3.24,3.43,'#66848b');
    }else{
      part(-.86,0,1.02,.78,2.73,2.88,'#d6dad4');
      part(-2.966,0,.029,.21,1.56,2.22,red);
      part(-2.971,0,.029,.72,1.78,2.00,red);
    }
    lightbar(front-1.05,fire?2.46:2.72);
  }
  const wheelRadius=kind==='police'?.32:kind==='fire'?.51:.38;
  for(const side of [-1,1]){
    for(const x of [-length*.30,length*.31]){
      const disk=(z,r)=>Array.from({length:14},(_,i)=>{
        const a=TAU*i/14;
        return [x+Math.cos(a)*r,wheelRadius+Math.sin(a)*r,z*side];
      });
      const inner=disk(half-.19,wheelRadius),outer=disk(half+.055,wheelRadius);
      for(let i=0;i<14;i++){const j=(i+1)%14;batch.face([inner[i],inner[j],outer[j],outer[i]],rubber);}
      batch.face(outer,rubber);
      batch.face(disk(half+.059,wheelRadius*.51),'#9ca9ae');
    }
    part(length/2+.012,half*.66*side,.042,.30,.57,.77,'#fff1be');
    part(-length/2-.011,half*.69*side,.049,.26,.64,.88,'#f04b43');
  }
  const group=new THREE.Group();
  batch.finish(group,material,'车身与设备');
  const textX=kind==='fire'?-1.36:kind==='ambulance'?-.94:0;
  const textZ=half+(kind==='police'?-.04:.046);
  const textY=kind==='fire'?2.98:kind==='ambulance'?1.42:.79;
  const panel=new THREE.PlaneGeometry(kind==='fire'?4.6:kind==='ambulance'?3.65:2.8,.43);
  for(const side of [-1,1]){
    const sign=new THREE.Mesh(panel,markings[kind]);
    sign.position.set(textX,textY,side*textZ);
    if(side<0) sign.rotation.y=Math.PI;
    group.add(sign);
  }
  const beaconGeometry=new THREE.BoxGeometry(.17,.015,width*.33);
  const beacons=lamps.map(({x,y,z,color})=>{
    const mesh=new THREE.Mesh(beaconGeometry,new THREE.MeshBasicMaterial({color,toneMapped:false}));
    mesh.position.set(x,y,z);
    mesh.visible=false;
    group.add(mesh);
    return mesh;
  });
  parent.add(group);
  return {group,beacons};
}

export function emergencyMarkings() {
  return Object.fromEntries(Object.entries(emergencyTypes).map(([kind,{text,color}])=>{
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=96;
    const ink=canvas.getContext('2d');
    ink.font='bold 76px "PingFang SC", "Microsoft YaHei", sans-serif';
    ink.textAlign='center';ink.textBaseline='middle';ink.fillStyle=color;
    ink.fillText(text,256,49,495);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    return [kind,new THREE.MeshStandardMaterial({map,transparent:false,alphaTest:.35,roughness:.63})];
  }));
}
