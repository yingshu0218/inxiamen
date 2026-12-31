import { box, litSurface, prism, ringRect } from './scenery-mesh.js';
import { residentialWindowStyle } from './residential-courts.js';

const trim = '#e2d8c5', stone = '#ae9a82', parapet = '#f0e7d4';

// The arched frontage by the railway is a pair of concentric arcs. A
// centroid scale displaces the back of the inner arc into the courtyard.
function fanInset(ring, amount) {
  const half = ring.length / 2;
  return ring.map(([x,z], i) => {
    const [a,b] = ring[ring.length-1-i];
    const end = i % half;
    const d = end === 0 ? 1 : end === half-1 ? -1 : 0;
    const [c,e] = ring[i+d];
    return [x+(a-x)*amount/2+(c-x)*amount, z+(b-z)*amount/2+(e-z)*amount];
  });
}

export function curvedResidence(batch, building, bottom, base, top, level, seed) {
  const {rings:[ring], roof, x, z} = building;
  const fan = roof.crown === 'fan', near = level === 'near';
  if (level === 'far') {
    prism(batch,ring,bottom,top,fan ? '#a2acaa' : '#c5bcb0','#ada89c');
    return;
  }
  const center = ring.reduce(([u,v],[a,b]) => [u+a/ring.length,v+b/ring.length],[0,0]);
  const inset = k => fan ? fanInset(ring,k) :
    ring.map(([a,b]) => [a+(center[0]-a)*k,b+(center[1]-b)*k]);
  const lobby = base+4.28, deck = top-(fan ? 1.68 : 3.03);
  const facade = inset(fan ? .071 : .052);
  prism(batch,ring,bottom,base+.47,stone,null,litSurface.graniteFacing,seed);
  prism(batch,inset(.096),base+.47,lobby,'#789097',null,litSurface.shopfront,seed);
  prism(batch,ring,lobby-.14,lobby+.25,trim,trim);
  prism(batch,facade,lobby+.25,deck,fan ? '#82999b' : '#b3a797',null,
    fan ? litSurface.studioRibbon : residentialWindowStyle,seed);
  const tiers = Math.round((deck-lobby)/3.2);
  for (let i=1; i<tiers; i++) {
    if (!near && i%3) continue;
    const y = lobby+(deck-lobby)*i/tiers;
    prism(batch,ring,y-.12,y+(i%3 ? .14 : .29),i%3 ? trim : parapet,trim);
  }
  prism(batch,ring,deck-.5,deck,parapet,'#a6a39b',0,0,0,22);
  prism(batch,ring,deck,deck+.56,trim,parapet,0,0,0,0,[inset(.038)]);
  if (fan) {
    // The roof light follows the curve between the two parapets.
    const light = inset(.5);
    prism(batch,light,deck,top-.15,'#657674','#617b84',litSurface.railGlass,seed);
    for (let i=1; i<light.length/2-1; i++) {
      const [a,b] = light[i], [u,v] = light.at(-i-1);
      box(batch,(a+u)/2,(b+v)/2,Math.hypot(u-a,v-b),.21,top-.21,top,
        trim,parapet,0,0,Math.atan2(v-b,u-a));
    }
  } else {
    const yaw = roof.axisDeg*Math.PI/180;
    prism(batch,inset(.39),deck,deck+.44,'#868986','#878c87');
    box(batch,x,z,10.5,6.4,deck+.44,top,stone,trim,litSurface.crownMetal,seed,yaw);
    for (const k of [-1,1]) {
      const p = [x+8.3*k*Math.cos(yaw),z+8.3*k*Math.sin(yaw)];
      box(batch,...p,3.6,4.5,deck+.44,top-.97,'#9c9e96','#6b7675',0,0,yaw);
    }
  }
  if (!near) return;
  for (let i=0; i<ring.length; i++) {
    const [a,b] = ring[i], [u,v] = ring[(i+1)%ring.length];
    const [c,e] = facade[i], [d,f] = facade[(i+1)%ring.length];
    const yaw = Math.atan2(v-b,u-a);
    box(batch,(a+u+c+d)/4,(b+v+e+f)/4,.46,.4,bottom,lobby,stone,trim,0,0,yaw);
    if (fan || i%3===0)
      box(batch,(a+u+c+d)/4,(b+v+e+f)/4,.46,.4,lobby,deck-.21,trim,trim,0,0,yaw);
  }
}

// Long red-tiled wings. Recess the ground-floor shopfront and upstairs
// galleries, keeping the columns and eaves within the surveyed footprint.
export function galleryWing(batch, b, bottom, base, eaves, level, seed) {
  const ring = b.rings[0], yaw = b.roof.axisDeg*Math.PI/180;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const [x,z] = ring.reduce(([u,v],[a,d]) => [u+a/4,v+d/4],[0,0]);
  const span = 2*Math.min(...ring.map(([a,d])=>Math.abs(c*(a-x)+s*(d-z))))-.06;
  const depth = 2*Math.min(...ring.map(([a,d])=>Math.abs(c*(d-z)-s*(a-x))))-.06;
  const at = (u,v) => [x+c*u-s*v,z+s*u+c*v];
  const floor = base+4.58, upper = eaves-.28;
  const wall = ringRect(x,z,span-.28,depth-.94,yaw);
  prism(batch,ringRect(x,z,span-.42,depth-2.5,yaw),bottom,floor,'#749294',null,litSurface.shopfront,seed);
  prism(batch,wall,floor,upper,'#cdbba2',null,residentialWindowStyle,seed);
  prism(batch,ring,upper,eaves,parapet,null);
  const stories = Math.round((upper-floor)/3.17);
  for (let i=0; i<stories; i++) {
    const y=floor+i*(upper-floor)/stories;
    prism(batch,ring,y-(i ? .14 : .5),y+.12,i ? trim : stone,parapet);
  }
  const bays = Math.round(span/4.38);
  for (const side of [-1,1]) {
    for (let i=0; i<=bays; i++) {
      const u = (span-.64)*(i/bays-.5);
      box(batch,...at(u,side*(depth/2-.67)),.46,1.29,bottom,floor-.17,trim,trim,0,0,yaw);
      if (i%2===0 && level==='near') {
        box(batch,...at(u,side*(depth/2-.31)),.44,.56,floor,upper,trim,trim,0,0,yaw);
      }
    }
  }
}
