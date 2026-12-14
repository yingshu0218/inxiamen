import { groundY, litSurface, mix, prism, cylinder } from './scenery-mesh.js';
import { ellipse, localFrame, paveFootprint, rect, up } from './landmark-forms.js';
import { pathTube } from './landmark-haicang.js';
import { smOne, smTwo, smTwoBridgeWing, smBridge, smTopaz, smThree, smThreeBridge,
  smFourB, smFourC, smFourParking } from './mall-landmark-layout.js';

const silver = '#bec8c9', glass = '#719aa9', trim = '#e0e0d4';
const chaoEntry = localFrame([-208,-2527],-.168);

function mallShell(batch, geo, ring, base, wall, floor, top, roof) {
  prism(batch, ring, Math.min(...ring.map(p=>groundY(geo,...p))) - .6, base + 5.3,
    '#829798', null, litSurface.shopfront, .57);
  prism(batch, ring, base + 5.3, base + floor, wall, null, litSurface.crownMetal, .61);
  prism(batch, ring, base + floor, base + top - .85, wall, null, litSurface.crownMetal, .64);
  prism(batch, ring, base + top - .85, base + top, silver, roof, litSurface.railEave, .64, 0, 22);
}

function facadeBand(batch, a, b, bottom, top, color, kind) {
  const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
  batch.face([up(a,bottom),up(a,top),up(b,top),up(b,bottom)],color,kind,.61,
    [[0,0],[0,top-bottom],[length,top-bottom],[length,0]]);
}

function phaseOne(batch, geo, base, obstacles, signs) {
  const xy = localFrame([-309,-2627],-.178);
  const roof = base + 28.25;
  mallShell(batch,geo,smOne,base,'#849dad',13,28.25,'#828e90');
  const road = [[-379.45,-2714.5],[-342.45,-2515.9]];
  const p = (t) => road[0].map((n,i)=>mix(n,road[1][i],t));
  for (const [a,b] of [[.05,.22],[.39,.49],[.68,.75],[.88,.98]]) {
    facadeBand(batch,p(a),p(b),base+2,base+23,'#6d919c',litSurface.railGlass);
  }
  facadeBand(batch,p(.015),p(.985),base+25.5,base+26.35,trim,litSurface.railEave);
  facadeBand(batch,[-341.5,-2515.8],[-284.1,-2526.4],base+20,base+21.4,'#aeb9b7',litSurface.crownMetal);
  signs.push({label:'SM 城市广场',a:p(.72),b:p(.51),y:base+18.7,height:4.9,ink:'#f4f3e9'});
  for (const [u,v,w,d] of [[-9,-57,39,15],[4,13,38,28],[-12,58,18,24]]) {
    const ring=rect(xy,u,v,w,d);
    prism(batch,ring,roof,roof+2.15,'#acaeaa','#b6b5aa',litSurface.crownMetal,.61,0,22);
    const ridge=rect(xy,u,v,w*.72,d*.32);
    prism(batch,ridge,roof+2.15,roof+2.62,'#aebcb8','#8fa5a6',litSurface.railGlass);
  }
  // White painted bays are visible on the long roof deck.
  for (const u of [25,35]) for (let v=-58;v<75;v+=3.8) {
    const line=rect(xy,u,v,6.2,.14);
    batch.top(line.map(p=>up(p,roof+.035)),'#aaa9a0');
  }
  obstacles.add(smOne,roof+2.65);
}

