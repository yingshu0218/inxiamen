import { stageCentre, stageRadius, stageLevel, stageLanding, stageOuterRadius } from './stage-layout.js';
import { pathTube } from '../landmark-haicang.js';
import { campusCollisions } from './traversal.js';
import { cylinder, groundY, litSurface as mat, prism } from '../scenery-mesh.js';
import { ellipse, foundation, localFrame, paveFootprint, rect, terrace, up } from '../landmark-forms.js';
import { drawLandmarkPart, landmarkTier } from '../landmark-detail.js';
import { measuredPath, ribbon } from '../old-town-layout.js';

const limestone = '#c9bdab', granite = '#b7ab9d', window = '#4c5c58';
const west = localFrame([-3689.5,4468.1], .458);
const boxue = localFrame([-3195.5,4694.5], .042);
const enming = localFrame([-3230.3,4625.5], .413);
const wang = localFrame([-3090.9,4135.4], .463);

function block(batch, frame, u,v,w,d,base,top,color,style=mat.graniteFacing) {
  prism(batch,rect(frame,u,v,w,d),base,top,color,color,style);
}

function sign(signs,frame,u,v,y,width,height,label) {
  signs.push({label,a:frame(u-width/2,v),b:frame(u+width/2,v),y,height,ink:'#e8c07a'});
}

function rowsOfWindows(batch,frame,u,v,width,bays,base,floors,pitch) {
  const opening=Math.min(1.7,width/bays*.49);
  for(let f=0;f<floors;f++) for(let i=0;i<bays;i++) {
    const x=u+width*((i+.5)/bays-.5), sill=base+1.05+pitch*f;
    block(batch,frame,x,v,opening,.13,sill,sill+pitch*.51,window,mat.hallWindow);
  }
}

// East is into campus. The opening, side returns and suspended inner lintel
// follow the 2025-03-20 west elevation; the gate is open beneath the lintels.
function westGate(batch,geo,obstacles,signs) {
  const front=localFrame(west(0,0),.458+Math.PI/2);
  const y=groundY(geo,...west(0,0))+.23;
  const span=26, halfOpening=5.5;
  for(const s of [-1,1]) {
    const width=span/2-halfOpening, u=s*(halfOpening+width/2);
    const pier=rect(front,u,0,width,3.8);
    foundation(batch,geo,pier,y,granite,limestone);
    prism(batch,pier,y,y+6.05,limestone,limestone,mat.graniteFacing);
    obstacles?.add(pier,y+7.25);
  }
  for(let i=0;i<16;i++) {
    const a=span*(i/16-.5),b=a+span/16;
    const crest=u=>y+6.9+.9*Math.pow(2*Math.abs(u)/span,2);
    const corners=rect(front,(a+b)/2,0,b-a,3.8);
    const rim=[crest(a),crest(b),crest(b),crest(a)];
    batch.top(corners.map((q,j)=>up(q,rim[j])),limestone,mat.graniteFacing);
    for(const v of [-1.9,1.9]) {
      const wall=[up(front(a,v),y+5.25),up(front(b,v),y+5.25),up(front(b,v),crest(b)),up(front(a,v),crest(a))];
      batch.face(v>0?wall:wall.toReversed(),limestone,mat.graniteFacing);
    }
    batch.face(corners.map(q=>up(q,y+5.25)),'#998e80');
  }
  for(const u of [-13,13]) {
    const quad=[up(front(u,-1.9),y+6.05),up(front(u,1.9),y+6.05),up(front(u,1.9),y+7.8),up(front(u,-1.9),y+7.8)];
    batch.face(u<0?quad.toReversed():quad,limestone,mat.graniteFacing);
  }
  block(batch,front,0,-.8,11.1,2.4,y+4.33,y+4.77,granite);
  obstacles?.overhead(rect(front,0,0,11,3.8),y+5.25,y+6.9);
  obstacles?.overhead(rect(front,0,-.8,11.1,2.4),y+4.33,y+4.77);
  if(signs)sign(signs,front,0,1.94,y+5.48,7.2,1.02,'廈 門 大 學');
}

function pave(batch,geo,path,width,color,lift=.27) {
  ribbon(batch,measuredPath(path).sections(2.4),-width/2,width/2,
    (x,z)=>Math.max(0,geo.roadTerrainAt(x,z)) + lift,color,mat.railPlaza);
}

