// Check the actual terrain/chart pair used at startup and on fallback.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openWorld} from './streaming-headless-world.mjs';
import survey from '../src/coast/haitian.json' with {type:'json'};
import terrain from '../src/streaming/terrain-base.json' with {type:'json'};

const read=path=>JSON.parse(readFileSync(path));
for(const name of ['court-base','volume-index']){
  assert.equal(read('src/streaming/'+name+'.json').terrain,terrain.url);
}
const main=read('public/geo/islands.json').xiamen, {bank,floats}=survey;
const start=main.findIndex(([x,z])=>x===bank[0][0]&&z===bank[0][1]);
assert(start>=0);
assert.deepEqual(main.slice(start,start+bank.length),bank);

const openChannel=[[-5360,-2200],[-5121,-2206],[-4915,-2352],[-4707,-2533],
  [-4557,-2660],[-4440,-2739],[-4367,-2787],[-4262,-2891]];
const dry=[[-5093,-2368],[-4917,-2483],[-4661,-2741],[-4380,-2806],[-4392,-2815],
  [-4192,-2916],[-4904,-2466],[-4955,-2191],[-4965,-2187]];
let raw;
for(const packed of [false,true]){
  const world=await openWorld(process.cwd(),false,{packed});
  try{
    const {geo}=world;
    const field=geo.coastTexture.image.data;
    if(packed){
      assert(geo.selectTerrain,'unexpected fallback');
      assert.deepEqual(field,raw);
    }else raw=field;
    let count=0;
    function water(x,z){
      assert(!geo.onMainland(x,z),'channel blocked at '+[x,z]);
      assert(geo.coastDistance(x,z)<0,'positive distance in channel at '+[x,z]);
      count++;
    }
    for(const [i,a] of openChannel.slice(1).entries()){
      const b=openChannel[i];
      for(let j=0;j<=24;j++)water(a[0]+(b[0]-a[0])*j/24,a[1]+(b[1]-a[1])*j/24);
    }
    for(const [x,z] of floats)water(x,z);
    for(const [x,z] of dry){
      assert(geo.onMainland(x,z),'opening on dry land at '+[x,z]);
      assert(geo.coastDistance(x,z)>0,'negative shore sample at '+[x,z]);
      assert(geo.islandSurfaceHeightAt(x,z)>.12,'terrain under water at '+[x,z]);
    }
    console.log(packed?'packed':'fallback',count,'water points and',dry.length,'dry points');
  }finally{await world.close();}
}