function phaseTwo(batch, geo, base, obstacles, signs) {
  mallShell(batch,geo,smTwo,base,'#aaa89f',10.5,19.4,'#989997');
  mallShell(batch,geo,smTwoBridgeWing,base,'#aa9990',10.5,21.2,'#9f9e94');
  const xy=localFrame([-534,-2434],-.176);
  const sapphire=rect(xy,0,1,37,145);
  prism(batch,sapphire,base+18.5,base+30.6,'#b6b6ac','#898f91',litSurface.crownMetal,.51,0,22);
  facadeBand(batch,xy(-18.4,73.7),xy(18.4,73.7),base+22,base+26.9,'#779cae',litSurface.railGlass);
  for (const z of [-43,25]) {
    prism(batch,rect(xy,-3,z,8,38),base+30.6,base+31.25,'#aaadaa','#c0c4bd',litSurface.crownMetal);
  }
  const ruby=rect(xy,54,-88,67,25);
  prism(batch,ruby,base+20.65,base+26.3,'#9e706a','#8f918c',litSurface.crownMetal,.57,0,22);
  for (const [bottom,top,color,style] of [
    [-.5,5.1,'#819698',litSurface.shopfront],
    [5.1,10.25,'#aca696',litSurface.crownMetal],
    [10.25,12.45,'#6e8388',litSurface.railGlass],
    [12.45,18.55,'#c2baaa',litSurface.crownMetal],
    [18.55,20.5,'#788786',litSurface.railGlass],
    [20.5,26.55,'#bdb7ab',litSurface.crownMetal],
  ]) {
    cylinder(batch,...smTopaz,base+bottom,base+top,33.4,33.4,color,56,0,color,style);
  }
  const [x,z]=smTopaz;
  cylinder(batch,x,z,base+26.55,base+27.3,34,34,'#d3cec2',56,0,'#69726f',litSurface.railEave);
  cylinder(batch,x,z,base+27.3,base+28.65,16.3,15.5,'#a5aca3',40,0,'#dcddd2',litSurface.crownMetal);
  signs.push({label:'SM 新生活广场',a:xy(-13,73.78),b:xy(16,73.78),y:base+27.25,height:2.8,ink:'#587d96'});
  obstacles.add(smTwo,base+28.2);
  obstacles.add(smTwoBridgeWing,base+21.2);
  obstacles.add(sapphire,base+31.3);
  obstacles.add(ruby,base+26.3);
  obstacles.add(ellipse(localFrame(smTopaz),0,0,34,34,36),base+28.65);
}

function link(batch, start, end, leftY, rightY, width, lamps, obstacles) {
  const dx=end[0]-start[0], dz=end[1]-start[1], length=Math.hypot(dx,dz);
  const xy=localFrame(start,Math.atan2(dz,dx));
  const height=4.75, half=width/2, bays=Math.ceil(length/5.5);
  const p=(s,v,k)=>up(xy(s,v),mix(leftY,rightY,s/length)+k);
  for(let i=0;i<bays;i++){
    const a=i*length/bays,b=(i+1)*length/bays;
    for(const k of [0,height]) {
      batch.top([p(a,-half,k),p(b,-half,k),p(b,half,k),p(a,half,k)],k?trim:'#b7afa0',litSurface.railEave);
    }
    for(const v of [-half,half]){
      batch.face([p(a,v,-.62),p(a,v,height),p(b,v,height),p(b,v,-.62)],glass,litSurface.railGlass,.27,
        [[a,0],[a,height],[b,height],[b,0]]);
      for (const k of [0,height-.26]) {
        batch.face([p(a,v*1.013,k-.21),p(a,v*1.013,k+.26),p(b,v*1.013,k+.26),p(b,v*1.013,k-.21)],trim,litSurface.crownMetal);
      }
      pathTube(batch,i%2 ? [p(a,v*1.027,height-.25),p(b,v*1.027,.2)] : [p(a,v*1.027,.2),p(b,v*1.027,height-.25)],
        .145,trim,5,litSurface.crownMetal);
    }
    if(i%4===0)lamps.add(...p((a+b)*.5,0,height-.4),'#fff1db',1.22);
  }
  obstacles.add(rect(xy,length/2,0,length,width),Math.max(leftY,rightY)+height);
}