function westCourt(batch,geo,obstacles) {
  // The walks flank the fountain on the approach to the broad Qunxian Road.
  for(const s of [-1,1]) {
    const points=[west(-10,s*2.7),west(6,s*3.1),west(16,s*8),west(50,s*8.4),
      west(66,s*7.4),west(76,s*3.7)];
    pave(batch,geo,points,4,'#c2b9a6');
  }
  // Real axis transitions to the existing road on the north of the lawn.
  pave(batch,geo,[west(63,-7.4),[-3619,4486],[-3614.5,4485.4]],4,'#b7b09c');
  const pool=rect(west,34.4,0,29,9.5);
  const y=terrace(batch,geo,pool,.19,'#9b9180');
  block(batch,west,34.4,0,27.8,8.35,y,y+.12,'#708782',mat.greenGlass);
  obstacles?.add(pool,y+.28);
  if(landmarkTier(batch)>0){
    // Paired dark fins of the fountain are legible in the dated axial photo.
    for(const s of [-1,1]){
      const shape=[up(west(40,0),y+.23),up(west(39,s*2.3),y+2.25),up(west(37,s*3.15),y+2.65),up(west(38,s*.65),y+.3)];
      batch.face(shape,'#404a49');batch.face(shape.toReversed(),'#404a49');
    }
  }
}

function simpleHip(batch,frame,u,v,w,d,y,rise,color) {
  const edges=rect(frame,u,v,w,d), a=up(frame(u-w/2+Math.min(d*.34,w*.3),v),y+rise);
  const b=up(frame(u+w/2-Math.min(d*.34,w*.3),v),y+rise);
  const q=edges.map(p=>up(p,y));
  for(const face of [[q[0],q[1],b,a],[q[1],q[2],b],[q[2],q[3],a,b],[q[3],q[0],a]])
    batch.top(face,color,mat.pantile);
}

function boxueMuseum(batch,geo,obstacles,signs) {
  const base=terrace(batch,geo,rect(boxue,0,0,49,12),.23), h=11.4;
  const bays=[[0,0,32.4,12.4],[-20.4,0,9,18.3],[20.4,0,9,18.5]];
  for(const [u,v,w,d] of bays) {
    const ring=rect(boxue,u,v,w,d);
    foundation(batch,geo,ring,base,granite,limestone);
    prism(batch,ring,base,base+h,limestone,limestone,mat.graniteFacing);
    const across=u!==0, frame=across?localFrame(boxue(u,v),.042+Math.PI/2):boxue;
    simpleHip(batch,frame,0,0,(across?d:w)+.75,(across?w:d)+.75,base+h,across?2.45:1.75,across?'#a16b52':'#b8aa96');
    obstacles?.add(ring,base+h+(across?2.45:1.75));
    if(landmarkTier(batch)>0)for(const s of [-1,1])rowsOfWindows(batch,boxue,u,v+s*(d/2+.065),w-.8,Math.round(w/4.3),base,3,3.65);
  }
  // The museum fronts west, with three arches below the open upper loggia.
  const westEnd=localFrame(boxue(-24.9,0),.042+Math.PI/2);
  block(batch,westEnd,0,.03,16.9,.26,base,base+7.55,'#57554b');
  for(const u of [-6.6,-2.2,2.2,6.6])block(batch,westEnd,u,.35,.55,.72,base,base+7.55,limestone);
  for(const y of [3.05,6.95])block(batch,westEnd,0,.34,16.9,.75,base+y,base+y+.64,limestone);
  if(landmarkTier(batch)>0)for(const u of [-4.4,0,4.4]){
    for(let i=0;i<10;i++){
      const point=k=>{const a=Math.PI*(1-k/10);return [u+1.94*Math.cos(a),base+1.78+1.22*Math.sin(a)];};
      const [x,y]=point(i),[X,Y]=point(i+1);
      const face=[up(westEnd(x,.73),y),up(westEnd(X,.73),Y),up(westEnd(X,.73),base+3.1),up(westEnd(x,.73),base+3.1)];
      batch.face(face,limestone,mat.graniteFacing);
    }
  }
  block(batch,westEnd,0,.77,7.4,.15,base+3.18,base+3.92,'#37362e');
  if(signs)sign(signs,westEnd,0,.86,base+3.27,7.1,.56,'厦门大学人类博物馆');
}

