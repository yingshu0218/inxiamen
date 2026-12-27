import {prism,litSurface,randomSource} from '../scenery-mesh.js';
import {rect,up} from '../landmark-forms.js';
import {pathTube} from '../landmark-haicang.js';
import {cargoShed,quaySlab,quayLight} from './terminal-surfaces.js';
import {freight} from './cargo.js';
import {yardCrane} from './port-cranes.js';
import layout from './terminal-plan.json' with {type:'json'};

export const paint=['#994c3a','#355773','#b15a42','#808985','#376771','#c4b696','#823e34','#556683','#9e663d'];
const tarps=['#344e58','#424442','#356163','#897c65'];

function pile({point,batch,height,obstacles},[s,r,w,d,finish]){
  const color=tarps[finish];
  const y=height(s,r), h=Math.min(13,d*.28,w*.25);
  // Variable shoulders, a long crest and bevels at the corners of the
  // covered stockpile. Leave the cross lanes open at both ends.
  const outline=[[-.39,-.5],[.4,-.5],[.5,-.31],[.5,.29],[.39,.5],[-.4,.5],[-.5,.31],[-.5,-.29]];
  const rim=outline.map(([a,b])=>up(point(s+w*a,r+d*b),height(s+w*a,r+d*b)+1));
  const cut=outline.map(([a,b],j)=>up(point(s+(w-h*1.6)*a,r+d*(b*.53+.04)),y+h*(.69+.09*(j%3))));
  const crest=rect(point,s-1,r+d*.04,w-h*2.75,d*.16).map(p=>up(p,y+h));
  for(let j=0;j<8;j++){
    const k=(j+1)%8, n=j>>1;
    const low=q=>[q[0],q[1]-4,q[2]];
    batch.face([low(rim[j]),rim[j],rim[k],low(rim[k])],'#7a7a6e');
    batch.top([rim[j],cut[j],cut[k],rim[k]],color);
    batch.top(j%2?[cut[j],crest[(n+1)%4],cut[k]]:[cut[j],crest[n],crest[(n+1)%4],cut[k]],color);
  }
  batch.top(crest,color);
  obstacles.add(rim.map(([x,,z])=>[x,z]),y+h);
}

function shed({batch,detail,point,height,obstacles},[s,r,w,d,roof]){
  const ring=rect(point,s,r,w,d);
  const levels=[-1,1].flatMap(i=>[-1,1].map(j=>height(s+i*w*.5,r+j*d*.5)));
  const ground=Math.max(...levels,height(s,r)), eave=ground+(d>30?13:9);
  const cover=['#b7bfc0','#6492a9','#987464'][roof];
  prism(batch,ring,Math.min(...levels)-1.6,eave,'#cecbc2',null,cargoShed);
  const gable=2.1;
  const p=(u,v)=>up(point(s+u,r+v),eave+gable*(1-2*Math.abs(v)/d));
  for(const sign of [-1,1]){
    const v=sign*d/2,u=sign*w/2;
    batch.top([p(-w/2,0),p(w/2,0),p(w/2,v),p(-w/2,v)],cover,litSurface.railRoof,0,
      [[0,0],[w,0],[w,d*.5],[0,d*.5]]);
    const end=[p(u,-d/2),p(u,0),p(u,d/2)];
    batch.face(sign===1?end:end.reverse(),'#d1cfc4');
    for(let j=-w/2+6;j<w/2-3;j+=12){
      const q=(x,t)=>{const a=p(j+x,v*t);a[1]+=.18;return a;};
      detail.top([q(-1, .19),q(1,.19),q(1,.78),q(-1,.78)],'#aec3c3');
    }
  }
  prism(detail,rect(point,s,r,w+.3,1.46),eave+1.89,eave+2.43,'#8b9398','#d4dbd9');
  obstacles.add(ring,eave+2.43);
}

