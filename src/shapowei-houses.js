import plan from './shapowei-plan.json' with {type:'json'};
import { localFrame, rect, up } from './landmark-forms.js';
import { drawLandmarkPart, landmarkTier } from './landmark-detail.js';
import { cylinder, litSurface as mat, prism } from './scenery-mesh.js';

// The boardwalk, the former factory compound and the west approach each
// have a different street grid. All measurements are in local metres.
const bankAngle = Math.atan2(186.98,155.98);
const yardAngle = Math.atan2(-19,22);
export const bankXY = localFrame([-4354.48,4140.43],bankAngle);
export const yardXY = localFrame([-4335,4412],yardAngle);
export const headXY = localFrame([-4378,4127]);
const sections = {
  quay: ['大学路临坞店屋',bankXY,bankAngle],
  street: ['大学路东侧街坊',bankXY,bankAngle],
  turn: ['坞尾转角',bankXY,bankAngle],
  head: ['民族路巷尾',headXY,0],
  mouth: ['坞口小院',headXY,0],
  pier: ['南岸仓栈',yardXY,yardAngle],
  factory: ['西侧厂房',yardXY,yardAngle],
  art: ['艺术西区附房',yardXY,yardAngle],
};
const plaster = ['#e2d3b8','#e2ddd1','#c09279','#d6c2a4','#d4d7c7','#cfb593','#ecd7c4','#b9c8c6'];
const masonry = ['#b67a60','#cfb694','#b9c0ba','#dcccb2','#b5785a','#ddd5bf'];
const trim = ['#3c6662','#7b4332','#587785','#835643','#42565b','#676e57'];
const canvas = ['#49766c','#b45439','#dfbe7a','#59778a','#f4e3ba','#9c442d','#426660'];
// Clay, orange tile, weathered tile, cement, white, oxide sheet, dark sheet, light sheet.
const roofs = ['#ae5339','#ce7149','#78685b','#a19d93','#d7d4c8','#9b5843','#675148','#d7d6c7'];

// Each record gives two opposite plot corners, floor count, roof and
// optional rotation about the centre. Store one frame for all detail tiers.
export function shapoweiPlots() {
  return Object.entries(plan.houses).flatMap(([key,rows]) => {
    const [,xy,angle] = sections[key];
    return rows.map(([x,z,r,s,floors,roof,turn=0],i) => {
      const frame=localFrame(xy((x+r)/2,(z+s)/2),angle+turn*Math.PI/180);
      const w=r-x, d=s-z;
      const shed=['factory','pier','art'].includes(key);
      const seed=(i*37+key.length*3+floors*11)%101;
      return {key,i,frame,w,d,floors,roof,shed,seed,ring:rect(frame,0,0,w,d)};
    });
  });
}
const plots=shapoweiPlots();

function roofForm(batch,plot,eave,wall,rise) {
  const {frame,w,d,roof,seed,shed,ring}=plot;
  const tone=roofs[roof], near=landmarkTier(batch)===2;
  if (!rise) {
    batch.top(ring.map(p=>up(p,eave)),tone,22);
    if (!landmarkTier(batch)) return;
    for (const side of [-1,1]) {
      for (const edge of [rect(frame,side*(w-.16)/2,0,.16,d),rect(frame,0,side*(d-.16)/2,w-.32,.16)]) {
        prism(batch,edge,eave,eave+.36,wall,'#ddd5bf');
      }
    }
    if (Math.min(w,d)>5) {
      const bw=Math.min(3.2,w*.36),bd=Math.min(4.4,d*.35);
      const u=seed%2 ? -.18*w : .18*w;
      prism(batch,rect(frame,u,-d*.22,bw,bd),eave,eave+1.85,wall,'#cbc5b8');
      if (near && seed%3!==1) {
        const [x,z]=frame(-u,d*.2);
        cylinder(batch,x,z,eave,eave+1.35,.65,.65,'#97a4a4',9);
        for (const h of [.25,1.07]) cylinder(batch,x,z,eave+h,eave+h+.08,.69,.69,'#d5d5cb',9);
      }
    }
    return;
  }
  // Split deep shops into two transverse bays. On sheds the long ridge
  // follows the span, with strips of inset roof lights.
  const rotate=shed && d>w;
  const point=rotate ? (u,v)=>frame(-v,u) : frame;
  const length=rotate?d:w, depth=rotate?w:d;
  const bays=Math.max(1,Math.round(depth/(shed?15:10)));
  const pitch=depth/bays, half=length/2;
  for(let b=0;b<bays;b++) {
    const ridge=(b+.5)*pitch-depth/2;
    for(const side of [-1,1]) {
      const edge=ridge+side*pitch/2;
      const section=(u,v,y)=>up(point(u,v),y);
      const slope=(u,v)=>section(u,ridge+v*side,eave+rise*(1-v*2/pitch));
      const strip=(u,q,v,t,color,style=0)=>batch.top(
        [slope(u,v),slope(q,v),slope(q,t),slope(u,t)],color,style,seed/101,
        [[u,v],[q,v],[q,t],[u,t]]);
      const lip=edge*side>depth/2-.1 ? (plot.key==='mouth' ? .075 : .17) : 0;
      strip(-half-.10,half+.10,0,pitch/2+lip,tone,shed?22:mat.pantile);
      const end=side*half;
      batch.face([section(end,ridge,eave+rise),section(end,ridge+side*pitch/2,eave),
        section(end,ridge-side*pitch/2,eave)],wall);
      if(!landmarkTier(batch)) continue;
      if (shed && near && pitch>8) {
        for(let u=-half+1.9;u<half-1.4;u+=4.6) {
          const pane=[slope(u,pitch*.13),slope(u+1.2,pitch*.13),slope(u+1.2,pitch*.31),slope(u,pitch*.31)];
          batch.top(pane.map(([x,y,z])=>[x,y+.06,z]),'#82979b',mat.hallWindow);
        }
      }
    }
    if (landmarkTier(batch)) {
      prism(batch,rect(point,0,ridge,length+.22,.25),eave+rise-.08,eave+rise+.105,
        shed?'#79746a':'#934f38',shed?'#c3bdad':'#e0a377');
    }
  }
}

