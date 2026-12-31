import {readFileSync as read} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {BufferAttribute,BufferGeometry,Mesh,MeshStandardMaterial} from 'three';
import {setSkylineRanges} from '../src/streaming/skyline-ranges.js';
import {decodePlanes} from '../src/streaming/byte-planes.js';
import assert from 'node:assert/strict';
const packet=JSON.parse(read('src/streaming/skyline.json'));
const bytes=Buffer.from(decodePlanes(gunzipSync(read('public'+packet.url))));
const n=bytes.readUInt32LE(0);
const {regions,tiles,farTriangles}=JSON.parse(bytes.subarray(4,n+4));
const materials=[new MeshStandardMaterial()];
let cases=0,mostSpans=0,indices=0,bytesSaved=0;
for(const {id,indices:[offset,length],short} of regions){
  const g=new BufferGeometry();
  const original=new (short?Uint16Array:Uint32Array)(bytes.buffer,bytes.byteOffset+n+4+offset,length);
  g.setIndex(new BufferAttribute(original,1));
  const mesh=new Mesh(g,materials[0]);
  const cells=tiles.filter(t=>t[0]===id).map(([,from,end])=>({from,end}));
  indices+=length;bytesSaved+=original.byteLength;
  let last=0;
  for(const item of cells){assert.equal(item.from,last);last=item.end;}
  assert.equal(last,length);
  for(let mask=0;mask<2**cells.length;mask++){
    let count=0;
    for(const [i,tile] of cells.entries()){
      tile.visible=!!(mask&(1<<i));
      if(tile.visible)count+=tile.end-tile.from;
    }
    setSkylineRanges({mesh,tiles:cells},materials);
    const spans=Array.isArray(mesh.material)?g.groups:[g.drawRange];
    mostSpans=Math.max(mostSpans,spans.length);
    assert.equal(mesh.visible,count!==0);
    assert.equal(spans.reduce((sum,r)=>sum+r.count,0),count);
    for(const {from,end,visible} of cells){
      if(from===end)continue;
      const drawn=spans.reduce((sum,s)=>sum+Math.max(0,Math.min(end,s.start+s.count)-Math.max(from,s.start)),0);
      assert.equal(drawn,visible?end-from:0);
    }
    assert.equal(g.index.array,original);assert.equal(g.index.version,0);
    cases++;
  }
}
assert.equal(indices,farTriangles*3);
console.log(JSON.stringify({regions:regions.length,tiles:tiles.length,cases,farTriangles,mostSpans,bytesSaved,indexWrites:0},null,2));
