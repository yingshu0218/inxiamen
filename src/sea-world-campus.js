import survey from './sea-world-survey.json' with { type: 'json' };
import { ellipse, localFrame, paveFootprint, rect, up } from './landmark-forms.js';
import { groundY, litSurface, prism, signedArea } from './scenery-mesh.js';
import { measuredPath } from './old-town-layout.js';

export const seaCampusVolumes = survey.volumes;
export const seaSite5 = survey.site5;

const key = rings => rings.map(ring => ring.join(';')).join('|');
const replacements = new Map(survey.retire.map(({ rings, keep }) => [key(rings), keep]));

export function seaWorldFootprintPieces({ rings }) {
  const [x,z] = rings[0][0];
  if (x >= -5640 && x <= -4980 && z >= -1840 && z <= -737) return replacements.get(key(rings));
}

function solid(batch,index,ring,bottom,top,wall,roof,style) {
  prism(batch,ring,bottom,top,wall,roof,style,.4,0,22);
  index.add(ring,top);
}

function facade(batch,ring,floor,top,kind) {
  const boundary=signedArea(ring)>0?ring:ring.toReversed();
  for(let i=0;i<boundary.length;i++){
    const a=boundary[i],b=boundary[(i+1)%boundary.length];
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<3)continue;
    const bays=Math.max(1,Math.round(length/(kind==='six'?5.1:4.5)));
    for(let k=1;k<bays;k++){
      const x=a[0]+dx*k/bays+dz/length*.13,z=a[1]+dz*k/bays-dx/length*.13;
      const ux=dx/length*.13,uz=dz/length*.13;
      batch.face([[x-ux,floor,z-uz],[x-ux,top,z-uz],[x+ux,top,z+uz],[x+ux,floor,z+uz]],'#acb9b6');
    }
  }
}

function campusTower(batch,index,{ring,height,kind,base},level) {
  const tower=['a','b','c','d','six'].includes(kind);
  const top=level+height,lower=level+base-.38;
  const color=kind==='six'?'#688490':kind==='d'?'#799094':kind==='b'?'#6a8b93':'#83989a';
  if(tower){
    solid(batch,index,ring,lower,top-.82,color,null,litSurface.office);
    solid(batch,index,ring,top-.82,top,'#aeb9b5','#aaa99f',litSurface.crownMetal);
    facade(batch,ring,lower+.8,top-.9,kind);
    const roof={
      a:[-5071,-1668,16,31,.15],b:[-5185,-1515,16,31,.10],
      d:[-5255,-1074,13,19,.15],six:[-5359,-998,10,15,.15],
    }[kind];
    if(roof){
      const [x,z,width,depth,yaw]=roof;
      solid(batch,index,rect(localFrame([x,z],yaw),0,0,width,depth),
        top,top+1.65,'#9ca9a8','#c6c5b6',litSurface.crownMetal);
    }
    if(kind==='six'){
      const side=ring.reduce((best,p,i)=>{
        const q=ring[(i+1)%ring.length];
        return Math.hypot(q[0]-p[0],q[1]-p[1])>Math.hypot(best[1][0]-best[0][0],best[1][1]-best[0][1])?[p,q]:best;
      },[ring[0],ring[1]]);
      const [a,b]=side,dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
      const panel=(t,y)=>[a[0]+t*dx+.27*dz/length,y,a[1]+t*dz-.27*dx/length];
      for(const y of [level+38,level+106]){
        batch.face([panel(0,y),panel(0,y+1.9),panel(1,y+1.9),panel(1,y)],'#909e9d',litSurface.crownMetal);
      }
      batch.face([panel(.43,level+20),panel(.43,top-2),panel(.56,top-2),panel(.56,level+20)],
        '#526d77',litSurface.office,.40,[[0,0],[0,135],[6,135],[6,0]]);
      const helipad=localFrame([-5344,-990],.15);
      const disc=ellipse(helipad,0,0,8,7.2,24);
      batch.top(disc.map(p=>up(p,top+.036)),'#74958a');
      for(const [u,v,w,d] of [[-1.6,0,.28,3.4],[1.6,0,.28,3.4],[0,0,3.2,.28]]){
        batch.top(rect(helipad,u,v,w,d).map(p=>up(p,top+.06)),'#e2e5d3');
      }
    }
  }else{
    solid(batch,index,ring,lower,top-2.0,'#859a9e',null,litSurface.shopfront);
    solid(batch,index,ring,top-2,top,'#c1b9a9','#a5a99d',litSurface.graniteFacing);
  }
}

