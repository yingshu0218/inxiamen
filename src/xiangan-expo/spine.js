import { cylinder, litSurface as mat, mix, prism } from '../scenery-mesh.js';
import { up } from '../landmark-forms.js';
import { bridges, expoGround as g, expoInterfaces, expoPoint as xy, galleries } from './layout.js';
import { box, footprint, vertex } from './halls.js';

function slab(mesh, a,b,c,d, y, color, surface) {
  mesh.top(footprint(a,b,c,d).map(p=>up(p,y)),color,surface);
}

export function drawLobby(mesh, lobby, tier, first, index, signs) {
  const {start,end,side,label}=lobby;
  const outer=side<0?start:end;
  const centre=-45, half=44;
  const ridge=(s,t)=>g+17+11*(1-Math.abs(t))**3+3.1*Math.abs(2*s-1)**3;
  const point=(s,t)=>{
    const u=mix(start,end,s)+Math.sign(s-.5)*3*(1-Math.abs(t));
    return vertex(u,centre+half*t,ridge(s,t));
  };
  const n=tier===2?16:8;
  for(let i=0;i<4;i++) for(let j=0;j<n;j++) {
    const s=i/4,r=(i+1)/4,t=-1+2*j/n,q=t+2/n;
    const top=[point(s,t),point(r,t),point(r,q),point(s,q)];
    mesh.top(top,'#c7c9c4',mat.studioRoof);
    const low=p=>[p[0],p[1]-.65,p[2]];
    mesh.top(top.map(low),'#b2b3ad',mat.railEave);
    if(i===0 || i===3) {
      const along=i===0?s:r;
      const a=point(along,t),b=point(along,q);
      mesh.face([a,b,low(b),low(a)],'#b6b7b2');
    }
  }
  for(const u of [start+3,end-3]) {
    const endT=u<start+4?0:1;
    // Leave the central access bank open at walking height. Both glazed gables
    // have an uninterrupted transom and doors on either side of the through path.
    for(let j=0;j<n;j++) {
      const a=-1+2*j/n,b=a+2/n;
      const low=(a>=-.5 && b<=.5)?g+5.4:g+.1;
      mesh.face([vertex(u,centre+half*a,low),vertex(u,centre+half*a,ridge(endT,a)-1),
        vertex(u,centre+half*b,ridge(endT,b)-1),vertex(u,centre+half*b,low)],'#8398a4',mat.railGlass,0,
        [[0,0],[0,ridge(endT,a)-low],[half*(b-a),ridge(endT,b)-low],[half*(b-a),0]]);
      if(tier)box(mesh,u-.22,u+.22,centre+half*a-.21,centre+half*a+.21,low,ridge(endT,a)-1,'#bcc2c4');
    }
    if(tier) for(const offset of [-9,9])
      box(mesh,u-.22,u+.22,centre+offset-2.8,centre+offset+2.8,g+.09,g+5.4,'#869ba4',null,mat.railGlass);
    box(mesh,u-.46,u+.46,centre-22,centre+22,g+5.3,g+6.0,'#a8abad');
  }
  for(const v of [-82,-8]) {
    box(mesh,start+2,end-2,v-2.9,v+2.9,g+5.6,g+6.2,'#adada7');
    if(tier) for(let u=start+6;u<end;u+=12)
      box(mesh,u-.38,u+.38,v-.38,v+.38,g,g+16.7,'#c8c9c1');
  }
  if(first) {
    index.add(footprint(start,end,-89,-1),g+31.1);
    const u=outer+side*(-2.7);
    signs.push({label,a:xy(u,centre-side*6),b:xy(u,centre+side*6),
      y:g+6.3,height:2.6,ink:'#f6f1e7'});
  }
}

function tree(mesh,u,v,h) {
  const [x,z]=xy(u,v);
  cylinder(mesh,x,z,g+.2,g+h*.74,.21,.15,'#80705e',5);
  cylinder(mesh,x,z,g+h*.55,g+h,1.9,.55,'#78905d',7);
}

