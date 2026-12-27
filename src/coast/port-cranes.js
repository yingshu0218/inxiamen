import {obstructionLight} from './terminal-surfaces.js';
import {prism} from '../scenery-mesh.js';
import {rect,up} from '../landmark-forms.js';
import {pathTube} from '../landmark-haicang.js';

const ivory='#e3ddcb', cable='#485054', glass='#42606b', ochre='#dfa041';

function machine({batch,detail,point},s,r,y) {
  const p=(u,v,h)=>up(point(s+u,r+v),y+h);
  const tube=(a,b,radius,color,mesh=batch)=>pathTube(mesh,[p(...a),p(...b)],radius,color,4);
  const block=(u,v,h,w,d,t,color,mesh=batch,style=0)=>
    prism(mesh,rect(point,s+u,r+v,w,d),y+h,y+h+t,color,color,style,0,0,style);
  return {tube,block};
}

export function shipCrane(site,s,parked,large,standby) {
  const {detail,point,obstacles,height,bay,lamps}=site;
  const y=height(s,16), {tube,block}=machine(site,s,0,y);
  const steel=bay?'#ede4ce':'#c85b40', contrast=bay?'#b05538':'#974334';
  const h=large?45:37, mast=h+(large?31:26);
  // One boom is already extended above berth 16 awaiting the inbound ship.
  // Its trolley and hoist stay on the shore side, clear of the superstructure.
  const reach=large?64:52, angle=parked&&!standby?1.27:0;
  const boom=(u,t,dh)=>[u,4-t*reach*Math.cos(angle)+dh*Math.sin(angle),
    h+t*reach*Math.sin(angle)+dh*Math.cos(angle)];
  for(const side of [-1,1]){
    const u=side*8.6;
    for(const r of [4,28]){
      const ground=height(s+u,r)-y;
      block(u,r,ground-1.2,6.3,2.4,2.7,cable);
      block(u,r,ground+1.45,6.5,2.6,1.2,contrast,detail);
      tube([u,r,ground+1.4],[side*5,r,h],1.42,steel);
      tube([u*.92,r,15],[0,r,22],.62,steel,detail);
    }
    tube([u*.92,4,15],[u*.92,28,15],1.16,steel);
    tube([side*5,4,h],[side*3.8,8,mast],1.39,steel);
    tube([side*3.8,8,mast],[side*5,29,h],1.16,steel);
    tube([side*3.8,8,mast],[side*3.8,48,h+1],.42,cable);
    const x=side*3.65;
    for(const t of [.58,.96])tube([x,8,mast],boom(x,t,2.4),.34,cable);
    for(const k of [0,2.5])tube(boom(x,0,k),boom(x,1,k),k?.58:1.04,steel);
    for(let i=0;i<10;i++){
      tube(boom(x,i/10,(i%2)*2.5),boom(x,(i+1)/10,((i+1)%2)*2.5),.28,ivory,detail);
    }
    tube([side*4.2,3,h+2.6],[side*4.2,48,h+2.6],.18,ivory,detail);
    for(const r of [2,18,32,46])block(side*4.2,r,h+1.1,.21,.26,1.6,ivory,detail);
  }
  for(const r of [4,28]){
    tube([-7.6,r,15],[7.6,r,15],1.26,steel);
    tube([-5,r,h],[5,r,h],1.45,steel);
  }
  tube([-4,8,mast],[4,8,mast],1.22,steel);
  tube(boom(-3.65,1,1),boom(3.65,1,1),1,contrast);
  block(0,25,h-1.34,8.6,46.4,2.72,steel);
  block(0,34,h+1.38,10.2,14,5,ivory);
  block(0,34,h+6.35,10.9,14.7,.44,contrast,detail);
  block(0,27,h+3,8.9,.2,1.82,glass,detail);
  block(0,44,h-3.7,7.9,7.8,2.5,contrast);
  // When folded up the trolley and spreader are parked over the apron.
  const v=parked?13:-20, low=parked?h-8:24;
  block(0,v,h-3.1,8,5,2,contrast);
  block(-3.2,v+.6,h-5.8,2.5,3,2.8,glass);
  block(-3.2,v+.6,h-5.9,2.7,3.15,.4,ivory,detail);
  for(const u of [-2.5,2.5])for(const sign of [-1,1]){
    tube([u,v+1.6*sign,h-3],[u*1.87,v+sign,low+.8],.15,cable);
  }
  block(0,v,low,12.15,2.55,1.13,ochre);
  block(0,8,mast+.8,.85,.85,1.22,'#bb3023',detail,obstructionLight);
  const p=point(s,8);
  lamps.add(p[0],y+mast+2.32,p[1],'#ff4b31',1.42);
  for(const r of [4,28]){
    const light=point(s,r);
    lamps.add(light[0],y+13.4,light[1],'#ffdeae',1.9);
  }
  obstacles.add(rect(point,s,16,22,27),y+h);
}

