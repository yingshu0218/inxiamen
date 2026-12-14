import {ribbon} from '../../measured-path.js';
import {pathTube} from '../../landmark-haicang.js';
import {litSurface} from '../../scenery-mesh.js';
import {xiagangPavingLevel} from '../../xiagang-layout.js';
import {railEnds,railSeamBlend,xiagangRailSeam} from './rail-layout.js';

const brick='#aa7b65', archStone='#a29a87';
function portal(batch,end,geo,lamps,obstacles){
  const at=(s,w,y)=>[end.x+s*end.ux-w*end.uz,end.floor+y,end.z+s*end.uz+w*end.ux];
  const inner=a=>[2.45*Math.cos(a),2.35+2.55*Math.sin(a)];
  const ring=(a)=>[3.04*Math.cos(a),2.35+3.05*Math.sin(a)];
  function panel(s0,s1,w0,w1,h0,h1,tone){
    batch.face([at(s0,w0,h0),at(s1,w1,h0),at(s1,w1,h1),at(s0,w0,h1)],tone,litSurface.graniteFacing);
  }
  for(const side of [-1,1]){
    panel(0,0,side*2.45,side*3.04,-.25,2.35,archStone);
    panel(0,0,side*3.04,side*7.2,-1,5.74,end.id==='west'?'#8f8878':'#958778');
    panel(-7,.4,side*6.9,side*6.4,-.55,2.6,'#817b6c');
  }
  for(let i=0;i<18;i++){
    const a=i*Math.PI/18,b=(i+1)*Math.PI/18;
    const [u,v]=inner(a),[w,y]=inner(b),[p,q]=ring(a),[r,t]=ring(b);
    batch.top([at(-.10,u,v),at(-.10,w,y),at(-.10,r,t),at(-.10,p,q)],i%3?'#aaa18e':'#b4aa97',litSurface.graniteFacing);
    batch.face([at(0,u,v),at(9,u,v),at(9,w,y),at(0,w,y)],'#524c43',litSurface.graniteFacing);
    batch.face([at(0,p,q),at(0,r,t),at(0,w,5.74),at(0,u,5.74)],'#8e8372',litSurface.graniteFacing);
    batch.face([at(9,u,v),at(9,w,y),at(9,0,.03)],'#252620');
  }
  for(const side of [-1,1])panel(0,9,side*2.45,side*2.45,.02,2.35,'#5d5147');
  batch.face([at(9,-2.46,-.4),at(9,2.46,-.4),at(9,2.46,2.36),at(9,-2.46,2.36)],'#292822');
  // Top ties the visible portal to the cut. The full historical bore is underground.
  batch.top([at(-.12,-7.2,5.74),at(1.6,-7.2,5.74),at(1.6,7.2,5.74),at(-.12,7.2,5.74)],'#9e9887');
  const capY=(s,w)=>{
    const p=at(s,w,0),ground=geo.roadTerrainAt(p[0],p[2]);
    return Math.max(5.74,ground-end.floor+.06);
  };
  for(let s=1.6;s<14;s+=1.55)for(let w=-7.2;w<7.15;w+=1.8){
    const t=s+1.55,u=w+1.8;
    batch.top([at(s,w,capY(s,w)),at(t,w,capY(t,w)),at(t,u,capY(t,u)),at(s,u,capY(s,u))],
      '#626c51');
  }
  // The September work changed the tunnel's previously timber walk to stone.
  for(let s=0;s<9;s+=.36)for(let i=0;i<12;i++){
    const w=-2.36+.395*i;
    const tone=i===0||i===11?'#96735f':(Math.round(s/.36)+i)%3?'#8b8880':'#918d84';
    batch.top([at(s,w,.08),at(s+.35,w,.08),at(s+.35,w+.383,.08),at(s,w+.383,.08)],tone);
  }
  for(const s of [2.4,6.3])lamps.add(...at(s,0,4.44),'#f3e0b0',.49);
  obstacles.add([at(-.12,-7.2,0),at(-.12,7.2,0),at(1.6,7.2,0),at(1.6,-7.2,0)].map(([x,,z])=>[x,z]),end.floor+5.74);
}

export function buildHongshanRailway(batch,geo,lamps,obstacles){
  for(const end of railEnds){
    const surface=(x,z,station)=>{
      const t=Math.max(0,Math.min(1,station/27));
      const terrain=geo.roadTerrainAt(x,z), deck=terrain+.36+.16*t;
      const height=Math.max(deck,end.floor+.08+(deck-end.floor-.08)*t);
      const seam=railSeamBlend(end,station);
      return seam ? height+(xiagangPavingLevel(geo,x,z)-.035-height)*seam : height;
    };
    const line=end.path.sections(2);
    const paving=line.map(p=>{
      const seam=railSeamBlend(end,p.s);
      const scale=1+seam*(xiagangRailSeam.width/5.6-1);
      return {...p,rx:scale*(p.rx+seam*(xiagangRailSeam.rx-p.rx)),rz:scale*(p.rz+seam*(xiagangRailSeam.rz-p.rz))};
    });
    // The outdoor traces are mapped as paved. Their weathered warm-grey
    // tone stays distinct from the renewed module inside the mouth.
    ribbon(batch,paving,-2.8,2.8,surface,end.id==='west'?'#9d9283':'#ae9b86');
    const edging=end.id==='west' ? paving.filter(p=>end.path.length-p.s>=2) : paving;
    for(const side of [-1,1]){
      const pts=line.map(p=>[p.x+p.rx*side*.72,surface(p.x+p.rx*side*.72,p.z+p.rz*side*.72,p.s)+.085,p.z+p.rz*side*.72]);
      pathTube(batch,pts,.048,'#60584d',4);
      ribbon(batch,edging,side*2.56-.14,side*2.56+.14,(x,z,station)=>surface(x,z,station)+.03,brick);
    }
    const lineFrame=s=>{
      const p=end.path.sample(s);
      return {...p,rx:-p.uz,rz:p.ux,s};
    };
    for(let s=1;s<end.path.length;s+=1.9){
      const a=lineFrame(s),b=lineFrame(s+.18);
      ribbon(batch,[a,b],-1.10,1.10,(x,z,station)=>surface(x,z,station)+.020,'#817b6b');
    }
    portal(batch,end,geo,lamps,obstacles);
  }
}
