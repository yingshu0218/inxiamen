// Package the reviewed far footprints and exact roof-contact records from XM-009.
// The client never opens all near/mid building files to discover the skyline.
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {Buffer} from 'node:buffer';
import {Color} from 'three';
import {createHash} from 'node:crypto';
import {openWorld} from './streaming-headless-world.mjs';
const manifest=JSON.parse(readFileSync('public/geo/city-blocks/manifest.json'));
const world=await openWorld(process.cwd(),false);
const {geo}=world;
const target='public/geo/city-stream';
mkdirSync(target,{recursive:true});
try{
  const {drawCityVolume}=await world.load('src/city-volume-mesh.js');
  const bytes=[],tileStats=[];
  const uint=n=>{if(!Number.isSafeInteger(n)||n<0)throw Error('Bad unsigned '+n);
    while(n>=128){bytes.push((n&127)|128);n=Math.floor(n/128);}bytes.push(n);};
  const sint=n=>uint(n<0?-n*2-1:n*2);
  function read(tile,tier){
    const file=readFileSync('public'+tile[tier].url);
    const data=JSON.parse(gunzipSync(file));
    if(data.id!==tile.id || data.level!==tier || file.length!==tile[tier].bytes)throw Error('Stale '+tile.id);
    return data.records;
  }
  function ringKey(points){
    const q=points.map(([x,z])=>[Math.round(x*1000),Math.round(z*1000)]);
    let first=0;
    for(let i=1;i<q.length;i++)if(q[i][0]<q[first][0] || q[i][0]===q[first][0] && q[i][1]<q[first][1])first=i;
    const next=q[(first+1)%q.length],prev=q[(first+q.length-1)%q.length];
    const sign=next[0]<prev[0] || next[0]===prev[0] && next[1]<=prev[1]?1:-1;
    return q.map((_,i)=>q[(first+q.length+i*sign)%q.length]);
  }
  const palette=new Map();
  function colorId(color){
    if(!palette.has(color))palette.set(color,palette.size);
    return palette.get(color);
  }
  uint(2);uint(manifest.tiles.length);
  for(const tile of manifest.tiles){
    const rings=[], keys=new Map();
    function ringId(r){
      const q=ringKey(r),key=q.join(';');
      if(!keys.has(key)){keys.set(key,rings.length);rings.push(q);}
      return keys.get(key);
    }
    // Use the very same terrain as the live visual mesh. This also includes
    // local foreshore and port grading that the older island-only export omits.
    const near=read(tile,'near'), farRows=read(tile,'far');
    const collision=[], far=[], skipFaces={face(){},top(){},indexedSurface(){}};
    const collisionIndex={add(outer,height,holes=[]){collision.push({ids:[outer,...holes].map(ringId),height});}};
    for(const [i,volume] of farRows.entries()){
      drawCityVolume(skipFaces,near[i],geo,collisionIndex,'near');
      const heights=near[i].rings[0].map(([x,z])=>geo.heightAt(x,z)).sort((a,b)=>a-b);
      volume.ground=[heights[0],near[i].datum??heights[heights.length>>1]];
      let roof,wall;
      drawCityVolume({face(p,c){wall=c;},top(p,c){roof=c;}},volume,geo,{add(){}},'far');
      if(!roof || !wall)continue;
      const [low,grade]=volume.ground;
      far.push({ids:volume.rings.map(ringId), top:grade+volume.height,
        floor:volume.base>0?grade+volume.base:low-.65,roof:colorId(roof),wall:colorId(wall)});
    }
    uint(rings.length);
    const [tx,tz]=tile.grid.map(i=>i*manifest.cellMeters);
    for(const ring of rings){
      const halfMetres=ring.every(([x,z])=>x%500===0 && z%500===0);
      uint(ring.length*2+Number(halfMetres));
      const divisor=halfMetres?500:1;
      let x=tx*1000,z=tz*1000;
      for(const [px,pz] of ring){sint((px-x)/divisor);sint((pz-z)/divisor);x=px;z=pz;}
    }
    function refs(ids){uint(ids.length);for(const id of ids)uint(id);}
    uint(collision.length);
    for(const r of collision){refs(r.ids);sint(Math.round(r.height*10000));}
    uint(far.length);
    for(const b of far){refs(b.ids);sint(Math.round(b.floor*100));sint(Math.round(b.top*100));uint(b.wall);uint(b.roof);}
    tileStats.push({id:tile.id,far:far.length,collision:collision.length,rings:rings.length});
  }
  const packed=gzipSync(Buffer.from(bytes),{level:9});
  const hash=createHash('sha256').update(packed).digest('hex').slice(0,12);
  const name=manifest.revision+'-'+hash+'.gz';
  const suffix='.'+process.pid+'.pending';
  writeFileSync(target+'/'+name+suffix,packed);
  renameSync(target+'/'+name+suffix,target+'/'+name);
  // The full producer manifest remains available for audit. Only the used tiers are listed at runtime.
  const runtime={version:2,revision:manifest.revision,cellMeters:manifest.cellMeters,url:'/geo/city-stream/'+name,
    colors:[...palette.keys()].map(c=>new Color(c).toArray().map(v=>Math.round(v*255))),
    tiles:manifest.tiles.map(({id,grid,bounds,maxY,near,mid})=>({id,grid,bounds,maxY,near,mid}))};
  writeFileSync(target+'/manifest.json'+suffix,JSON.stringify(runtime));
  renameSync(target+'/manifest.json'+suffix,target+'/manifest.json');
  console.log({revision:manifest.revision,tiles:tileStats.length,bytes:packed.length,manifest:JSON.stringify(runtime).length,
    far:tileStats.reduce((n,t)=>n+t.far,0),collision:tileStats.reduce((n,t)=>n+t.collision,0)});
}finally{await world.close();}