export function yardCrane(site,s,r) {
  const {height,detail}=site, y=height(s,r), {tube,block}=machine(site,s,r,y);
  const steel=site.bay?'#a8513e':'#d18247';
  for(const v of [-10.7,10.7]){
    for(const u of [-4.7,4.7]){
      const floor=height(s+u,r+v)-y;
      block(u,v,floor-1.05,3.2,1.6,2.64,cable);
      tube([u,v,floor+.9],[u*.79,v,18.3],.77,steel);
    }
    block(0,v,1.58,11.9,1.55,1.45,steel);
    tube([-4.7,v,16],[4.7,v,16],.65,steel,detail);
    tube([-4.7,v,3.1],[3.6,v,16],.32,ivory,detail);
  }
  for(const u of [-3.8,3.8])block(u,0,17.1,1.88,25.6,2.22,steel);
  block(0,5,19.3,9,5,2.5,ivory);
  block(-3.5,5,14.5,2.14,2.9,2.74,glass,detail);
  for(const u of [-2.2,2.2])tube([u,5,19.4],[u,5,13.8],.14,cable,detail);
  block(0,5,12.9,11,2.3,.9,ochre,detail);
}

// A portal slewing grab crane. The trolley travel of the ship-to-shore
// cranes above would be inappropriate here.
export function grabCrane(site,s,folded) {
  const {height,detail}=site, y=height(s,12), {tube,block}=machine(site,s,0,y);
  const steel=site.index===4?'#bb6144':'#926148';
  for(const u of [-4,4])for(const v of [6,17]){
    const base=height(s+u,v)-y;
    block(u,v,base-1.2,2.4,4.5,2.75,cable);
    tube([u,v,base+1.36],[u*.7,11.5+(v-11.5)*.55,10.3],1.2,steel);
  }
  block(0,12,10,10,10,2.9,cable);
  block(0,14,12.8,11,12.4,4.9,steel);
  block(0,22,14,9,4.4,5.4,'#7d7d71');
  block(-4.2,6,14.6,3.4,4.1,3.8,glass);
  const v=folded?-4:-17, h=folded?42:32;
  for (const u of [-2,2]) {
    tube([u,21,18],[u,14,32],.75,steel);
    tube([u,14,32],[u,v+6,h+2],.41,cable);
    tube([u,14,32],[u,8,16],.69,ivory);
    tube([u,8,16],[u,v+6,h+2],1.05,steel);
    tube([u,v+6,h+2],[u,v,h],.95,steel);
    tube([u,v,h],[u*.46,v,16],.16,cable);
    tube([u,12,17],[u,v+7,h-1],.42,steel,detail);
  }
  block(0,v,h-.55,4.6,1.6,1.3,steel);
  block(0,v,14,3.7,3,2.2,ochre);
  for(const sign of [-1,1])tube([0,v+sign*1.65,14.5],[0,v,12.6],1.09,cable,detail);
}
