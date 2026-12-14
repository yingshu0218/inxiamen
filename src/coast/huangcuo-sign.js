import { ShapeUtils, Vector2 } from 'three';
import glyphs from './huangcuo-sign-glyphs.json' with {type:'json'};
import { pathTube } from '../landmark-haicang.js';
import { litSurface, prism, signedArea } from '../scenery-mesh.js';
import { signCells, signPoint, signWidth, signHeight } from './huangcuo-sign-layout.js';

const panels = { front:'#c83e3a', back:'#707771', edge:'#ccc9b6' };
const truss = ['#4c6763','#3b5853','#667e76'];

function addLetter(batch, point, letter) {
  for(const rings of glyphs[letter]){
    const polygon=rings.map(ring=>ring.map(([u,y])=>[(u-.5)*signWidth,signHeight*(1-y)]));
    const [outline,...holes]=polygon;
    const asVectors=ring=>ring.map(([u,y])=>new Vector2(u,y));
    const vertices=polygon.flat();
    const front=.18, rear=-.27;
    for(const indices of ShapeUtils.triangulateShape(asVectors(outline),holes.map(asVectors))){
      const triangle=indices.map(i=>vertices[i]);
      if(signedArea(triangle)<0)triangle.reverse();
      batch.face(triangle.map(([u,y])=>point(u,y,front)),panels.front);
      batch.face(triangle.toReversed().map(([u,y])=>point(u,y,rear)),panels.back);
    }
    for(const [index,ring] of polygon.entries()){
      const edge=(signedArea(ring)>0)===(index===0)?ring:ring.toReversed();
      for(const [i,a] of edge.entries()){
        const b=edge[(i+1)%edge.length];
        batch.face([point(...a,rear),point(...b,rear),point(...b,front),point(...a,front)],panels.edge);
      }
    }
  }
}

function addFrame(batch, ground, point, along, base) {
  const pole=(u,depth)=>{
    const [x,z]=signPoint(along+u,depth);
    const y=ground(x,z);
    const pad=[[-.48,-.45],[.48,-.45],[.48,.45],[-.48,.45]]
      .map(([offset,shift])=>signPoint(along+u+offset,depth+shift));
    prism(batch,pad,Math.min(...pad.map(p=>ground(...p)))-.65,y+.17,'#9d9b86','#aaa992',litSurface.paleStone);
    return y+.11-base;
  };
  const beam=(a,b,width=.095,color=truss[0])=>
    pathTube(batch,[point(...a),point(...b)],width,color,4);
  const rim=signWidth/2+.13, front=-.52, rear=-4.7, top=signHeight-.07;
  for(const side of [-1,1]){
    const u=side*rim, toe=pole(u,front), heel=pole(u,rear);
    beam([u,toe,front],[u,top,front],.143);
    beam([u,heel,rear],[u,top,-1.35],.145,truss[1]);
    for(let i=1;i<=7;i++){
      const y=top*i/7, last=top*(i-1)/7;
      const depth=t=>rear+(-1.35-rear)*t/top;
      beam([u,y,front],[u,y,depth(y)],.082);
      beam([u,Math.max(toe,last),front],[u,y,depth(y)],.066,truss[1]);
    }
  }
  for(let i=0;i<=7;i++){
    const y=.32+(top-.32)*i/7;
    const next=.32+(top-.32)*(i+1)/7;
    beam([-rim,y,front],[rim,y,front],.092);
    if(i===7)continue;
    for(const [a,b] of [[-rim,0],[0,rim]]){
      beam([a,y,front],[b,next,front],.064,truss[2]);
      beam([b,y,front],[a,next,front],.064,truss[1]);
    }
  }
  beam([0,.32,front],[0,top,front],.106);
}

export function buildHuangcuoSign(batch,ground,obstacles) {
  const base=ground(...signPoint(0,0))+.26;
  for(const {letter,along} of signCells){
    const point=(u,y,depth)=>{
      const [x,z]=signPoint(along+u,depth);
      return [x,base+y,z];
    };
    addFrame(batch,ground,point,along,base);
    addLetter(batch,point,letter);
    obstacles.add([[-5.9,-4.95],[5.9,-4.95],[5.9,.3],[-5.9,.3]]
      .map(([u,d])=>signPoint(along+u,d)),base+signHeight);
  }
}