// Positive v points out of the facade. Use actual recessed-looking glazing,
// separate lintels, canvas folds and rails, all batched with the building.
function frontage(batch,geo,face,length,base,plot,main,project=true) {
  const {seed,shed,floors}=plot;
  const ground=(u,v=0)=>geo.heightAt(...face(u,v))+.20;
  const uphill=plot.key==='art' && plot.i>=10 && plot.i<=14;
  const threshold=uphill && main ? Math.max(base,ground(-.46*length),ground(0),ground(.46*length)) : base;
  const stepUp=threshold-base;
  // Short bay floors rise towards the south street. Keep doors on their
  // own pavement and omit upper windows below grade on the uphill return.
  const clearance=(shed?4.1:3.22)*floors+.24-stepUp;
  const doorTop=Math.min(shed?3.17:2.69,clearance-.51);
  const near=landmarkTier(batch)===2;
  const edge=trim[seed%trim.length];
  const plane=(x0,x1,h0,h1,offset,color,style=0)=>{
    const at=(u,y)=>up(face(u,offset),base+y);
    batch.face([at(x1,h0),at(x1,h1),at(x0,h1),at(x0,h0)],color,style,seed/101,
      [[0,0],[0,h1-h0],[x1-x0,h1-h0],[x1-x0,0]]);
  };
  const box=(x,v,w,d,h,t,c,top=c)=>prism(batch,rect(face,x,v,w,d),base+h,base+t,c,top);
  const bays=Math.max(1,Math.round(length/(shed?4.65:3.15)));
  const step=length/bays, pitch=shed?4.1:3.22;
  if(near) plane(-length/2,length/2,-.72,.38,.02,'#786b59');
  for(let j=0;j<bays;j++) {
    const x=step*(j+.5)-length/2;
    if (main) {
      const sill=uphill ? Math.max(0,ground(x)-base) : 0;
      plane(x-.446*step,x+.446*step,sill+.08,stepUp+doorTop,.042,edge,mat.shopfront);
      if(near) {
        plane(x-.04,x+.04,sill+.14,stepUp+doorTop-.07,.07,'#c0b69f');
        if (shed) box(x-step*.47,.065,.20,.18,.04,floors*pitch,'#d9c9ae');
      }
    }
    for(let f=main?1:0;f<floors;f++) {
      const lower=f*pitch+(shed?1.03:.81), upper=lower+(shed?2.19:1.64);
      if ((uphill || plot.key==='street') &&
          (base+lower<ground(x) || main && lower<stepUp+doorTop+.65)) continue;
      const a=(shed ? .38 : .305)*step;
      plane(x-a,x+a,lower,upper,.033,seed%2?'#435957':'#546971',mat.hallWindow);
      if (!near) continue;
      plane(x-.043,x+.043,lower,upper,.06,'#c1bfaa');
      plane(x-a,x+a,upper-.41,upper-.33,.06,edge);
      plane(x-a-.13,x+a+.13,lower-.14,lower,.06,'#e2d8bf');
      if (!shed && seed%3===1) for(const s of [-1,1]) {
        plane(x+s*(a+.2)-.16,x+s*(a+.2)+.16,lower,upper,.06,edge);
      }
    }
  }
  if (!main || !project) return;
  if (near && !shed) {
    for (const side of [-1,1]) {
      const u=(length/2-.23)*side;
      box(u,.063,.23,.18,.05,floors*pitch+.11,'#d8ccaf');
      if(side<0 && seed%2) box(u+.24,.095,.09,.12,.08,floors*pitch+.14,'#877c68');
    }
    box(0,.052,length,.16,floors*pitch-.06,floors*pitch+.10,'#e5d6bc');
    // Recessed door and painted folding frame, with a lintel below the awning.
    const l=step*.5-length/2;
    plane(l-.59,l+.59,.06,2.39,.104,'#344540',mat.hallWindow);
    for (const u of [-.61,.61]) box(l+u,.119,.1,.18,.06,2.50,edge);
    box(l,.10,1.34,.2,2.39,2.52,edge);
    box(l,.19,1.68,.38,-.12,.04,'#bdb09d');
    if (seed%3!==1) {
      const u=length*.32;
      box(u,.07,.82,.12,1.19,1.88,edge);
      plane(u-.33,u+.33,1.27,1.80,.152,'#e8d5aa');
    }
  }
  const w=length*.87;
  const h=stepUp+doorTop+.09;
  if (near && !shed && seed%5!==1) {
    plane(-w/2,w/2,h-.74,h+.04,.154,'#533c31');
    plane(-w/2+.08,w/2-.08,h-.66,h-.04,.17,edge);
  }
  if(seed%5!==1) {
    const color=canvas[seed%canvas.length];
    const reach=shed ? (plot.key==='art' && plot.i===6 ? .78 : .87) : 1.06;
    const awning=(l,r,offset,c)=>{
      const at=(u,v)=>up(face(u,v),base+h+.28-v*.34+offset);
      batch.top([at(l,0),at(r,0),at(r,reach),at(l,reach)],c);
    };
    awning(-w/2,w/2,0,color);
    plane(-w/2,w/2,h+.28-reach*.34-.18,h+.28-reach*.34,reach,color);
    if (near && !shed && seed%3===0) {
      for(let u=-w/2;u<w/2-.29;u+=.59) awning(u,u+.28,.018,'#f0dfb9');
    }
  }
  if(!shed && floors>=2 && seed%4<=1) {
    box(0,.43,w,.89,pitch,pitch+.16,'#c6b591','#ead8bb');
    plane(-w/2,w/2,pitch+.16,pitch+1.05,.85,edge,mat.balustrade);
    if(near) box(0,.85,w,.085,pitch+1.02,pitch+1.10,edge);
  }
}