export function buildSeaCampus(batch,geo,index) {
  const bases = new Map();
  const plot={a:'aPodium',b:'bPodium',d:'dPodium',six:'sixPodium'};
  for(const volume of seaCampusVolumes) {
    const y=volume.ring.map(p=>groundY(geo,...p)).sort((a,b)=>a-b);
    const level=bases.get(plot[volume.kind])??y[0];
    bases.set(volume.kind,level);
    campusTower(batch,index,volume,level);
  }
  // Depict the cleared/working parcel and low construction platforms; the
  // awarded residential design has no above-ground volume documented here.
  const grade=(x,z)=>groundY(geo,x,z)+.22;
  // The ground atlas carries the different soils, haul lanes and slab joints here.
  // Low concrete surfaces follow the last dated view; their exposed extent
  // after the demolition monitoring contract is estimated.
  for(const [x,z,width,depth] of [[-5333,-1382,67,41],[-5346,-1308,75,35],
    [-5359,-1196,74,41],[-5370,-1104,78,40]]){
    const frame=localFrame([x,z],.135);
    const pad=rect(frame,0,0,width,depth);
    paveFootprint(batch,pad,(x,z)=>grade(x,z)+.20,'#b9b9ad',1);
    for(const v of [-10,0,10])paveFootprint(batch,rect(frame,0,v,width-9,.17),
      (x,z)=>grade(x,z)+.23,'#a1a395',0);
  }
  const rows=measuredPath([...seaSite5,seaSite5[0]]).sections(10);
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],va=grade(a.x,a.z),vb=grade(b.x,b.z);
    batch.face([[a.x,va,a.z],[a.x,va+2.02,a.z],[b.x,vb+2.02,b.z],[b.x,vb,b.z]],
      i%3?'#7c8986':'#9aa8a0',litSurface.crownMetal);
  }
}

export function seaStreetFront(batch,base,border,signs) {
  const path=measuredPath(border);
  const at=(s,y,out=.32)=>{
    const p=path.sample(s);
    return [p.x+p.uz*out,base+y,p.z-p.ux*out];
  };
  const glass='#75979d',metal='#bfcbca';
  // The road side alternates angled silver panels and glazed entrance cuts.
  for(const [lo,hi] of [[26,103],[111,189],[201,264],[322,389],[398,455],[464,549]]) {
    const bays=Math.ceil((hi-lo)/5),span=(hi-lo)/bays;
    for(let i=0;i<bays;i++){
      const a=lo+i*span,b=a+span,top=23.3,foot=7.5+i%4*.22;
      batch.face([at(a,foot),at(a,top,.47),at(b,top,.47),at(b,foot)],
        i%4?'#a7b7b7':'#a0b0b0',litSurface.crownMetal);
      batch.face([at(a,foot,.48),at(a+.17,top,.51),at(a+.31,top,.51),at(a+.18,foot,.48)],metal);
    }
  }
  for(const s of [108,294,448]){
    const a=s-8,b=s+8,top=s===294?21:17;
    batch.face([at(a,2.2,.77),at(a,top,.77),at(b,top,.77),at(b,2.2,.77)],glass,
      litSurface.railGlass,.5,[[0,0],[0,top],[16,top],[16,0]]);
    for(const e of [a,b])batch.face([at(e-.32,2,.91),at(e-.32,top+.65,.91),
      at(e+.37,top+.65,.91),at(e+.37,2,.91)],metal);
    batch.face([at(a,top,.91),at(a,top+.65,.91),at(b,top+.65,.91),at(b,top,.91)],metal);
    batch.top([at(a,4.85,0),at(b,4.85,0),at(b,4.85,2.55),at(a,4.85,2.55)],'#bac3bd',22);
  }
  const sign=[at(244,16,.67),at(211,16,.67)];
  signs.push({label:'厦门海上世界',a:[sign[0][0],sign[0][2]],b:[sign[1][0],sign[1][2]],y:base+16,height:2.45,ink:'#f2e8d3'});
}

export function seaRoofAtriums(batch,index,roof) {
  const sections=[
    {frame:localFrame([-5435,-1603],1.72),span:38,width:15,rise:2.5},
    {frame:localFrame([-5467,-1408],1.72),span:39,width:16,rise:2.7},
    {frame:localFrame([-5475,-1347],1.72),span:31,width:14,rise:2.3},
  ];
  for(const {frame,span,width,rise} of sections){
    const side=(u,v,y)=>up(frame(u,v),roof+y);
    const start=-span/2,end=span/2;
    const plan=rect(frame,0,0,span,width);
    prism(batch,plan,roof,roof+.42,'#b8b8a6',null);
    for(const w of [-width/2,width/2]){
      batch.top([side(start,w,.42),side(end,w,.42),side(end,0,rise),side(start,0,rise)],
        '#7899a0',litSurface.railGlass,.6);
      batch.face([side(start,w,.42),side(start,0,rise),side(start,0,.42)],'#9cb1b3',litSurface.railGlass);
      batch.face([side(end,0,.42),side(end,0,rise),side(end,w,.42)],'#9cb1b3',litSurface.railGlass);
      for(let u=start+1;u<=end;u+=3.5)batch.top([side(u,w,.46),side(u+.15,w,.46),
        side(u+.15,0,rise+.04),side(u,0,rise+.04)],'#ccd2ca',litSurface.crownMetal);
    }
    index.add(plan,roof+rise);
  }
  const frame=localFrame([-5449,-1478],-.145);
  const oval=ellipse(frame,0,0,14.6,19.65,36);
  solid(batch,index,oval,roof,roof+2.8,'#648b8e','#638385',litSurface.railGlass);
  for(let u=-12;u<=12;u+=3){
    const v=19.5*Math.sqrt(1-(u/14.6)**2);
    batch.top(rect(frame,u,0,.15,2*v).map(p=>up(p,roof+2.83)),'#a9b8b0');
  }
}
