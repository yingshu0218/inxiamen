import { groundY, litSurface, prism } from './scenery-mesh.js';
import { rect, up } from './landmark-forms.js';
import { exhibitionPoint as xy } from './venue-layout.js';

// Coordinates in the hall frame; +u faces the sea. See the 2025-08-06
// orthophoto and the Stone Fair exterior elevations in the acceptance record.
const stone = '#e0ded1';
const panel = '#cad0cd';
const glazing = '#688995';
function slab(batch, ring, bottom, top, wall, roof, style = 0, roofStyle = 0) {
  prism(batch, ring, bottom, top, wall, roof, style, .32, 0, roofStyle, [], 0);
}
function box(batch, u, v, w, d, bottom, top, wall, roof, style, roofStyle) {
  slab(batch, rect(xy,u,v,w,d), bottom, top, wall, roof, style, roofStyle);
}

const north = [[-250,-188,-322,-238],[-187,-117,-322,-238],[-116,-18,-322,-238],
  [-17,28,-322,-243],[30,71,-321,-238]];
const south = [[-272,-143,215,305],[-141,-72,246,305],[-69,87,251,307]];
const pairedA = [[-270,-158,78,115],[-270,-158,119,166]];
const pairedB = [[-268,-158,-165,-111],[-268,-158,-105,-49]];
const seaEnd = [[122,167,251,307]];
const roofFields = [north,south,pairedA,pairedB,seaEnd];

// One slab per surveyed metal field; the roof slope runs down to the valley
// between adjacent panels. The two A7/A8 end bays follow the clipped footprint.
export function hallRoof(batch, index, eave, tier) {
  for (const [k,[a,b,c,d]] of roofFields[index].entries()) {
    const ring=rect(xy,(a+b)/2,(c+d)/2,b-a,d-c);
    const tint=index===0 && k===3?'#acb8ca':index===1 && k===2?'#bcbfb4':'#e0dfd5';
    slab(batch,ring,eave,eave+.42,panel,null);
    const ridge=(c+d)/2, left=a, right=b;
    for (const v of [c,d]) {
      const corners=[[left,v,.42],[right,v,.42],[right,ridge,1.8],[left,ridge,1.8]];
      batch.top(corners.map(([u,z,h])=>up(xy(u,z),eave+h)),tint,litSurface.railRoof);
    }
    for (const u of [left,right]) {
      const pts=[[u,c,.42],[u,ridge,1.8],[u,d,.42]].map(([x,z,h])=>up(xy(x,z),eave+h));
      batch.face(u===left?pts.toReversed():pts,panel);
    }
  }
  if(index===4) {
    const clipped=[[175,251],[199,251],[218,279],[218,307],[175,307]].map(p=>xy(...p));
    slab(batch,clipped,eave,eave+1.55,panel,'#deddd3',0,litSurface.railRoof);
  }
  if(index===1 && tier>0) for(const u of [-42,7,53]) {
    box(batch,u,281,13,22,eave+.42,eave+2.7,'#959e9a','#a7b3b0',litSurface.ribbedReturn);
  }
}

export function plazaHallFront(batch, geo, u, v, facing, base, tier) {
  // A1's north and B1's south facades face each other across the paved court.
  // Continuous high glass with a lower, narrower door canopy.
  box(batch,u,v+facing*.58,105,1.5,base+.1,base+15.2,glazing,panel,litSurface.railGlass);
  box(batch,u,v+facing*3,84,5.3,base+6.0,base+6.55,stone,panel,litSurface.railEave);
  for(let offset=-36;offset<=36;offset+=12) {
    const foot=groundY(geo,...xy(u+offset,v+facing*4.8))-.35;
    box(batch,u+offset,v+facing*4.8,.65,.65,Math.min(foot,base),base+6,stone,null);
    if(tier===2) box(batch,u+offset,v+facing*1.52,6,.45,base+.15,base+3.45,
      '#647981','#c2c6c1',litSurface.shopfront);
  }
}