function render(batch,geo,plot,obstacles,lamps,signs) {
  const {frame,ring,w,d,key,seed,floors,roof,shed}=plot;
  const heights=ring.map(p=>geo.heightAt(...p));
  const foot=Math.min(...heights),base=foot+.29;
  const wall=shed ? masonry[seed%masonry.length] : plaster[seed%plaster.length];
  const eave=base+(shed?4.1:3.22)*floors+.28;
  const rise=roof===3 || roof===4 ? 0 : shed?1.46:1.15+(seed%4)*.12;
  prism(batch,ring,foot-.85,eave,wall,null,shed && seed%3!==1 ? mat.dockBrick : mat.limeWash,seed/101);
  roofForm(batch,plot,eave,wall,rise);
  const flatEquipment=!rise && Math.min(w,d)>5;
  obstacles?.add(ring,eave+(flatEquipment?1.85:Math.max(.36,rise+.11)));
  const front=(u,v)=>frame(u,d/2+v);
  const rear=(u,v)=>frame(-u,-d/2-v);
  if (signs && key==='quay' && [5,12,20,31].includes(plot.i)) {
    const label=plot.i===12 ? '沙坡尾避风坞' : plot.i===31 ? '大学路' : '沙坡尾';
    const span=Math.min(3.1,w*.4);
    signs.push({label,a:front(-span,.21),b:front(span,.21),y:base+2.11,height:.64});
  }
  if (lamps && seed%3===1) {
    const [x,z]=front(0,.26);
    lamps.add(x,geo.heightAt(x,z)+2.52,z,'#ffbc7c',.66);
  }
  if(!landmarkTier(batch)) return;
  // The two wings round the small courtyard share a narrow light well.
  // Keep glazing there, without cantilevers through the opposite eaves.
  const inset=key==='mouth' && [1,2].includes(plot.i) || key==='turn' && plot.i===5;
  frontage(batch,geo,front,w,base,plot,true,!inset);
  frontage(batch,geo,rear,w,base,plot,key==='quay' || key==='art',key!=='art' || ![5,9].includes(plot.i));
  for (const sign of [-1,1]) {
    const side=(u,v)=>frame(sign*(w/2+v),-sign*u);
    frontage(batch,geo,side,d,base,plot,shed && sign===1 && d>w && !(key==='art' && plot.i>=10));
  }
}

export function buildShapoweiHouses(batch,geo,lamps,obstacles,signs) {
  for(const [section,[name]] of Object.entries(sections)) {
    drawLandmarkPart(batch,name,(part,first)=>{
      for(const plot of plots) if(plot.key===section)
        render(part,geo,plot,first?obstacles:null,first?lamps:null,first?signs:null);
    },1.75);
  }
}
