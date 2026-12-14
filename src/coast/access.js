import {box} from '../scenery-mesh.js';
import {sections,pointAt,ribbon} from './geometry.js';
import {fixtures,addFixture} from '../city-night-lighting.js';
import {huandaoRoadHeightAt} from './carriageways.js';

// The elevated Linhai walk (OSM 1236365801) meets two ground-level paths here.
export const tianquanLanding=[129.9,5880.2];
const plazaPaths=[
  [tianquanLanding,[133.6,5885.2],[145.8,5890.9],[139.2,5913.8]],
  [tianquanLanding,[125.2,5890.6],[91.9,5890],[74.1,5888.1]],
];

// Tie the surveyed beach accesses into the visible landward path. Points
// beneath tree cover interpolate between the visible stretches.
export const beachPromenade=[
  [3418.3,3662.5],[3475,3650],[3516,3636],[3558,3616],[3590,3597],
  [3642,3576],[3671,3554],[3709,3524],[3736,3502],[3764,3479],[3806,3448],
  [3829,3422],[3848,3406],[3888,3378],[3926,3327],[3951.8,3247.4],
  [3993,3221],[4036,3216],[4070,3194],[4100,3154],[4121,3111],
  [4158,3074],[4188,3053],[4225,3032],[4260,2999],[4296,2965],
  [4326,2935],[4343,2911],[4348,2888],[4364,2859],
  [4433,2805],[4507,2755],[4571,2712],[4585.4,2699],[4612,2682],
  [4647,2660],[4677,2645],[4702,2639],[4727,2640],[4757,2643],
  [4767,2625],[4776,2609],[4783.2,2587.7],
];

function rock(batch,ground,x,z,rx,rz,angle,rise){
  const outline=[[1,.07],[.61,.79],[-.12,1],[-.86,.64],[-1,-.18],[-.47,-.87],[.36,-1],[.85,-.64]];
  const y=ground(x,z),cs=Math.cos(angle),sn=Math.sin(angle);
  const ring=(k,h)=>outline.map(([a,b],i)=>[x+k*(rx*a*cs-rz*b*sn),y+h*(.84+.16*Math.sin(i*2.4)),z+k*(rx*a*sn+rz*b*cs)]);
  const foot=ring(1,-.8),shoulder=ring(.84,rise*.61),top=ring(.49,rise);
  for(let i=0;i<foot.length;i++){
    const j=(i+1)%foot.length;
    batch.top([foot[i],foot[j],shoulder[j],shoulder[i]],'#978c79');
    batch.top([shoulder[i],shoulder[j],top[j],top[i]],i%3?'#c1b39c':'#b0a28e');
  }
  batch.top(top,'#c8bda9');
}

export function addCoastalAccess(paths,details,geo,lights,obstacles){
  const ground=(x,z)=>Math.max(.89,geo.roadTerrainAt(x,z));
  const landingLevel=Math.max(geo.roadTerrainAt(...tianquanLanding),geo.heightAt(...tianquanLanding))+.18;
  const plazaLevel=(x,z,f)=>landingLevel+(ground(x,z)+.55-landingLevel)*Math.min(1,f.distance/6);
  for(const line of plazaPaths)ribbon(paths,sections(line,2),-1.65,1.65,plazaLevel,'#c7bbaa');
  // The two ground paths branch from the same level as the flat end of the ramp.
  const [lx,lz]=tianquanLanding;
  paths.top(Array.from({length:12},(_,i)=>[lx+1.68*Math.cos(i*Math.PI/6),landingLevel,lz+1.68*Math.sin(i*Math.PI/6)]),'#c7bbaa');
  // The pale forecourt widens beside the access ramp and narrows at the curb.
  const plaza=sections([[134,5882],[145,5888],[154,5894],[165,5902],[175,5911]],2);
  for(let i=1;i<plaza.length;i++){
    const corners=[];
    for(const [f,order] of [[plaza[i-1],[-1,1]],[plaza[i],[1,-1]]]){
      const width=3.2+6*Math.sin(Math.PI*f.distance/plaza.at(-1).distance);
      for(const side of order)corners.push(pointAt(f,side*width,ground,.50));
    }
    paths.top(corners,'#cdbeaa');
  }
  for(const [x,z] of [[133,5886],[155,5901],[170,5913]]){
    const y=ground(x,z);
    box(details,x,z,.18,.18,y+.24,y+1.09,'#80857c','#e7dbc3');
    addFixture(lights,[x,y+1.1,z],fixtures.promenade);
  }
  const seaWalk=sections(beachPromenade,3);
  ribbon(paths,seaWalk,-1.55,1.55,ground,'#c6b69a',.54);
  // 2025-08-06 beach image shows separate pale outcrops with sand between.
  for(const [x,z,rx,rz,angle,h] of [[3764,3554,9,12,-.37,3.4],[3767,3543,7,9,-.38,2.3],
    [3773,3562,6,4,.61,1.6],[3776,3597,3.4,2,.13,.85],[3868,3475,7.5,2.5,.87,1.2],
    [3557,3675,5.6,3,.64,1.65]]){
    rock(details,ground,x,z,rx,rz,angle,h);
    obstacles.add([[x-rx,z-rz],[x+rx,z-rz],[x+rx,z+rz],[x-rx,z+rz]],ground(x,z)+h);
  }
  for(const [land,first,second,sea,marked] of [
    [[3919.2,3215.6],[3928.2,3225],[3939.4,3235.2],[3951.8,3247.4],false],
    [[4557.9,2659.6],[4567.8,2672.3],[4575.1,2683.6],[4585.4,2699],true]]){
    const line=sections([land,first,second,sea],.85);
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],x=(a.x+b.x)/2,z=(a.z+b.z)/2;
      if(huandaoRoadHeightAt(geo,x,z)===null){
        ribbon(paths,[a,b],-1.5,1.5,ground,'#bfb4a3',.50);
      }else if(marked&&i%2===0){
        ribbon(details,[a,b],-1.6,1.6,(px,pz)=>huandaoRoadHeightAt(geo,px,pz)??ground(px,pz)+.46,'#ddd8bf',.035);
      }
    }
  }
}
