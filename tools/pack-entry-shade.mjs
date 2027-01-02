// Generate the second mip of three numeric survey fields (occlusion, cover,
// proximity). Keep the same UV boundaries and average in linear space.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';

const source='/scenery/island-shade.webp';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const raw=execFileSync('convert',['public'+source,'-depth','8','rgb:-'],{maxBuffer:64*1024*1024});
const side=4096, size=side/4;
assert.equal(raw.length,side*side*3);
const planes=Buffer.alloc(size*size*3);
for(let channel=0;channel<3;channel++){
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let sum=0;
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)
      sum+=raw[((4*y+i)*side+4*x+j)*3+channel];
    planes[(channel*size+y)*size+x]=Math.round(sum/16);
  }
}
const data=gzipSync(planes,{level:9});
const url='/scenery/entry-shade-'+hash(data).slice(0,12)+'.gz';
writeFileSync('public'+url,data);
writeFileSync('src/streaming/entry-shade.json',JSON.stringify({
  source,sha256:hash(readFileSync('public'+source)),url,size,
})+'\n');
console.log(url,data.length);
