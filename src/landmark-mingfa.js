import { localFrame, paveFootprint, rect, up } from './landmark-forms.js';
import { litSurface, prism } from './scenery-mesh.js';

const roofGalleries = [
  { a:[-779,-221], b:[-799,-139], width:13, rise:3.1 },
  { a:[-700,-23], b:[-622,-23], width:15, rise:3.5 },
];

function barrelGallery(batch, index, roof, { a,b,width,rise }) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const length=Math.hypot(dx,dz), xy=localFrame(a,Math.atan2(dz,dx));
  const eave=roof+.52, panels=10;
  const p=(u,t)=>up(xy(u,width*(t-.5)),eave+rise*4*t*(1-t));
  prism(batch,rect(xy,length/2,0,length,width),roof,eave,
    '#9a9690',null,litSurface.crownMetal);
  for (let i=0;i<panels;i++) {
    const t0=i/panels, t1=(i+1)/panels;
    batch.top([p(0,t0),p(length,t0),p(length,t1),p(0,t1)],
      i%2 ? '#c6c7b9' : '#d8d8c6',litSurface.railRoof);
    for (const u of [0,length]) {
      const end=[p(u,t0),p(u,t1),up(xy(u,width*(t1-.5)),eave),
        up(xy(u,width*(t0-.5)),eave)];
      const face=i===0 ? end.slice(0,3) : i===panels-1 ? [end[0],end[1],end[3]] : end;
      batch.face(u===0 ? face : face.toReversed(),'#b8b9b1',litSurface.railEave);
    }
  }
  index.add(rect(xy,length/2,0,length,width),eave+rise);
}

function courtRim(batch, index, arc, centre, roof, width, rise, color) {
  const offset=(p,depth)=>{
    const dx=p[0]-centre[0], dz=p[1]-centre[1], length=Math.hypot(dx,dz);
    return [p[0]+dx*depth/length,p[1]+dz*depth/length];
  };
  for (let i=1;i<arc.length;i++) {
    const a=arc[i-1], b=arc[i];
    const ring=[offset(a,.18),offset(b,.18),offset(b,width),offset(a,width)];
    prism(batch,ring,roof+rise-.44,roof+rise,'#a4aeaa',color,litSurface.railEave);
    index.add(ring,roof+rise);
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const bays=Math.ceil(length/3.8);
    for (let bay=0;bay<bays;bay++) {
      const t=(bay+.5)/bays;
      const point=a.map((v,k)=>v+(b[k]-v)*t);
      const frame=localFrame(offset(point,.88),Math.atan2(point[1]-centre[1],point[0]-centre[0]));
      prism(batch,rect(frame,0,0,.58,.34),roof,roof+rise-.44,'#aab7b1',null,litSurface.crownMetal);
    }
  }
}

export function buildMingfaRoofAndEntry(batch, geo, index, signs, wing, roof) {
  for (const gallery of roofGalleries) barrelGallery(batch,index,roof,gallery);
  // The roof edges run along the two existing voids; the plaza centers remain open.
  const facade=wing.rings[0];
  courtRim(batch,index,facade.slice(0,20),[-763,-66],roof,4.25,2.9,'#b7bdb1');
  courtRim(batch,index,facade.slice(92,104),[-643,-163],roof,3.8,2.1,'#d7d8cb');

  const front=[[-741,41.4],[-725,41.5],[-647,36.3],[-623,34.6],
    [-622,44.8],[-648,48.5],[-722,51.8],[-741,52]];
  const level=(x,z)=>geo.heightAt(x,z)+.24;
  paveFootprint(batch,front,level,'#aaa69b');
  const door=[-682,38.65], entry=localFrame(door,-.068);
  const canopy=rect(entry,0,2.35,27,4.6);
  const ceiling=level(...door)+5.7;
  prism(batch,canopy,ceiling-.57,ceiling,'#858c87','#bfc0b1',litSurface.railEave);
  index.add(canopy,ceiling);
  signs.push({label:'明发商业广场',a:entry(-10.5,4.69),b:entry(10.5,4.69),
    y:ceiling-.49,height:.43,ink:'#eee6d6'});
}
