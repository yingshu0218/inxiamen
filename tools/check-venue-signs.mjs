import assert from 'node:assert/strict';
import {Group} from 'three';
import {addVenueSigns} from '../src/venue-signs.js';

const original=globalThis.document;
try {
  for(const [count,limit] of [[1,4096],[17,4096],[72,8192],[72,2048],[129,4096]]){
    const group=new Group(), ink='#ffeedd', centres=new Map();
    let sx=1,sy=1;
    const context={
      scale(x,y){sx=x;sy=y;},
      measureText(label){return {width:label.length*113};},
      fillText(label,x,y){centres.set(label,[x*sx,y*sy]);},
    };
    globalThis.document={createElement:()=>({getContext:()=>context})};
    const signs=Array.from({length:count},(_,i)=>({
      label:(i%2?'厦门地标长名称测试':'招牌')+i,ink,a:[i,0],b:[i+1,0],y:20,height:1,
    }));
    const {texture}=addVenueSigns(group,[...signs,signs[0]],limit);
    const {width,height}=texture.image;
    assert(width>0 && height>0 && Math.max(width,height)<=limit);
    if(count===72 && limit===8192)assert.deepEqual([width,height],[3072,3072]);
    assert.equal(centres.size,count);
    assert.equal(group.children.length,1);
    const {geometry}=group.children[0], uv=geometry.attributes.uv;
    assert.equal(uv.count,(count+1)*4);
    const unique=new Set();
    for(const [i,{label}] of [...signs,signs[0]].entries()){
      const [x,y]=centres.get(label);
      const left=uv.getX(4*i), right=uv.getX(4*i+1);
      const low=uv.getY(4*i), high=uv.getY(4*i+2);
      assert(0<=left && left<x/width && x/width<right && right<=1);
      assert(0<=low && low<1-y/height && 1-y/height<high && high<=1);
      assert(Math.abs((left+right)*width/2-x)<.01);
      assert(Math.abs((high-low)*height-128*sy)<.01);
      unique.add([left,right,low,high].join(','));
    }
    assert.equal(unique.size,count);
    console.log({count,limit,width,height});
    texture.dispose();
    geometry.dispose();
    group.children[0].material.dispose();
  }
} finally {
  if(original===undefined)delete globalThis.document;
  else globalThis.document=original;
}
