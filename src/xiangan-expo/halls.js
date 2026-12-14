import { rect, up } from '../landmark-forms.js';
import { litSurface as mat, mix, prism } from '../scenery-mesh.js';
import { expoGround as floor, expoPoint as xy } from './layout.js';

export const vertex = (u, v, y) => up(xy(u, v), y);
export const footprint = (a, b, c, d) => rect(xy, (a+b)/2, (c+d)/2, b-a, d-c);
export function box(mesh, a, b, c, d, low, high, wall, roof = wall, style = 0) {
  const ring=footprint(a,b,c,d);
  prism(mesh,ring,low,high,wall,roof,style);
  if(roof && low>floor+1)mesh.face(ring.map(p=>up(p,low)),wall);
}

const silver = '#cecdc6', vermilion = '#cd664a', trim = '#b2aaa0';

function roofHeight(h, s, t) {
  // Hall 1 shows two sharp gables on the long west face. Standard hall ridges
  // face the loading aprons, turning up more sharply at their ends.
  if (h.number === 1) {
    const distance = Math.min(Math.abs(t-.34),Math.abs(t-.59));
    const crest = Math.max(0,1-distance/.31);
    const seam = 1.5*Math.max(0,1-distance/.006);
    return floor+20+12*crest**3+3*Math.abs(2*s-1)**3-seam;
  }
  const ridge = (1-Math.abs(2*s-1))**3;
  const tip = Math.abs(2*t-1)**2;
  return floor+17+ridge*(7.5+7.5*tip)+2.4*tip+1.6*Math.abs(2*s-1)**4;
}

function roofPoint(h, s, t) {
  const x = mix(h.left+.38,h.right-.38,s);
  const scallop = 1.8*Math.sin(Math.PI*s)**2;
  const v = mix(h.inner,h.outer,t) + Math.sign(h.outer-h.inner)*(2*t-1)*scallop;
  return vertex(x,v,roofHeight(h,s,t));
}

function roofSections(h, tier) {
  const n = tier===0 ? 4 : tier===1 ? 8 : 12;
  const ss = Array.from({length:n+1},(_,i)=>i/n);
  // Silver-to-vermilion transition undulates along the whole bank of roofs.
  const transition = s => h.number===1 ? .59 :
    (h.number<8 ? .43+.12*Math.cos((mix(h.left,h.right,s)+80)*Math.PI/495)
      : .43+.075*Math.cos((mix(h.left,h.right,s)-380)*Math.PI/550));
  // Use two separately parameterized surfaces so the color boundary is shared
  // even where it crosses a chosen sampling station.
  const cuts = h.number===1 ? [[0,.16,.334,.34,.346,.47,.584,.59],[.59,.596,.77,1]] : null;
  const ts = s => cuts ? [...cuts[0],...cuts[1].slice(1)] :
    [...new Set([0,.08,.28,.34,transition(s),.60,.78,.94,1])].sort((a,b)=>a-b);
  const spans = (s, band) => cuts ? cuts[band] :
    (band===0 ? [0,.5,1].map(t=>t*transition(s)) : [0,.36,.78,1].map(t=>mix(transition(s),1,t)));
  return {ss, spans, ts};
}

function wallBetween(mesh, a, b, y, color, surface) {
  const length = Math.hypot(a[0]-b[0],a[2]-b[2]);
  mesh.face([[a[0],y,a[2]],a,b,[b[0],y,b[2]]],color,surface,0,
    [[0,0],[0,a[1]-y],[length,b[1]-y],[length,0]]);
}

