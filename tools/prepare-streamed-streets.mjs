// Regenerate after changing street alignments, terrain grading or shoreline clipping.
import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {openWorld} from './streaming-headless-world.mjs';
const world=await openWorld(process.cwd(),false);
try {
  const {load,geo,runway,three}=world;
  const [{islandStreetRecords},{buildLandmarks},{airportFrame},{buildStreetBatches,visualStreetRecord},{LampBatch,ObstacleIndex}]
    =await Promise.all(['island-road-surface','scenery-landmarks','airport-layout','scenery-streets','scenery-mesh'].map(n=>load('src/'+n+'.js')));
  const root='public/geo/street-stream/';
  mkdirSync(root,{recursive:true});
  const bytes=readFileSync('public/geo/urban-streets.json');
  const all=islandStreetRecords(JSON.parse(bytes).roads);
  const core=[],visual=[],cells=new Map(), groundEnds=[], bridgeEnds=new Set();
  for(const r of all){
    if(visualStreetRecord(r)) visual.push(r);
    else {
      if(!r.way)core.push(r);
      if(r[1]&1 || r[2]>0)for(const i of [3,r.length-2])bridgeEnds.add(r[i]+','+r[i+1]);
    }
  }
  for(const r of visual){
    const points=[];
    for(let i=3;i<r.length;i+=2)points.push([r[i],r[i+1]]);
    const key=points[Math.floor(points.length/2)].map(v=>Math.floor(v/1024)).join(',');
    const tile=cells.get(key)??{id:key,bounds:[Infinity,Infinity,-Infinity,-Infinity],near:true,mid:false,rows:[]};
    cells.set(key,tile);tile.rows.push(r);tile.mid ||= r[0]>=0;
    for(const [x,z] of points){
      tile.bounds=[Math.min(tile.bounds[0],x),Math.min(tile.bounds[1],z),Math.max(tile.bounds[2],x),Math.max(tile.bounds[3],z)];
    }
    for(const i of [3,r.length-2])if(bridgeEnds.delete(r[i]+','+r[i+1]))groundEnds.push([r[i],r[i+1]]);
  }
  const far=new three.Group(),material=new three.MeshStandardMaterial();
  const roads=buildLandmarks(far,geo,material,new LampBatch(),new ObstacleIndex(),[],material,[]);
  const corners=[];
  const veg={add(quad){for(const [x,,z] of quad)corners.push(x,z);},blocks(){return false;}};
  const batch=buildStreetBatches(new three.Group(),geo,visual,material,airportFrame(runway),new LampBatch(),roads,{vegetation:veg,visualOnly:true});
  for(const ignored of batch){}
  const assets=[];
  function save(stem,data){
    const hash=createHash('sha256').update(data).digest('hex').slice(0,12);
    const name=stem+'-'+hash+'.gz';
    // Different zlib releases may compress the same content differently.
    if(existsSync(root+name) && gunzipSync(readFileSync(root+name)).equals(data))return name;
    const temp=root+name+'.'+process.pid+'.pending';
    writeFileSync(temp,gzipSync(data,{level:9}));renameSync(temp,root+name);return name;
  }
  for(const {rows,...tile} of cells.values()){
    tile.file=save('roads-'+tile.id,Buffer.from(JSON.stringify(rows)));assets.push(tile);
  }
  // This index affects tree crowns only. Thirty-two samples per metre give
  // < 2.3 cm planar error; car/plane contact uses the original physics surfaces.
  const encoded=[], previous=[0,0];
  for(let i=0;i<corners.length;i++){
    const axis=i%2, value=Math.round(corners[i]*32), delta=value-previous[axis];
    previous[axis]=value;
    let u=(delta<<1)^(delta>>31);
    while(u>=128){encoded.push((u&127)|128);u>>>=7;}
    encoded.push(u);
  }
  const mask=save('clearance',Buffer.from(encoded));
  const coreFile=save('surface',Buffer.from(JSON.stringify(core)));
  const temp=root+'manifest.'+process.pid+'.pending';
  writeFileSync(temp,JSON.stringify({version:1,core:coreFile,mask,coordinates:corners.length,groundEnds,tiles:assets}));
  renameSync(temp,root+'manifest.json');
  console.log({core:core.length,visual:visual.length,tiles:assets.length,quads:corners.length/8});
}finally{await world.close();}
