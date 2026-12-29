import { box, litSurface, prism, ringRect, TAU } from './scenery-mesh.js';
import { residentialWindowStyle } from './residential-courts.js';

// Surveyed rectangular and round-ended roofs. All relief is contained below
// the same height used for collision, skyline and the distant silhouette.
export function drawCoastalTower(batch, building, bottom, base, top, level, seed) {
  const {rings: [ring], roof: {axisDeg, crown}, x, z} = building;
  const school = crown === 'school', slab = crown === 'slab';
  const round = crown === 'round', court = round || crown === 'square';
  const frame = crown === 'grid' || slab;
  const glass = school ? '#c4b6a0' : slab ? '#c1b2a0' : frame ? '#8798a0' :
    round ? '#627f8b' : '#758c97';
  const trim = school || slab ? '#ddd2bc' : '#ccd0cb';
  const roof = court ? '#91a5a0' : school ? '#8e8880' : '#b8b9b0';
  if (level === 'far') {
    prism(batch, ring, bottom, top, frame ? '#a7afaf' : glass, roof);
    return;
  }

  const near = level === 'near';
  const lobby = base + (school ? 2.6 : 4.6);
  const deck = top - (court ? .82 : school ? 1.25 : 2.84);
  const shoulder = deck - (school ? .48 : 1.55);
  const style = school ? litSurface.studioRibbon : slab ? residentialWindowStyle : litSurface.office;
  prism(batch, ring, bottom, lobby, '#948f85', null, litSurface.graniteFacing, seed);
  prism(batch, ring, lobby, shoulder, glass, null, style, seed);
  prism(batch, ring, shoulder, deck, trim, roof, litSurface.crownMetal, seed, 0, 22);

  const angle = axisDeg * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const offset = (u, v) => [x+c*u-s*v, z+s*u+c*v];
  const local = ring.map(([a,b])=>[(a-x)*c+(b-z)*s,(b-z)*c-(a-x)*s]);
  const width = 2*Math.max(...local.map(p=>p[0]));
  const depth = 2*Math.max(...local.map(p=>p[1]));
  const inset = scale => ring.map(([u,v])=>[x+(u-x)*scale,z+(v-z)*scale]);
  prism(batch,ring,deck,deck+.46,trim,trim,0,0,0,0,[inset(.966)]);
  if (crown === 'band' || round) {
    // Recessed glass behind paired pale transfer bands.
    for (const fraction of [.33,.67]) {
      const y = lobby + (shoulder-lobby)*fraction;
      prism(batch, inset(1.009), y, y+.73, trim, trim);
    }
  }
  if (near && (frame || court)) {
    // Set the blades astride each face. On curved ends the existing short
    // edges provide one blade per panel, without projecting over corners.
    for (let i=0; i<ring.length; i++) {
      const [a,b] = ring[i], [u,v] = ring[(i+1)%ring.length];
      const span = Math.hypot(u-a,v-b), yaw = Math.atan2(v-b,u-a);
      const count = Math.max(1,Math.round(span/(slab ? 6.2 : 3.65)));
      for (let j=0; j<count; j++) {
        const t = (j+.5)/count;
        box(batch,a+t*(u-a),b+t*(v-b),slab ? 1.25 : .38,.48,lobby,shoulder,
          trim,trim,0,0,yaw);
      }
    }
  }
  if (court) {
    const radius = Math.min(width, depth)*.337;
    const outline = (r, y) => Array.from({length:48},(_,i)=>{
      const [a,b] = offset(r*Math.cos(TAU*i/48),r*Math.sin(TAU*i/48));
      return [a,y,b];
    });
    const surface = outline(radius + 1.15, top).map(([a,,b])=>[a,b]);
    prism(batch, surface, deck, top-.12, trim, round ? '#799492' : '#879e8d');
    const rim = outline(radius,top), inner = outline(radius-.47,top);
    for(let i=0;i<rim.length;i++){
      const j=(i+1)%rim.length;
      batch.top([rim[i],rim[j],inner[j],inner[i]],'#f4e7bc');
    }
    const mark = (u,v,w,d) => batch.top(ringRect(...offset(u,v),w,d,angle)
      .map(([a,b])=>[a,top,b]),'#f4e7bc');
    if(round){
      for (const side of [-1,1]) mark(2.7*side,0,1.16,9);
      mark(0,0,4.26,1.15);
    } else {
      batch.top([[-4,-3],[4,-3],[0,4.8]].map(([u,v])=>{
        const [a,b]=offset(u,v);
        return [a,top,b];
      }), '#f4e7bc');
    }
    return;
  }
  // The roof room and smaller plant banks share the long axis of the slab.
  box(batch,x,z,width*.39,depth*.34,deck,top,'#a7a9a5','#dddcd0',litSurface.crownMetal,seed,angle);
  if (!near || school) return;
  for (const side of [-1,1]) {
    for (const i of [-1,0,1]) {
      const [a,b] = offset(width*.31*side,i*depth*.153);
      box(batch,a,b,width*.105,depth*.116,deck,deck+1.24,'#878e8c','#e1ded1',0,0,angle);
      box(batch,a,b,width*.075,depth*.079,deck+1.24,deck+1.32,'#717d7d','#6c7778',0,0,angle);
    }
  }
}
