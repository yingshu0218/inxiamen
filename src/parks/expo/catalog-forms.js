import {localFrame,rect} from '../../landmark-forms.js';
import {prism,cylinder} from '../../scenery-mesh.js';
import {pathTube} from '../../landmark-haicang.js';
import {landmarkTier} from '../../landmark-detail.js';

export function drawCatalogForm(batch, geo, feature) {
  const centre=feature.points[0], xy=localFrame(centre,feature.angle*Math.PI/180);
  const base=Math.max(geo.heightAt(...centre),geo.roadTerrainAt(...centre));
  const box=(u,v,w,d,lo,hi,colour)=>prism(batch,rect(xy,u,v,w,d),base+lo,base+hi,colour,colour);
  const pipe=(coords,r,colour)=>pathTube(batch,coords.map(([u,v,h])=>{
    const [x,z]=xy(u,v);return [x,base+h,z];
  }),r,colour,landmarkTier(batch)===2?6:4);
  const post=(u,v,lo,hi,r,colour)=>{const [x,z]=xy(u,v);cylinder(batch,x,z,base+lo,base+hi,r,r,colour,6);};
  const vertex=(u,v,h)=>{const [x,z]=xy(u,v);return [x,base+h,z];};
  const pitched=(width,depth,eave,rise,colour)=>{
    const a=vertex(-width/2,-depth/2,eave),b=vertex(width/2,-depth/2,eave);
    const c=vertex(width/2,depth/2,eave),d=vertex(-width/2,depth/2,eave);
    const p=vertex(-width*.36,0,eave+rise),q=vertex(width*.36,0,eave+rise);
    batch.top([a,b,q,p],colour);batch.top([b,c,q],colour);
    batch.top([c,d,p,q],colour);batch.top([d,a,p],colour);
  };
  switch(feature.form){
    case 'fuzhou-gate': {
      // The photographed fire wall steps up behind a roofed opening on the courtyard axis.
      const cream='#e9e6d9', wood='#644b3b', tile='#666a68';
      for(const side of [-1,1]){
        box(side*4.73,0,5.72,.59,.12,3.8,cream);
        box(side*4.73,-.84,5.82,2.25,3.7,3.92,tile);
        for(const u of [2.12,6.94])post(side*u,-1.46,.1,3.8,.14,wood);
      }
      const top=[[-7.6,4.76],[-7.05,4.41],[-6.2,4.18],[-4.7,4.23],[-3.4,4.47],
        [-2.7,5.03],[-2.25,5.73],[-1.95,6.02],[1.95,6.02],[2.25,5.73],[2.7,5.03],
        [3.4,4.47],[4.7,4.23],[6.2,4.18],[7.05,4.41],[7.6,4.76]];
      for(let j=1;j<top.length;j++){
        const [u,h]=top[j-1],[v,t]=top[j];
        for(const z of [-.24,.24]){
          const face=[vertex(u,z,3.75),vertex(v,z,3.75),vertex(v,z,t),vertex(u,z,h)];
          batch.face(z<0?face.toReversed():face,cream);
        }
        pipe([[u,0,h],[v,0,t]],.10,tile);
      }
      const peak=vertex(0,-1.9,5.05),rear=vertex(0,.8,5.05);
      for(const side of [-1,1]){
        batch.top([peak,vertex(side*2.7,-1.75,4.03),vertex(side*2.7,.8,4.03),rear],tile);
      }
      box(0,-.62,3.3,.14,3.28,3.75,wood);
      break;
    }
    case 'moon-screen': {
      // The entrance photograph shows two white, open arc screens framing the axial gate.
      for(const side of [-1,1]){
        const curve=[];
        for(let i=0;i<=12;i++){
          const a=Math.PI/2+i*Math.PI/12;curve.push([side*(2.2-1.6*Math.cos(a)),0,2.1+1.93*Math.sin(a)]);
        }
        pipe(curve,.15,'#eeeee4');
        box(side*4.2,0,3.8,.23,3.95,4.16,'#d7ded6');
        box(side*6,0,.24,.31,.16,4.03,'#dce4dd');
        if(landmarkTier(batch)>0)for(let j=0;j<7;j++){
          const u=side*(4.15+j*.24);pipe([[u,0,.2],[u,0,4]],.036,'#dce4dd');
        }
      }
      break;
    }
    case 'hemudu': {
      const w=8.3,d=4.8,wood='#785f41';
      for(const u of [-3.6,0,3.6])for(const v of [-1.9,1.9])post(u,v,.02,3.18,.13,wood);
      box(0,.15,w+1,d+1,.7,.98,'#a88761');
      pitched(w+.35,d+.3,3.05,1.45,'#a3936c');
      for(const side of [-1,1]){
        pipe([[side*4.15,-2.62,1.89],[side*4.15,2.68,1.89]],.073,wood);
        for(let k=0;k<3;k++){
          const l=-2.56+k*1.72;post(side*4.15,l,.98,1.94,.075,wood);
          pipe([[side*4.15,l,1.07],[side*4.15,l+1.68,1.85]],.048,wood);
          pipe([[side*4.15,l,1.85],[side*4.15,l+1.68,1.07]],.048,wood);
        }
      }
      for(let j=0;j<5;j++)box(.8,2.98+j*.34,2.1,.37,.09,.91-j*.155,wood);
      break;
    }
    case 'new-china': {
      // Bent yellow beam, two ochre end walls and an open-book monument seen on the axial walk.
      box(-4,0,1.95,.95,.18,4.35,'#b97543');box(3.9,0,2.0,.95,.18,3.92,'#bf8151');
      pipe([[-4,0,4.3],[-1.4,0,4.65],[.15,0,4.57],[-.27,.1,3.93],[.26,.15,3.86],[2.5,0,4.38],[4,0,4.38]],.135,'#d6ae42');
      box(0,-5.7,1.45,1.0,.19,.88,'#a59987');
      batch.top([vertex(-1.3,-6.2,1.55),vertex(0,-6.2,1.35),vertex(0,-5.2,1.02),vertex(-1.3,-5.2,1.23)],'#d9d4bf');
      batch.top([vertex(0,-6.2,1.35),vertex(1.3,-6.2,1.55),vertex(1.3,-5.2,1.23),vertex(0,-5.2,1.02)],'#e4dfcb');
      break;
    }
    case 'republic-walls':
    case 'qing-walls': {
      const republic=feature.form==='republic-walls';
      const panels=republic?[[-3.2,0,3.4],[-3.2,-4.7,2.7],[3.3,1.4,2.8]]:[[-2.2,-4,2],[-2.2,0,2],[-2.2,4,2]];
      for(const [u,v,h] of panels){
        box(u,v,.45,3.65,.18,h,'#909b99');box(u,v,.62,3.94,h,h+.2,republic?'#94c9d2':'#bcbdb3');
        box(u+.24,v,.04,2.88,.75,h-.3,'#677676');
      }
      break;
    }
    case 'lattice':
      for(let i=0;i<4;i++){const u=-4.5+i*3;box(u,0,.43,.55,.09,2.25+i*.4,'#ba9c7f');
        if(i){box(u-1.5,0,2.68,.22,.85,1.02,'#907d69');box(u-1.5,0,2.68,.22,1.86,2.02,'#907d69');
          if(landmarkTier(batch)>0)for(let j=0;j<5;j++)box(u-2.65+j*.48,0,.095,.15,1,1.88,'#a88e72');}}
      break;
    case 'han-posts':
      for(const u of [-2.7,2.7]){post(u,0,.1,3,.32,'#675d4d');post(u,0,.12,.43,.58,'#857866');}
      box(0,0,6.8,.66,2.86,3.25,'#776b59');break;
    case 'cane-beds':
      for(const [u,v,len] of [[-5,-3,6.1],[1,-.2,7.3],[5,4.1,5.6]]){
        box(u,v,len,1.25,.25,.5,'#625f48');
        for(let j=0;j<7;j++){
          const p=u+(j-3)*len/8, h=1.55+(j%3)*.21;
          pipe([[p,v,.48],[p+.18,v+.1,h]],.045,'#85974f');
          pipe([[p+.15,v+.1,h-.27],[p+.74,v+.28,h+.26],[p+.98,v+.4,h-.05]],.065,'#81914a');
        }
      }break;
    case 'teaching-columns':
      for(const [u,v] of [[-3.1,-1.7],[.35,1.9],[3.1,-1.7]]){
        post(u,v,.1,.48,.69,'#b0a896');post(u,v,.47,3.55,.47,'#c7c0ae');
        post(u,v,3.54,3.93,.48,'#897f73');
      }
      break;
    case 'early-figures': {
      box(-1.3,1.6,3,.94,.18,.77,'#8e9287');
      const bronze='#645b4c';
      for(const [u,v,h] of [[-2.6,-1.2,1.15],[-.7,-1.8,1.4],[2.5,-1.2,1.6],[3.1,.35,1.0]]){
        pipe([[u-.23,v,.18],[u-.13,v+.14,h*.43],[u,v,h*.63],[u+.09,v-.2,h]],.14,bronze);
        pipe([[u+.25,v+.08,.18],[u+.25,v-.14,h*.42],[u,v,h*.64]],.10,bronze);
        post(u+.09,v-.2,h,h+.27,.15,bronze);
        pipe([[u+.08,v-.18,h*.9],[u+.34,v-.39,h*.7],[u+.33,v-.46,h*.54]],.075,bronze);
      }
      break;
    }
    case 'uruguay': {
      // Two visible cupolas with separate doorways, joined by curved white courtyard walls.
      for(const [u,v,r] of [[3.97,-.85,3.35],[-.10,4.57,2.4]]){
        const segments=landmarkTier(batch)===2?18:10;
        const rings=landmarkTier(batch)===2?6:3;
        const point=(angle,beta)=>vertex(u+r*Math.cos(angle)*Math.cos(beta),v+r*Math.sin(angle)*Math.cos(beta),2.15+.93*r*Math.sin(beta));
        for(let j=0;j<segments;j++){
          const a=j*2*Math.PI/segments,b=(j+1)*2*Math.PI/segments;
          if(j!==Math.floor(segments/4))batch.face([vertex(u+r*Math.cos(a),v+r*Math.sin(a),.12),point(a,0),point(b,0),vertex(u+r*Math.cos(b),v+r*Math.sin(b),.12)],'#e4e0cf');
          for(let k=0;k<rings;k++){
            const l=k*Math.PI/(2*rings),h=(k+1)*Math.PI/(2*rings);
            batch.top([point(a,l),point(b,l),point(b,h),point(a,h)],'#e9e6d9');
          }
        }
      }
      const walls=[[-6.5,4.9],[-8.2,3],[-8.5,.1],[-7.6,-2.35],[-5.7,-3.65],[-3.4,-3.8],[-1.4,-3.4]];
      for(let j=1;j<walls.length;j++){
        const [u,v]=walls[j-1],[a,b]=walls[j],n=Math.hypot(a-u,b-v),dx=(b-v)*.2/n,dz=(u-a)*.2/n;
        prism(batch,[[u-dx,v-dz],[a-dx,b-dz],[a+dx,b+dz],[u+dx,v+dz]].map(q=>xy(...q)),base+.1,base+1.75,'#dfdacb','#f2ecdc');
      }
      break;
    }
    case 'silk-road': {
      box(0,0,15,2.6,.1,.56,'#bba98c');
      for(const [u,w,h] of [[-6.1,2.2,2.8],[-4.1,2.4,3.8],[-2,1.9,3.7],[2.2,2.1,3.4],[4.5,2.7,3.9],[6.4,1.1,2.75]])box(u,0,w,1.67,.55,h,'#bdab89');
      box(.14,0,2.9,1.67,2.83,3.68,'#b4a180');break;
    }
  }
}