function scienceHall(batch,geo,obstacles,signs) {
  // Surveyed footprint, including the two curved returns facing the south court.
  const ring=[[-3288.5,4636.5],[-3288,4641],[-3282,4649.5],[-3275,4652.5],[-3261,4649.5],[-3256.5,4652.5],[-3246.5,4652.5],[-3217.5,4661],[-3215.5,4656],[-3194,4665.5],[-3189.5,4656.5],[-3182.5,4652.5],[-3176.5,4642],[-3176,4636.5],[-3177.5,4633.5],[-3174.5,4627],[-3265,4586]];
  const base=terrace(batch,geo,ring,.18);
  prism(batch,ring,base,base+10.2,'#acaa99','#b4ae9a',mat.hallWindow);
  obstacles?.add(ring,base+10.2);
  const sample=(u,t,side)=>{
    const v=side*(21*(1-t)+.9*t), y=base+11.1+15.2*t*t+1.5*Math.pow(Math.abs(u/49),4)*(1-t);
    return up(enming(u,v),y);
  };
  for(const side of [-1,1]){
    for(let i=0;i<16;i++) for(let j=0;j<7;j++){
      const u=-49+98*i/16,U=u+98/16,t=j/7,T=(j+1)/7;
      const roof=[sample(u,t,side),sample(U,t,side),sample(U,T,side),sample(u,T,side)];
      batch.top(roof,'#397e74',mat.greenGlass);
      if(landmarkTier(batch)===2 && i%2===0){
        batch.top([roof[0],sample(u+.29,t,side),sample(u+.29,T,side),roof[3]].map(([x,y,z])=>[x,y+.045,z]),'#bfd1bd');
      }
    }
    for(const u of [-49,49])for(let j=0;j<7;j++) {
      const a=sample(u,j/7,side), b=sample(u,(j+1)/7,side);
      const face=[a,b,[b[0],base+10.18,b[2]],[a[0],base+10.18,a[2]]];
      batch.face(face,'#788984',mat.hallWindow);batch.face(face.toReversed(),'#788984',mat.hallWindow);
    }
    if(landmarkTier(batch)>0)for(let i=0;i<12;i++)
      block(batch,enming,-44+i*8,side*18,1,1.2,base+.1,base+11.8,'#bbb9a8');
    // Equal-height contour bands give collision the stepped height of the roof.
    if(obstacles)for(let j=0;j<7;j++){
      const a=sample(0,j/7,side),b=sample(0,(j+1)/7,side);
      const footprint=[sample(-49,j/7,side),sample(49,j/7,side),sample(49,(j+1)/7,side),sample(-49,(j+1)/7,side)].map(([x,,z])=>[x,z]);
      obstacles.add(footprint,Math.max(a[1],b[1]));
    }
  }
  block(batch,enming,0,0,98,1.9,base+10.15,base+26.36,'#c9c8b7');
  obstacles?.add(rect(enming,0,0,98,1.9),base+26.36);
  if(signs)sign(signs,localFrame(enming(-48,0),.413+Math.PI/2),0,1.03,base+7.2,8,.95,'科学艺术中心');
}

function wangHouse(batch,geo,obstacles) {
  const ring=rect(wang,0,0,17.1,19.5),base=terrace(batch,geo,ring,.16);
  prism(batch,ring,base,base+10.15,'#dedad0','#bfae9a',mat.graniteFacing);
  simpleHip(batch,wang,0,0,18,20.2,base+10.15,2.8,'#af7253');
  obstacles?.add(ring,base+12.95);
  if(landmarkTier(batch)===0)return;
  for(const s of [-1,1]) {
    rowsOfWindows(batch,wang,0,s*9.81,15.2,5,base,3,3.1);
    const side=localFrame(wang(s*8.6,0),.463+Math.PI/2);
    rowsOfWindows(batch,side,0,0,17.3,5,base,3,3.1);
  }
  // The school photograph shows three colonnaded galleries opening to the court.
  for(const floor of [0,1,2]){
    const h=base+floor*3.2;
    block(batch,wang,0,9.82,12.2,.29,h+.1,h+3.0,'#705f51');
    for(const u of [-6,-2,2,6])block(batch,wang,u,10,.4,.65,h,h+3.1,limestone);
    if(floor)for(let i=-11;i<=11;i++)block(batch,wang,i*.5,10,.12,.17,h+.12,h+.74,limestone);
    block(batch,wang,0,10,12.3,.46,h+.74,h+.85,limestone);
  }
  for(const h of [3.24,6.44,9.86])block(batch,wang,0,0,17.42,19.8,base+h,base+h+.16,'#bdad91');
}