function phaseThree(batch, geo, base, obstacles, signs) {
  const roof=base+23.2;
  mallShell(batch,geo,smThree,base,'#b7bdbb',10.5,23.2,'#9fa7a0');
  for (const [a,b] of [[[-523.8,-2657.1],[-496.1,-2564.15]], [[-520.4,-2666.8],[-455.9,-2665.8]],
    [[-495.9,-2563.8],[-555.5,-2557.8]]]) {
    facadeBand(batch,a,b,base+6.4,base+11.2,'#739299',litSurface.railGlass);
    facadeBand(batch,a,b,base+14.5,base+18.5,'#6f9198',litSurface.railGlass);
  }
  const xy=localFrame([-573,-2661],-.174);
  for (const [u,v,w,d] of [[14,18,16,67],[34,-61,58,18],[29,68,20,15]]) {
    const garden=rect(xy,u,v,w,d);
    prism(batch,garden,roof,roof+.55,'#b0afa0','#748c70',litSurface.paleStone);
  }
  const hotel=rect(xy,-8,-9,28,97), crown=base+76.5;
  prism(batch,hotel,roof,crown,'#628892','#b5bfc0',litSurface.office,.43,0,litSurface.railRoof);
  for (let i=0;i<14;i++) {
    const y=roof+i*3.72+.95;
    facadeBand(batch,xy(6.17,-57.5),xy(6.17,39.5),y,y+.73,'#c0c3b7',litSurface.crownMetal);
    facadeBand(batch,xy(-22.17,39.5),xy(-22.17,-57.5),y,y+.73,'#b1b8b0',litSurface.crownMetal);
  }
  prism(batch,rect(xy,-8,-9,27,96),crown,crown+.89,'#c7c9bf','#a5b0ad',litSurface.railEave);
  prism(batch,rect(xy,-10,-19,12,42),crown+.89,crown+3.1,'#a4aaa2','#aab2ab',litSurface.crownMetal);
  signs.push({label:'voco',a:xy(6.35,19),b:xy(6.35,36),y:crown-4.6,height:3.25,ink:'#f8ead1'});
  obstacles.add(smThree,roof+.55);
  obstacles.add(hotel,crown+3.1);
}

function chaoWalkway(batch, a, b, y, width, obstacles, paving='#b2b4ab') {
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  const xy=localFrame(a,Math.atan2(dz,dx));
  const deck=rect(xy,length/2,0,length,width);
  prism(batch,deck,y-.82,y,'#216da8',paving,litSurface.crownMetal);
  for (const v of [-width/2,width/2]) {
    prism(batch,rect(xy,length/2,v,length,.12),y,y+1.24,'#3296ca',null,litSurface.crownMetal);
  }
  obstacles.add(deck,y+1.24);
}

function chaoStairs(batch, obstacles, a, b, bottom, top, width, sides, tread) {
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  const xy=localFrame(a,Math.atan2(dz,dx));
  const count=Math.ceil((top-bottom)/.23), depth=length/count;
  for (let i=0;i<count;i++) {
    const y=mix(bottom,top,(i+1)/count);
    prism(batch,rect(xy,(i+.5)*depth,0,depth,width),y-(top-bottom)/count-.22,y,sides,tread);
  }
  for (const side of [-1,1]) {
    const at=side*(width/2-.08);
    pathTube(batch,[up(xy(0,at),bottom-.12),up(xy(length,at),top-.12)],.12,sides,5,litSurface.crownMetal);
    pathTube(batch,[up(xy(0,at),bottom+1.02),up(xy(length,at),top+1.02)],.06,sides,5,litSurface.crownMetal);
  }
  obstacles.add(rect(xy,length/2,0,length,width),top);
}

function bigBlue(batch, base, obstacles) {
  const xy=localFrame([-247,-2625],-.168);
  const levels=[base+1.1,base+7.9,base+13,base+18.1];
  const blue='#206fae', dark='#195883';
  for (const [i,y] of levels.entries()) {
    chaoWalkway(batch,xy(-10,12),xy(14,12),y,3.4,obstacles,blue);
    if (i>0) chaoWalkway(batch,xy(-10,-11),xy(14,-11),y,3.4,obstacles,blue);
  }
  for (const [i,u] of [-3,8,-3].entries()) {
    const reverse=i===1;
    chaoStairs(batch,obstacles,xy(u,reverse?-9.4:10.4),xy(u,reverse?10.4:-9.4),
      levels[i],levels[i+1],3.25,dark,'#2b7db7');
  }
  chaoWalkway(batch,xy(8,12),xy(8,-11),levels[3],3.4,obstacles,blue);
  for (const point of [[-7,-11],[9,-11],[-7,12],[9,12]]) {
    prism(batch,rect(xy,...point,.34,.38),base,base+20.7,dark,null,litSurface.crownMetal);
  }
  // The screen and blue header stand on the tower side of the open stage.
  const screen=rect(xy,13,0,.32,12);
  prism(batch,screen,base+11.6,base+18.6,'#2d4c59',null,litSurface.crownMetal);
  prism(batch,rect(xy,13,0,1.14,24.3),base+18.6,base+20.7,blue,null,litSurface.crownMetal);
  for (const v of [-12,12]) {
    prism(batch,rect(xy,13,v,.88,.88),base,base+20.7,blue,null,litSurface.crownMetal);
    prism(batch,rect(xy,2.8,v,20.6,.38),base+20.25,base+20.7,blue,null,litSurface.crownMetal);
  }
  obstacles.add(screen,base+20.7);
}