export function drawHall(mesh, h, tier, first, index, signs) {
  const {left,right,inner,outer,number} = h;
  const v0=Math.min(inner,outer), v1=Math.max(inner,outer), width=right-left;
  const {ss,spans,ts}=roofSections(h,tier);
  const envelope = footprint(left+1.8,right-1.8,v0+1.8,v1-1.8);
  prism(mesh,envelope,floor-.2,floor+9,'#c7c4bb',null,mat.paleStone);
  // The clerestory is set behind the flashing. Its upper edge follows the roof.
  function edge(a,b) {
    wallBetween(mesh,a,b,Math.min(a[1],b[1])-1.3,trim,0);
    const low=p=>[p[0],p[1]-1.25,p[2]];
    wallBetween(mesh,low(a),low(b),floor+8.9,'#566975',mat.hallWindow);
  }
  for (let i=1;i<ss.length;i++) {
    const a=ss[i-1], b=ss[i];
    for (let band=0;band<2;band++) {
      const l=spans(a,band),r=spans(b,band);
      for(let j=1;j<l.length;j++) mesh.top([
        roofPoint(h,a,l[j-1]),roofPoint(h,b,r[j-1]),roofPoint(h,b,r[j]),roofPoint(h,a,l[j]),
      ],band===0?vermilion:silver, mat.studioRoof, .16);
    }
    for (const t of [0,1]) edge(roofPoint(h,a,t),roofPoint(h,b,t));
    if(first) {
      // Narrow bands retain different crown/eave clearance in the flight roof index.
      const cuts=ts(.5);
      for(let j=1;j<cuts.length;j++) {
        const t=cuts[j-1], q=cuts[j];
        const roofBand=[roofPoint(h,a,t),roofPoint(h,b,t),roofPoint(h,b,q),roofPoint(h,a,q)];
        index.add(roofBand.map(([x,,z])=>[x,z]),Math.max(...roofBand.map(p=>p[1])));
      }
    }
  }
  for(const s of [0,1]) {
    const cuts=ts(s);
    for(let i=1;i<cuts.length;i++) edge(roofPoint(h,s,cuts[i-1]),roofPoint(h,s,cuts[i]));
  }
  if(number!==1 && ![7,11].includes(number)) {
    // Mapped dark pairs along the valley between neighbouring roofs.
    for(const [a,b] of [[.08,.46],[.55,.93]]) {
      const glass=(s,t)=>{const p=roofPoint(h,s,t);p[1]+=.22;return p;};
      mesh.top([glass(.94,a),glass(.998,a),glass(.998,b),glass(.94,b)],'#52616a',mat.railGlass);
    }
  }
  const out=Math.sign(outer-inner), mid=(left+right)/2;
  if (tier) {
    for(const [v,normal] of [[inner,-out],[outer,out]]) {
      const side=v-normal*1.6;
      const bays = tier===2?10:5;
      for(let i=0;i<bays;i++) {
        const u=left+width*(i+.5)/bays;
        const service=v===outer && number<8;
        const w=service?5.4:3.6;
        box(mesh,u-w,u+w,side-.22,side+.22,floor+.12,floor+(service?5.7:4.4),
          service?'#7b8182':'#4c6875',null,service?mat.ribbedReturn:mat.railGlass);
        if(tier===2) box(mesh,u-w-.45,u+w+.45,Math.min(side,side+normal*1.35),
          Math.max(side,side+normal*1.35),floor+5.9,floor+6.15,'#afada3');
      }
    }
    if(number>=8) {
      // The bay-side frontage adjoins the Yangfan One shopping promenade.
      // Keep its second-floor gallery above an open ground-floor colonnade.
      box(mesh,left+2,right-2,outer-1.6,outer+6.6,floor+5.25,floor+5.85,'#baafa0','#d3cabc');
      for(let u=left+5;u<right-2;u+=12) {
        box(mesh,u-.38,u+.38,outer+4.8,outer+5.5,floor,floor+5.28,'#ccc6b8');
        box(mesh,u,u+8.8,outer-1.59,outer-1.36,floor+6,floor+8.25,'#647b80',null,mat.shopfront);
      }
    }
    if(number===5) {
      // The CACLP visitor plan singles out the north entrance in hall 5.
      const centre=585;
      box(mesh,centre-12,centre+12,outer-5.8,outer+1.6,floor+5.9,floor+6.6,'#aeb4b1');
      box(mesh,centre-9.5,centre+9.5,outer+1.48,outer+1.72,floor+.1,floor+5.85,
        '#526a78',null,mat.railGlass);
      for(const u of [centre-11,centre+11])box(mesh,u-.35,u+.35,outer-5.3,outer-4.6,floor,floor+5.9,'#c7c7ba');
    }
    if(number===1) {
      const c=left-1;
      for(let j=0;j<41;j++) {
        const t=(j+.5)/41,v=mix(inner,outer,t);
        box(mesh,c-.15,c+.45,v-.21,v+.21,floor+9,roofHeight(h,0,t)-1.4,'#c1c5c6');
      }
      for(const y of [10.5,13.3,16.1])box(mesh,c-.2,c+.45,-193,-177,floor+y,floor+y+.64,'#dddcd5');
      // West gable insignia, visible below the split apex in the Nov 16 photograph.
      for(const [color,profile] of [
        ['#aa2c44',[[-196,22.0,22.35],[-192,20.7,21.5],[-188,20.4,21.65],[-184,21.5,22.9],[-181,24,24.5]]],
        ['#354e86',[[-181,23.8,24.5],[-180,20.8,21.9],[-177,20.1,20.8],[-175,20.4,21],[-173,19.7,20.3]]],
      ]) for(let j=1;j<profile.length;j++) {
        const [v0,y0,h0]=profile[j-1],[v1,y1,h1]=profile[j];
        mesh.face([vertex(c-.32,v0,floor+y0),vertex(c-.32,v0,floor+h0),
          vertex(c-.32,v1,floor+h1),vertex(c-.32,v1,floor+y1)],color);
      }
    }
  }
  if(first) {
    const v=inner-out*1.92;
    signs.push({label:number+'号馆',a:xy(mid-4*out,v),b:xy(mid+4*out,v),
      y:floor+7.1,height:2.1,ink:'#f4ede0'});
    if(number===1)signs.push({label:'厦门国际博览中心',a:xy(left-1.4,-177),b:xy(left-1.4,-201),
      y:floor+7,height:1.75,ink:'#f3ede1'});
  }
}