function marineMuseum(batch,geo,obstacles) {
  // East roof group in the 182 Daxue Road compound. The bright centre roof,
  // red tiled wings and west courtyard have separate footprints in the image.
  const buildings=[
    [[-3500.7,4923.6],.14,22.0,23.0,12.6,'#dddad0'],
    [[-3506.0,4909.1],.13,32.2,6.8,14.4,'#af7455'],
    [[-3514.0,4938.4],.13,66.1,7.3,15.2,'#b67e60'],
    [[-3485.9,4924.0],1.70,24.5,4.4,10.6,'#ac7556'],
  ];
  for (const [at,axis,w,d,h,roof] of buildings) {
    const frame=localFrame(at,axis),ring=rect(frame,0,0,w,d);
    const y=terrace(batch,geo,ring,.18);
    prism(batch,ring,y,y+h-1.6,'#d7c6ac',roof,mat.graniteFacing);
    simpleHip(batch,frame,0,0,w+.55,d+.6,y+h-1.6,1.6,roof);
    obstacles?.add(ring,y+h);
    if(landmarkTier(batch)>0)for(const side of [-1,1])
      rowsOfWindows(batch,frame,0,side*(d/2+.065),w-1,Math.max(3,Math.floor(w/4)),y,3,3.4);
  }
  // The neighbouring west block is split from the old common footprint in the
  // ordinary survey. Keep this long roof and its north return outside the court.
  const westRoof=[[-3533.5,4878.8],[-3522.3,4881.7],[-3532.2,4927.9],[-3545.0,4925.3]];
  const northRoof=[[-3522.3,4881.7],[-3512.2,4885.1],[-3518.1,4907.0],[-3527.5,4905.5]];
  const base=terrace(batch,geo,westRoof,.18), wall=base+10.2;
  for(const [ring,top,roof] of [[westRoof,wall,'#bbb2a1'],[northRoof,wall-.48,'#99988d']]){
    foundation(batch,geo,ring,base,granite,limestone);
    prism(batch,ring,base,top,'#c7b9a2',roof,mat.graniteFacing);
    obstacles?.add(ring,top);
  }
  const ridge=localFrame([-3531.4,4903.8],1.791);
  simpleHip(batch,ridge,0,0,45.4,6.45,wall+.02,1.3,'#ad7a59');
  obstacles?.add(rect(ridge,0,0,45.4,6.45),wall+1.32);

}

function lakeStage(batch,geo) {
  const frame=localFrame(stageCentre,-.35);
  // All concentric treads share the platform rim vertices, including the two
  // ends of the arc, so a walk cannot slip through mismatched polygon chords.
  const arcStart=-1.24,arcEnd=1.28;
  const angles=Array.from({length:64},(_,i)=>(i-32)*Math.PI/32);
  angles.push(arcStart,arcEnd);
  angles.sort((a,b)=>a-b);
  const ring=angles.map(a=>frame(stageRadius*Math.cos(a),stageRadius*Math.sin(a)));
  const top=stageLevel(geo);
  foundation(batch,geo,ring,top,'#968c79','#bdb2a1',mat.railPlaza);
  const outerEdge=stageOuterRadius, end=[-3015,4587];
  const approachAngle=Math.atan2(end[1]-stageCentre[1],end[0]-stageCentre[0]);
  const start=[stageCentre[0]+outerEdge*Math.cos(approachAngle),stageCentre[1]+outerEdge*Math.sin(approachAngle)];
  ribbon(batch,measuredPath([start,end]).sections(1.8),-1.25,1.25,
    (x,z)=>stageLanding(x,z,top+.52,outerEdge,geo.roadTerrainAt(x,z)+.27),'#b6ac98',mat.railPlaza);
  // Concentric stone apron opens inland; the projecting round stage faces west.
  const arc=angles.filter(a=>a>=arcStart && a<=arcEnd);
  for(let i=1;i<arc.length;i++) {
    const a=arc[i-1],b=arc[i];
    for(let j=0;j<4;j++) {
      const tread=(outerEdge-stageRadius)/4;
      const inner=stageRadius+j*tread,outer=inner+tread;
      const p=(angle,r)=>frame(r*Math.cos(angle),r*Math.sin(angle));
      const y=top+.13*(j+1);
      const points=[p(a,inner),p(b,inner),p(b,outer),p(a,outer)];
      batch.top(points.map(q=>up(q,y)),j%2?'#bfb4a3':'#cabeaa',mat.railPlaza);
      batch.face([up(points[0],y-.15),up(points[1],y-.15),up(points[1],y),up(points[0],y)],granite);
    }
  }
}

