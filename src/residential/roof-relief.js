import { DataTexture, LinearFilter, RedFormat } from 'three';
import { appearanceSeed } from '../city-volume-mesh.js';
import { residentialFacades } from '../residential-facades.js';
import { residentialWindowStyle } from '../residential-courts.js';
import { litSurface } from '../scenery-mesh.js';
import catalog from './roof-relief.json' with {type:'json'};

// Wall, roof and skyline vertices are distinct even where two houses touch.
// Use the same per-house finish across levels, retaining the district palette.
function finish(row) {
  const [, x, z, c, s, u, v] = row;
  const seed = Math.fround(appearanceSeed(x / 2, z / 2));
  const tone = appearanceSeed(x / 2 + 19, z / 2 - 31);
  return { seed, x:x / 2, z:z / 2, c,s,u,v, roof:.64 + .52*tone, wall:.91 + .17*tone };
}

function tint(color, i, factor) {
  for(let k=i;k<i+3;k++) color[k]=Math.min(255,Math.round(color[k]*factor));
}

export function decodeRoofRelief(bytes) {
  const n = new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
  const {version, revision, width, height, scale, tiles} = JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+n)));
  if(version!==1 || revision!==catalog.revision || width!==catalog.width || height!==catalog.height ||
      scale!==.8 || width*height!==bytes.length-4-n || !tiles)
    throw Error('住宅屋面与街区版本不符');
  const field=bytes.subarray(4+n);
  const texture = new DataTexture(field,width,height,RedFormat);
  texture.magFilter=texture.minFilter=LinearFilter;
  texture.needsUpdate=true;

  // Sample just inside each wall, away from the coping. Continue the
  // darker wing down the facade without moving its surveyed windows.
  function wallShade(home, position, normal, i) {
    const x=(position[i]+position[i+6])*.5-home.x-1.35*normal.getX(i/3);
    const z=(position[i+2]+position[i+8])*.5-home.z-1.35*normal.getZ(i/3);
    const u=Math.floor(home.u+scale*(home.c*x+home.s*z));
    const v=Math.floor(home.v+scale*(home.c*z-home.s*x));
    return field[v*width+u]<19 ? .78 : 1;
  }

  return {revision,texture,
    supports(manifest,limit=Infinity) {
      if(revision!==manifest.revision || width>limit || height>limit)return false;
      return manifest.tiles.every(tile=>{
        const rows=tiles[tile.id];
        return Array.isArray(rows) && rows.length===tile.near.records &&
          rows.every(row=>Number.isInteger(row) ? row>=3 :
            Array.isArray(row) && (row.length===7 || row.length===9) && row.every(Number.isFinite) &&
            Number.isInteger(row[0]) && row[0]>=3);
      });
    },
    // The skyline packet stores floor, wall head and roof, in that order,
    // for every corner including holes. Its indices remain immutable.
    shadeSkyline(id, geometry, from, end) {
      const color=geometry.attributes.color.array;
      const p=geometry.attributes.position.array, uv=geometry.attributes.homeUV?.array;
      const index=geometry.index.array;
      let i=index[from]*3;
      const limit=end===index.length ? color.length : index[end]*3;
      const corners=tiles[id].reduce((sum,row)=>sum+(typeof row==='number'? row : row[0]),0);
      if(i+9*corners!==limit)return;
      for(const row of tiles[id]){
        if(typeof row==='number'){i+=row*9;continue;}
        const home=finish(row), {wall,roof}=home;
        for(const end=i+9*row[0];i<end;i+=9){
          tint(color,i,wall*.49);
          tint(color,i+3,wall);
          tint(color,i+6,roof);
          if(uv){
            // u=0 is reserved for walls, (0,0) for unmodified surfaces.
            // The second wall coordinate is its height relative to the foot.
            const j=i/3*2, dx=p[i]-home.x, dz=p[i+2]-home.z;
            uv[j+1]=128;
            uv[j+3]=Math.round((p[i+4]-p[i+1]+1)*65535/512);
            uv[j+4]=Math.round((home.u+scale*(home.c*dx+home.s*dz))*65535/width);
            uv[j+5]=Math.round((home.v+scale*(home.c*dz-home.s*dx))*65535/height);
          }
        }
      }
    },
    // Use the existing batch UVs only on flat decks. The walls keep their
    // surveyed storey pitch. Roof rooms above the main deck keep their own UVs.
    forTile(id, level) {
      const homes=new Map();
      for(const row of tiles[id])if(Array.isArray(row)){
        const home=finish(row);
        const mid=level==='mid' && row.length===9;
        const key=mid ? Math.fround(appearanceSeed(row[7]/2, row[8]/2)) : home.seed;
        homes.set(key,home);
      }
      return geometry=>{
        const {position,normal,uv,surfaceData,color}=geometry.attributes;
        const p=position.array,d=surfaceData.array,q=uv.array,rgb=color.array;
        let seed,home;
        let wing=1;
        for(let i=0,j=0;i<p.length;i+=3,j+=2){
          if(seed!==d[j+1]){
            seed=d[j+1];
            home=homes.get(seed);
          }
          if(!home)continue;
          const kind=d[j];
          if(kind===1 || kind===residentialWindowStyle ||
              (kind>=residentialFacades.low && kind<=residentialFacades.tower)){
            // prism() writes each wall as four vertices, starting at its foot.
            if(q[j]===0 && q[j+1]===0)wing=wallShade(home,p,normal,i);
            tint(rgb,i,home.wall*wing*(q[j+1]===0 ? .49 : 1));
            home.top=Math.max(home.top??-Infinity,p[i+1]);
          }else if((kind===22 || kind===0) && p[i+1]===home.top && Math.abs(normal.getY(i/3))>.999){
            tint(rgb,i,home.roof);
            const dx=p[i]-home.x, dz=p[i+2]-home.z;
            d[j]=litSurface.residentialRoof;
            q[j]=(home.u+scale*(home.c*dx+home.s*dz))/width;
            q[j+1]=(home.v+scale*(home.c*dz-home.s*dx))/height;
          }
        }
      };
    }
  };
}

export async function readRoofRelief(limit=Infinity) {
  if(catalog.width>limit || catalog.height>limit)return null;
  try{
    const response=await fetch(catalog.url);
    if(!response.ok)throw Error('HTTP '+response.status);
    let bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes[0]===31 && bytes[1]===139){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    }
    return decodeRoofRelief(bytes);
  }catch(error){
    console.warn('使用原有住宅屋面',error);
    return null;
  }
}