// A few stationary tractor units on the two opposing quay lanes, below
// the transverse crane beams. Their positions are staging examples.
function tractor({detail,point,height},s,r,index){
  const direction=r<16?1:-1;
  const p=(u,v)=>point(s+u*direction,r+v*direction);
  const y=height(s,r);
  const part=(u,v,w,d,low,high,color)=>prism(detail,rect(p,u,v,w,d),y+low,y+high,color,color);
  const dark='#41474a', cab=index%3?'#e6e0ce':'#bf5337';
  part(-.2,0,15.8,2.45,.67,1.24,dark);
  for(const u of [-6.9,-5.5,3.1,4.5,6.9]){
    const z=height(s+u*direction,r)-y;
    for(const v of [-1.04,1.04]){
      part(u,v,1.05,.51,z-.23,1.04,dark);
    }
  }
  part(6.65,0,2.92,2.51,1.22,2.52,cab);
  part(6.66,0,2.78,2.42,2.5,3.26,'#324b52');
  part(6.63,0,2.82,2.5,3.24,3.56,cab);
  if(index%4!==0)freight(detail,rect(p,-1.7,0,12.2,2.45),y+1.24,1,1,paint[(index*5)%paint.length]);
}

function eachSlot(rows,pitch,fn){
  for(const [start,r,slots] of rows??[])for(let i=0;i<slots.length;i++){
    if(slots[i]!=='0')fn(start+i*pitch,r,Number(slots[i]));
  }
}

// Store light falloff in the existing 8-bit vertex seed on the apron.
// This works at night without allocating individual Three.js spotlights.
function deckLighting({batch,point,cranes},plan){
  const sources=[
    ...plan.lights.map(([u,r])=>[...point(u,r),34]),
    ...cranes.map(u=>[...point(u,16),21]),
    ...(plan.gantries??[]).map(([u,r])=>[...point(u,r),18]),
  ];
  for(let i=0;i<batch.surfaces.length;i+=2){
    if(batch.surfaces[i]!==quaySlab)continue;
    const x=batch.positions[3*i/2],z=batch.positions[3*i/2+2];
    let closest=7;
    for(const [a,b,radius] of sources){
      closest=Math.min(closest,((a-x)**2+(b-z)**2)/(radius*radius));
    }
    batch.surfaces[i+1]=Math.round(255*Math.exp(-closest*.5));
  }
}

export function terminalYard(site) {
  const {batch,detail,point,height,index,lamps,obstacles}=site;
  const plan=layout[index],random=randomSource(index+758);
  deckLighting(site,plan);
  for(const hall of plan.halls??[])shed(site,hall);
  for(const pileData of plan.heaps??[])pile(site,pileData);
  eachSlot(plan.rows,12.9,(s,r,levels)=>{
    const ring=rect(point,s,r,12.2,7.35),floor=height(s,r);
    const top=freight(batch,ring,floor,3,levels,paint[Math.floor(random()*paint.length)],2.4);
    obstacles.add(ring,top);
  });
  eachSlot(plan.stone,11,(s,r,n)=>{
    const color=['#b8b1a2','#b2b1ab','#968e7d','#c4bdab'][n-1],y=height(s,r);
    for(const dx of [-2.48,2.48]){
      const ring=rect(point,s+dx,r,4.56,6.5),top=y+1.65+2*random();
      prism(batch,ring,y-1.26,top,color,color,0,0,0,22);
      obstacles.add(ring,top);
    }
  });
  eachSlot(plan.cars,3.15,(s,r,n)=>{
    const tint=n<=5?'#dfded6':n===6?'#536272':n===7?'#b3b4b4':'#834239',y=height(s,r);
    prism(detail,rect(point,s,r,1.96,4.65),y-.8,y+.97,tint,tint);
    prism(detail,rect(point,s,r+.18,1.78,2.83),y+.97,y+1.57,'#485357',tint);
  });
  for(const [i,s] of (plan.tractors??[]).entries())tractor(site,s,i%2?21:11,i);
  for(const [s,r] of plan.gantries??[])yardCrane(site,s,r);
  for(const [s,r] of plan.lights){
    const y=height(s,r),p=point(s,r);
    pathTube(detail,[up(p,y-.48),up(p,y+24)],.41,'#81898a',5);
    prism(detail,rect(point,s,r,4.2,3.1),y+23.65,y+24.7,'#babbad','#aaa998',quayLight,0,0,quayLight);
    lamps.add(p[0],y+24.93,p[1],'#ffdfac',2.6);
  }
}
