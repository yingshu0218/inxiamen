import { prism, ringRect } from '../scenery-mesh.js';

// The measured rectangle includes the recessed loggia and its eaves.
// Build inwards, even where two end walls stand less than a metre apart.
export function drawPorch(batch, b, bottom, base, eaves, roof, seed, style, uv) {
  const ring = b.rings[0], angle = b.roof.axisDeg * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const x = ring.reduce((v,p) => v+p[0],0)/4;
  const z = ring.reduce((v,p) => v+p[1],0)/4;
  const at = (u,v) => [x+c*u-s*v,z+s*u+c*v];
  const w = 2*Math.max(...ring.map(([a,d]) => (a-x)*c+(d-z)*s))-.08;
  const d = 2*Math.max(...ring.map(([a,d]) => (d-z)*c-(a-x)*s))-.08;
  const width = Math.min(5.9, w*.46);
  const u = (seed<.5 ? -1 : 1)*w*.17;
  const cream = '#f1dfbf', stone = '#b89a79', trim = '#f2e8d6';
  const front = d/2;
  function panel(a,b,width,depth,lo,hi,tint,top=null) {
    prism(batch,ringRect(...at(a,b),width,depth,angle),lo,hi,tint,top);
  }
  const walls = ringRect(...at(0,-.51),w-.38,d-1.44,angle);
  prism(batch,walls,bottom,base+.13,stone,null);
  prism(batch,walls,base+.13,eaves-.24,seed>.56?'#e6caa7':cream,null,style,seed,0,0,[],0,uv);
  panel(0,0,w,d,eaves-.24,eaves,trim,roof);
  for (const sign of [-1,1]) {
    panel(u+sign*(width/2-.17),front-.68,.34,1.29,bottom,eaves-.24,cream);
  }
  for (let j=0; j<3; j++) {
    const y = base+.14+j*(eaves-base-.38)/3;
    panel(u,front-.67,width-.67,1.33,j ? y-.19 : bottom,y,stone,trim);
    if (j) {
      panel(u,front-.17,width-.67,.13,y,y+.74,'#79594a',trim);
      panel(u,front-.17,width-.65,.22,y+.74,y+.88,trim,trim);
    }
  }
  // The transverse hip dies into the main roof below the surveyed ridge.
  // Use the four corners directly. Clipping a rectangular hip against
  // its own eaves can otherwise duplicate an endpoint and lose a face.
  const half = width/2;
  const high = b.roof.rise*.77;
  const rim = [[-half,0,0],[half,0,0],[half,-3.64,0],[-half,-3.64,0]];
  const tip = [0,-1.09,high], back = [0,-2.55,high];
  function slope(...local) {
    const xyz = local.map(([du,dv,h]) => {
      const [px,pz] = at(u+du,front+dv);
      return [px,eaves+h,pz];
    });
    batch.top(xyz,roof,16,seed,local.map(([du,dv]) => [dv,-du]));
  }
  slope(rim[0],rim[1],tip);
  slope(rim[1],rim[2],back,tip);
  slope(rim[2],rim[3],back);
  slope(rim[3],rim[0],tip,back);
}