function chaoSouthEntrance(batch, geo, base, obstacles, signs) {
  const entry=chaoEntry;
  const forecourt=rect(entry,-11,12,63,22);
  const grade=groundY(geo,...entry(0,15))+.18;
  prism(batch,forecourt,grade-.36,grade,'#a8a49a','#b1aca0',litSurface.paleStone);
  chaoStairs(batch,obstacles,entry(0,15),entry(0,-12),grade,base+6.6,10.8,'#989e9e','#bfc2b8');
  const balcony=rect(entry,0,-12,13.2,6.2);
  prism(batch,balcony,base+5.95,base+6.6,'#9b9d98','#b8bcb4',litSurface.paleStone);
  const canopy=rect(entry,1,1.7,26,13.4);
  prism(batch,canopy,base+10.7,base+13,'#dadfdc','#d2d8d4',litSurface.crownMetal);
  for(const u of [-10,12.6]){
    prism(batch,rect(entry,u,-1,.82,.92),grade-.45,base+10.7,'#d4d3c8',null,litSurface.paleStone);
  }
  facadeBand(batch,entry(11.9,8.43),entry(-9.5,8.43),base+10.95,base+12.72,'#236491',litSurface.crownMetal);
  signs.push({label:'CHAO BLOCK',a:entry(-9.5,8.48),b:entry(11.9,8.48),
    y:base+10.99,height:1.65,ink:'#ebedf0'});
  obstacles.add(canopy,base+13);
}

function chaoParking(batch, geo, base, obstacles) {
  const ring=smFourParking;
  const roof=base+22.6;
  const bottom=Math.min(...ring.map(p=>groundY(geo,...p)))-.45;
  prism(batch,ring,bottom,roof,'#b0b3a9','#c2bfb3',litSurface.crownMetal);
  const [,b,c,d]=ring;
  for (let y=base+4.6;y<roof-1;y+=3.2) {
    facadeBand(batch,b,c,y,y+1.24,'#717c7d',litSurface.railGlass);
    facadeBand(batch,c,d,y,y+1.24,'#778184',litSurface.railGlass);
  }
  const xy=localFrame([-241,-2797],-.188);
  prism(batch,rect(xy,-3,-4,2.8,37),roof,roof+.55,'#8a8c83','#b0afa3',litSurface.railEave);
  obstacles.add(ring,roof+.55);
  chaoWalkway(batch,[-249,-2771],[-243,-2751],base+13,10.2,obstacles);
}

function phaseFourConstruction(batch, geo, obstacles) {
  const level=Math.max(...smFourC.map(p=>groundY(geo,...p)))+.13;
  prism(batch,smFourC,level-.7,level,'#939084','#a6a08a',litSurface.stone);
  for (let i=0;i<smFourC.length;i++) {
    const a=smFourC[i], b=smFourC[(i+1)%smFourC.length];
    facadeBand(batch,a,b,level,level+2.1,'#788d86',litSurface.crownMetal);
  }
  // The owner still lists 4C as under construction. The two shells are
  // massing estimates from the published design and the reported progress.
  const xy=localFrame([-327,-2794],-.189);
  const podium=rect(xy,0,0,99,64);
  prism(batch,podium,level-.4,level+16,'#8f9490','#a5a5a0',litSurface.stone);
  obstacles.add(podium,level+16);
  for (const [u,v,w,d,h] of [[-25,-9,37,39,61],[22,-5,38,37,64]]) {
    const tower=rect(xy,u,v,w,d), roof=level+h;
    prism(batch,tower,level+16,roof,'#7f8d8b','#949995',litSurface.stone);
    for (let y=level+19;y<roof-1;y+=3.65) {
      prism(batch,rect(xy,u,v,w+.38,d+.38),y,y+.42,'#a9aaa3',null,litSurface.paleStone);
    }
    prism(batch,rect(xy,u+2,v-4,w*.54,d*.52),roof,roof+1.4,
      '#9a9c95','#a2a19a',litSurface.stone);
    obstacles.add(tower,roof+1.4);
  }
}

