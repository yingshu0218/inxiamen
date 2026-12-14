import { ellipse, localFrame, paveFootprint, rect } from './landmark-forms.js';
import { litSurface, prism } from './scenery-mesh.js';

function volume(batch,index,ring,lo,hi,wall,roof,style) {
  prism(batch,ring,lo,hi,wall,roof,style,.37,0,22);
  index.add(ring,hi);
}

// Metal divisions follow the glazing plane so the diagonal folds read from the coast.
function roofStrip(batch,a,b,y,width,color) {
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  const nx=-dz/length*width/2,nz=dx/length*width/2;
  batch.top([[a[0]+nx,y,a[1]+nz],[b[0]+nx,y,b[1]+nz],
    [b[0]-nx,y,b[1]-nz],[a[0]-nx,y,a[1]-nz]],color);
}

function plantScreens(batch,index,xy,u,v,span,depth,top) {
  volume(batch,index,rect(xy,u,v,span,depth),top,top+1.35,'#a4aaa6','#979f9e',litSurface.crownMetal);
  for(let k=-span/2+1;k<span/2;k+=2.2)
    roofStrip(batch,xy(u+k,v-depth*.45),xy(u+k,v+depth*.45),top+1.38,.28,'#cad0c8');
}

// The lower wing steps back on one side above the stone podium.
export function drawPlazaNorth(batch,index,ring,sill,floor,top) {
  const xy=localFrame([6419,-982],.19);
  for(const [outline,lo,hi] of [[ring,sill,floor+39],
    [rect(xy,0,-4,46,65),floor+39,floor+62],[rect(xy,0,-9,46,55),floor+62,top]]) {
    volume(batch,index,outline,lo,hi,'#718a96','#a5ada8',litSurface.office);
  }
  plantScreens(batch,index,xy,0,-13,26,8,top);
}

export function drawPlazaFront(batch,index,ring,sill,top) {
  // Full-height glazed shops below the stone cladding return along the street.
  prism(batch,ring,sill,sill+4.1,'#729399',null,litSurface.shopfront);
  prism(batch,ring,sill+4.1,top,'#b9b4a6','#b5b2a5',litSurface.graniteMall,.3,0,22);
  const a=ring[8],b=ring[9],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  const normal=[dz/len,-dx/len];
  const at=(t,depth)=>[a[0]+dx*t+depth*normal[0],a[1]+dz*t+depth*normal[1]];
  const bay=[at(.18,-.1),at(.78,-.1),at(.76,1.4),at(.54,2.3),at(.20,1.4)];
  volume(batch,index,bay,sill+6.2,top-1.1,'#7a949d','#aeb4b0',litSurface.office);
  index.add(ring,top);
}

export function windowMullions(batch,ring,sill,top,spacing,color) {
  for(let i=0;i<ring.length;i++) {
    const a=ring[i],b=ring[(i+1)%ring.length];
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),count=Math.ceil(length/spacing);
    for(let j=1;j<count;j++) {
      const u=j/count,x=a[0]+dx*u+dz/length*.13,z=a[1]+dz*u-dx/length*.13;
      const wx=dx/length*.17,wz=dz/length*.17;
      batch.face([[x-wx,sill,z-wz],[x-wx,top,z-wz],[x+wx,top,z+wz],[x+wx,sill,z+wz]],color);
    }
  }
}

export function addEastRoof(batch,index,building,top) {
  switch(building.detail) {
    case 'fliport': {
      const north=localFrame([4688,-1519],-.48);
      plantScreens(batch,index,north,0,0,42,8,top);
      const south=localFrame([4673,-1429],.12);
      volume(batch,index,rect(south,0,0,12,28),top,top+1.25,'#b4babe','#e4e4da',litSurface.crownMetal);
      break;
    }
    case 'roundHall': {
      const xy=localFrame([4950,-1266]);
      const outer=ellipse(xy,0,0,13,11,32), inner=ellipse(xy,0,0,9,7.7,32);
      prism(batch,outer,top,top+2.2,'#afb8b6','#dad9ca',litSurface.railGlass,.4,0,22,[inner]);
      index.add(outer,top+2.2,[inner]);
      break;
    }
    case 'eastRoof57':
    case 'eastRoof59': {
      const east=building.detail==='eastRoof59';
      const xy=localFrame(east?[5708,-1329]:[5620,-1364],.35);
      // Sunken central service court between the north and south roof bars.
      for(const v of [-17,17]) plantScreens(batch,index,xy,0,v,east?39:43,7.5,top);
      volume(batch,index,rect(xy,5,0,12,7),top,top+2.6,'#a6a49a','#c6c2b4',litSurface.crownMetal);
      break;
    }
    case 'coastHotel': {
      const xy=localFrame([6664,-1568],-.18);
      plantScreens(batch,index,xy,0,0,32,5,top);
      break;
    }
    case 'hotelBallroom': {
      const xy=localFrame([6677,-1527],-.20);
      volume(batch,index,rect(xy,0,0,32,52),top,top+2.4,'#b9b2a0','#d2c8ae',litSurface.crownMetal);
      for(let v=-22;v<25;v+=5) roofStrip(batch,xy(-15,v),xy(15,v),top+2.44,.32,'#b4ac99');
      break;
    }
    case 'plazaAtrium': {
      // The commercial roof turns between the two office volumes.
      const spine=[[6445,-948],[6449,-937],[6448,-924],[6444,-913],[6446,-900],[6454,-891]];
      const left=spine.map(([x,z])=>[x-5,z]),right=spine.map(([x,z])=>[x+5,z]);
      const rim=[...left,...right.toReversed()];
      volume(batch,index,rim,top,top+1.8,'#879a9c','#86a5ad',litSurface.railGlass);
      for(let i=1;i<left.length;i++) {
        roofStrip(batch,left[i-1],right[i],top+1.85,.52,'#d4d7cd');
        roofStrip(batch,right[i-1],left[i],top+1.85,.52,'#d4d7cd');
      }
      break;
    }
    case 'plazaTower': {
      const xy=localFrame([6402,-897],.17);
      for (const [u,v,height] of [[-9,3,.95],[9,-3,1.8]]) {
        const cap=rect(xy,u,v,16,38);
        volume(batch,index,cap,top,top+height,'#748a90','#9ba9a8',litSurface.crownMetal);
        for(let n=-15;n<=15;n+=6)roofStrip(batch,xy(u-6,v+n),xy(u+6,v+n),top+height+.03,.45,'#c5cdca');
      }
      break;
    }
  }
}

export function drawParkCourts(batch,geo) {
  const turf=(x,z)=>geo.heightAt(x,z)+.28;
  const xy=localFrame([4746,-1490],.15);
  const pool=[[-6,-10],[1,-12],[7,-8],[9,-2],[7,8],[1,13],[-5,12],[-8,5],[-8,-4]];
  paveFootprint(batch,pool.map(([u,v])=>xy(u*1.19,v*1.16)),turf,'#cec8af',2);
  paveFootprint(batch,pool.map(([u,v])=>xy(u,v)),(x,z)=>turf(x,z)+.12,'#618f9c',2);
  // Footway below the south-facing fan of No. 4; both side courtyards stay open.
  const garden=[[4919,-1324],[4939,-1332],[4956,-1336],[4975,-1337],[4990,-1333],[5004,-1327],
    [5003,-1323],[4988,-1329],[4974,-1333],[4957,-1332],[4940,-1328],[4921,-1320]];
  paveFootprint(batch,garden,turf,'#c0bba9',2);
}