export function drawArcades(mesh,tier,first,index) {
  const start=119,end=767;
  for(const [a,b] of galleries) {
    box(mesh,start,end,a,b,g+10.7,g+11.5,'#b1b8b8','#c0c5bf',mat.railEave);
    box(mesh,start,end,a+1,b-1,g+5.1,g+5.8,'#b1b4ac','#b7b7ae');
    if(first)index.add(footprint(start,end,a,b),g+11.5);
    // Keep both levels of the colonnade open along the pedestrian axis.
    for(let u=start+4;u<end;u+=tier===0?36:12) for(const v of [a+1.6,b-1.6])
      box(mesh,u-.48,u+.48,v-.48,v+.48,g,g+10.8,'#d0d0c8');
  }
  for(const u of bridges) {
    box(mesh,u-5.3,u+5.3,-68,-25,g+5.25,g+5.95,'#a6aaa6');
    box(mesh,u-6,u+6,-68,-25,g+9.7,g+10.3,'#c0c2ba');
    for(const c of [-5,5]) for(let v=-68;v<-25;v+=8.6) {
      box(mesh,u+c-.15,u+c+.15,v-.2,v+.2,g+5.95,g+9.72,'#b7bcb8');
      if(tier) {
        const d=.34;
        mesh.face([vertex(u+c,v,g+6),vertex(u+c,v+d,g+6),
          vertex(u+c,v+8.6,g+9.7),vertex(u+c,v+8.6-d,g+9.7)],'#c4c6bf');
      }
    }
    if(first)index.add(footprint(u-6,u+6,-68,-25),g+10.3);
  }
  // The circular glazed feature is visible in both the overhead and the
  // builder's axial photograph. Leave uninterrupted paving along both flanks.
  const [x,z]=xy(438,-46);
  cylinder(mesh,x,z,g+.1,g+4.4,15,14.4,'#748b92',tier?28:12,0,'#98a8a6',mat.railGlass);
  cylinder(mesh,x,z,g+4.4,g+6.8,14.4,7.8,'#aab8b7',tier?28:12);
  if(first)index.add(footprint(424,452,-57,-35),g+6.8);
}

export function drawGround(mesh,tier) {
  const paving='#c9c5b7';
  slab(mesh,expoInterfaces.west[0],expoInterfaces.east[0],-90,-3,g+.10,paving,mat.railPlaza);
  // Gate aprons meet the public roads at grade. No slab extends onto the
  // adjacent conference parcel, the shoreline or the roads maintained by XM-012.
  slab(mesh,-103,-55,-361,-90,g+.071,'#c7c3b9',mat.railPlaza);
  slab(mesh,-55,914,-389,-358,g+.10,'#bcbab2',mat.airportConcrete);
  slab(mesh,914,947,-389,-90,g+.071,paving,mat.railPlaza);
  slab(mesh,914,947,-3,274,g+.071,paving,mat.railPlaza);
  slab(mesh,380,914,267,287,g+.071,'#c6c3b6',mat.railPlaza);
  // Planting beds occupy the centres of individual courts. The long planting
  // strip deliberately breaks at each cross passage.
  for(const [left,right] of [[181,282],[322,397],[470,548],[600,693]]) {
    const shape=[[left,-47],[left+13,-54],[right-12,-55],[right,-49],
      [right-7,-39],[left+20,-37]].map(p=>xy(...p));
    prism(mesh,shape,g+.09,g+.26,'#aaa99d','#829260');
    if(tier)for(let u=left+11;u<right;u+=17) {
      tree(mesh,u,-39.8,4.7);
      if(tier===2)tree(mesh,u+2,-52.7,5.1);
    }
  }
  if(tier) {
    for(const [lo,hi] of [[-102,-40],[919,946]]) {
      for(let u=lo+4;u<hi;u+=9) for(const v of [-78,-13]) {
        slab(mesh,u-1.4,u+1.4,v-1.4,v+1.4,g+.16,'#7f826c',0);
        tree(mesh,u,v,5.2);
      }
    }
    for(let u=-94;u<945;u+=9) for(const v of [-62,-31])
      slab(mesh,u,u+.26,v-2,v+2,g+.117,'#b2afa1',0);
  }
}