function phaseFour(batch, geo, base, obstacles, signs) {
  const xy=localFrame([-218,-2641],-.168);
  const [northwest,northeast,southeast,southwest]=smFourB;
  const entranceFloor=[northwest,northeast,southeast,
    chaoEntry(14,3.86),chaoEntry(14,-17),
    southwest.map((s,i)=>mix(s,northwest[i],.091))];
  const bottom=Math.min(...smFourB.map(p=>groundY(geo,...p)))-.6;
  prism(batch,entranceFloor,bottom,base+5.3,'#829798',null,litSurface.shopfront,.57);
  prism(batch,entranceFloor,base+5.3,base+10.7,'#8ea6ac',null,litSurface.railGlass,.61);
  prism(batch,smFourB,base+10.7,base+17.8,'#bac4c5','#a4adab',litSurface.railGlass,.61,0,22);
  for (const [v,w,d,h] of [[-72,37,48,64],[-1,40,47,69],[69,40,45,73]]) {
    const tower=rect(xy,5,v,w,d), y=base+h;
    prism(batch,tower,base+9.2,y,'#547c91','#bac4c3',litSurface.office,.42,0,litSurface.railRoof);
    for (let floor=base+11;floor<y-.9;floor+=3.72) {
      const halfW=w/2+.11, halfD=d/2+.11;
      for (const [a,b] of [[xy(5-halfW,v-halfD),xy(5+halfW,v-halfD)],
        [xy(5+halfW,v-halfD),xy(5+halfW,v+halfD)], [xy(5+halfW,v+halfD),xy(5-halfW,v+halfD)],
        [xy(5-halfW,v+halfD),xy(5-halfW,v-halfD)]]) {
        facadeBand(batch,a,b,floor,floor+.54,'#bec4be',litSurface.crownMetal);
      }
    }
    prism(batch,rect(xy,5,v,w+.28,d+.28),y,y+.72,'#d1d2cb','#879fa7',litSurface.railEave);
    prism(batch,rect(xy,4,v-3,22,16),y+.72,y+2.55,'#a4b0b0','#b6b9b0',litSurface.crownMetal);
    obstacles.add(tower,y+2.55);
  }
  const plaza=localFrame([-266,-2524],-.177);
  const plazaRing=rect(plaza,0,10,92,32);
  const grade=Math.max(...plazaRing.map(p=>groundY(geo,...p)))+.13;
  prism(batch,plazaRing,grade-.65,grade,'#a8a49a','#b1aca0',litSurface.paleStone);
  for (const u of [-31,-20,-9,2,13,24]) {
    for (const v of [6,18]) {
      batch.top(rect(plaza,u,v,.17,4.8).map(p=>up(p,grade+.02)),'#d5cbb6');
    }
  }
  const innerStreet=[[-231,-2530],[-263,-2719],[-256,-2720],[-220,-2531]];
  paveFootprint(batch,innerStreet,(x,z)=>groundY(geo,x,z)+.16,'#acaea5',3);
  chaoSouthEntrance(batch,geo,base,obstacles,signs);
  bigBlue(batch,base,obstacles);
  chaoWalkway(batch,[-263,-2682],[-247,-2683],base+7.9,4.3,obstacles);
  obstacles.add(smFourB,base+17.8);
  chaoParking(batch,geo,base,obstacles);

  phaseFourConstruction(batch,geo,obstacles);
}

export function buildSmXiamen(batch, geo, lamps, obstacles, signs) {
  const east=groundY(geo,-309,-2627), west=groundY(geo,-507,-2432);
  const north=groundY(geo,-543,-2658), chao=groundY(geo,-218,-2641);
  phaseOne(batch,geo,east,obstacles,signs);
  phaseTwo(batch,geo,west,obstacles,signs);
  phaseThree(batch,geo,north,obstacles,signs);
  phaseFour(batch,geo,chao,obstacles,signs);
  const [a,b]=smBridge, deck=west+11.2;
  link(batch,a,b,deck,east+11.6,7.5,lamps,obstacles);
  link(batch,...smThreeBridge,north+10.5,east+11.6,6.1,lamps,obstacles);
}