function founderCourt(batch,geo,obstacles) {
  const centre=[-3513.5,4544], frame=localFrame(centre,.458);
  const plinth=rect(frame,0,0,1.7,1.45);
  const bed=ellipse(frame,0,0,4.95,4.95,36);
  const ground=terrace(batch,geo,bed,.38,'#778151');
  const foot=ground+2.32, bronze='#484d45';
  block(batch,frame,0,0,1.95,1.75,ground,ground+.22,'#94877c');
  block(batch,frame,0,0,1.7,1.45,ground+.22,foot,'#95877e');
  obstacles?.add(plinth,foot+2.8);
  const point=(u,v,h)=>up(frame(u,v),foot+h);
  const tube=(points,r)=>pathTube(batch,points.map(p=>point(...p)),r,bronze,8);
  for(const sign of [-1,1]){
    tube([[sign*.20,0,.07],[sign*.17,0,.66],[sign*.16,0,1.22]],.15);
    tube([[sign*.35,0,2.13],[sign*.42,.10,1.71],[sign*.40,.20,1.37]],.106);
  }
  cylinder(batch,...centre,foot+1.12,foot+2.15,.33,.41,bronze,12);
  cylinder(batch,...centre,foot+2.15,foot+2.34,.27,.15,bronze,12);
  cylinder(batch,...centre,foot+2.30,foot+2.66,.15,.22,bronze,12);
  cylinder(batch,...centre,foot+2.66,foot+2.80,.22,.11,bronze,12);
  if(landmarkTier(batch)>0){
    tube([[-.40,.23,.06],[-.40,.23,1.39],[-.32,.19,1.45]],.033);
    const [x,z]=frame(.44,.19);
    cylinder(batch,x,z,foot+1.24,foot+1.30,.26,.26,bronze,12);
    cylinder(batch,x,z,foot+1.30,foot+1.48,.18,.13,bronze,12);
  }
}

const southWalk=[[-3328,4675],[-3319,4681],[-3305,4686],[-3287,4687],[-3268,4688],[-3247,4690],[-3223,4693.4]];
const hillWalk=[[-3236,4692],[-3238,4705],[-3241,4717],[-3240,4729.4]];
const galleryCourt=[
  [[-3593.8,4464.8],[-3593,4463],[-3587,4451],[-3583,4444]],
  [[-3452,4533],[-3448,4520],[-3442,4507],[-3437,4497]],
];

function courtsAndPaths(batch,geo) {
  pave(batch,geo,southWalk,3.1,'#b0a68d');
  pave(batch,geo,hillWalk,2.1,'#b8ab92');
  for(const path of galleryCourt)pave(batch,geo,path,2.45,'#adab92');
  // Stone plaza west of Enming: keep the northern lane and planted bays open.
  const plaza=[[-3318,4619],[-3305,4591],[-3296,4577],[-3274,4586],[-3290,4622],[-3307,4637]];
  paveFootprint(batch,plaza,(x,z)=>Math.max(0,geo.roadTerrainAt(x,z))+.29,'#c7bdac',3,mat.railPlaza);
}

export function buildXmuSiming(batch,geo,obstacles,signs,plantings) {
  // Visible crowns on the south-shore strip, museum garden and the Jiannan slope.
  for(const [x,z,r] of [[-3253,4584,3.4],[-3225,4592,3.8],[-3192,4601,3.6],[-3172,4611,3.2],[-3138,4624,3.8],[-3119,4637,4.5],[-3275,4700,4.3],[-3261,4709,3.9],[-3296,4723,4.6],[-3186,4720,4.5],[-3159,4728,4.2]]){
    if(!geo.waterAt(x,z))plantings.push([x,groundY(geo,x,z),z,r,4,.65]);
  }
  const collisions=campusCollisions(geo,obstacles);
  for(const [label,build] of [
    ['群贤楼前陈嘉庚铜像',founderCourt],['群贤校门',westGate],['门内水池及步道',westCourt],['博学楼人类博物馆',boxueMuseum],
    ['恩明楼科学艺术中心',scienceHall],['曾呈奎楼海洋科技博物馆',marineMuseum],
    ['芙蓉湖东岸圆台',lakeStage],['群贤后院与博学楼西侧步道',courtsAndPaths],['大南路8号王亚南纪念馆',wangHouse],
  ]) drawLandmarkPart(batch,label,(part,register=true)=>build(part,geo,register?collisions:null,register?signs:null));
}