// West and east edges of the two open-sided rain galleries in front of C1–5.
// The paired runs stop on either side of the C3 entrance axis.
export const gallerySections = [
  [[-153,-138,-178],[-149,-133,-157],[-146,-129,-121],[-143,-125,-77],[-142,-124,-36]],
  [[-142,-124,72],[-143,-125,111],[-145,-128,154],[-149,-133,181],[-154,-139,195]],
];
export function rainGalleries(batch, geo, obstacles, tier) {
  for(const rows of gallerySections) {
    const y=Math.max(...rows.map(([a,b,v])=>groundY(geo,...xy((a+b)/2,v))))+5.9;
    for(let i=1;i<rows.length;i++) {
      const [a,b,v]=rows[i-1],[c,d,w]=rows[i];
      const ring=[[a,v],[b,v],[d,w],[c,w]].map(p=>xy(...p));
      // Shared section ends are interior; emit only the two outside fascias.
      const bottom=ring.map(p=>up(p,y)), top=ring.map(p=>up(p,y+.62));
      batch.top(top,'#dbd9cc',litSurface.railRoof);
      batch.face(bottom,'#b6b7b0');
      for(const edge of [1,3,...(i===1?[0]:[]),...(i===rows.length-1?[2]:[])]) {
        const next=(edge+1)%4;
        batch.face([bottom[edge],top[edge],top[next],bottom[next]],stone,litSurface.railEave);
      }
      obstacles.add(ring,y+.62);
      const n=tier===0?1:Math.ceil((w-v)/12);
      for(let j=0;j<n;j++) {
        const t=(j+.5)/n,z=v+(w-v)*t;
        for(const u of [a+(c-a)*t+1.45,b+(d-b)*t-1.45]) {
          box(batch,u,z,.77,.77,groundY(geo,...xy(u,z))-.32,y,stone,null,litSurface.portico);
        }
      }
    }
  }
}

export function seaEntrance(batch, geo, base, tier, obstacles) {
  const edge=[[202,252],[224,281],[222,316]];
  const outer=edge.map(([u,v],i)=>[u+(i===0?3.5:5),v-(i===0?3:0)]);
  for(let i=1;i<edge.length;i++) {
    const ring=[edge[i-1],outer[i-1],outer[i],edge[i]].map(p=>xy(...p));
    for(const h of [6.4,11.4])
      slab(batch,ring,base+h,base+h+.5,stone,panel,litSurface.railEave);
    obstacles.add(ring,base+11.9);
    const count=tier===2?4:2;
    for(let j=0;j<count;j++) {
      const t=(j+.5)/count;
      const [a,b]=outer[i-1],[c,d]=outer[i];
      const u=a+(c-a)*t-1,v=b+(d-b)*t;
      box(batch,u,v,.85,.85,groundY(geo,...xy(u,v))-.4,base+11.4,stone,null);
    }
  }
}

export function tiledPlaza(batch, geo, c3Level, a1Level, b1Level) {
  // The actual arrival strip is across a driveway west of these pavers. Stop
  // on the forecourt side of it, leaving the planted median and road exposed.
  const us=[-282,-266,-250,-234,-218,-202,-186,-170,-154,-138,-122,-104];
  const vs=[-36,-30,-21,-8,5,18,31,44,57,65,72];
  const clamp=x=>Math.min(1,Math.max(0,x));
  const pt=(u,v)=>{
    const p=xy(u,v),ground=groundY(geo,...p)+.22;
    const c3=clamp((u+122)/16.5);
    // The part beside A1/B1 blends up to its two thresholds only across their facade widths.
    const beside=clamp((u+282)/10)*clamp((-150-u)/10);
    const a=beside*clamp((v-65)/7),b=beside*clamp((-30-v)/6);
    return up(p,ground+c3*(c3Level-ground)+a*(a1Level-ground)+b*(b1Level-ground));
  };
  const faces=(a,b,c,d,color)=>batch.top([pt(a,c),pt(b,c),pt(b,d),pt(a,d)],color,litSurface.railPlaza);
  for(let i=1;i<us.length;i++) for(let j=1;j<vs.length;j++) {
    const a=us[i-1], b=us[i], c=vs[j-1], d=vs[j];
    faces(a,a+.6,c,d,'#aba89e');
    faces(a+.6,b,c,c+.55,'#aba89e');
    faces(a+.6,b,c+.55,d,(i+j)%3===0?'#cbc6b8':'#c3beb0');
  }
}
