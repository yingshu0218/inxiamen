import { cylinder, groundY, inRing, litSurface, prism } from './scenery-mesh.js';
import { localFrame, rect, up } from './landmark-forms.js';
import { pathTube } from './landmark-haicang.js';
import { firstWharfLayout as plan } from './resident-ferry-layout.js';

const deckColor='#bcb6a7', metal='#b7c4bf', glass='#648282';
const angle = (a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const mid = (a,b)=>a.map((p,i)=>(p+b[i])/2);
const span = (a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const lineFrame = (a,b)=>localFrame(mid(a,b),angle(a,b));

const entranceAngle = Math.atan2(43.6,-5.8);
const entrance = localFrame([-5915.45,1777.7],entranceAngle);
const entranceHall = [[-5918.5,1754.9],[-5906.5,1756.9],[-5912.1,1800.5],[-5924.3,1798.9]];
export function firstWharfReserved(x,z) {
  return x>-5926 && x<-5905 && z>1753 && z<1802 && inRing(x,z,entranceHall);
}

function canopy(batch,xy,y,width,depth) {
  const corners=rect(xy,0,0,width,depth);
  const ridge=[up(xy(-width*.26,0),y+2.35),up(xy(width*.26,0),y+2.35)];
  const edge=corners.map(p=>up(p,y));
  batch.top([edge[0],edge[1],ridge[1],ridge[0]],'#deded0');
  batch.top([edge[3],edge[2],ridge[1],ridge[0]],'#e3e2d6');
  batch.top([edge[0],edge[3],ridge[0]],'#d7dbd3');
  batch.top([edge[1],edge[2],ridge[1]],'#d7dbd3');
  for(const p of corners) cylinder(batch,...p,y-3.9,y,.132,.108,metal,7);
}

export function buildFirstWharf(batch,geo,lamps,obstacles,signs) {
  const y=plan.landingHeight, floatY=plan.floatHeight;
  const walkFrame=lineFrame(...plan.shoreWalk), length=span(...plan.shoreWalk);
  const walk=rect(walkFrame,0,0,length,20);
  prism(batch,walk,y-.65,y,metal,deckColor,litSurface.stone);
  obstacles.add(walk,y);
  for(let u=-length/2+6;u<length/2;u+=15)for(const v of [-7,7])
    cylinder(batch,...walkFrame(u,v),-3,y-.52,.8,.54,'#7c8277',8);
  for(const v of [-9.5,9.5]){
    pathTube(batch,[up(walkFrame(-length/2,v),y+.93),up(walkFrame(length/2,v),y+.93)],.066,metal,5);
    for(let u=-length/2+1;u<length/2;u+=3.1)cylinder(batch,...walkFrame(u,v),y,y+.94,.056,.056,metal,6);
  }
  for(const u of [-44,-28,-11,9,31])canopy(batch,(a,b)=>walkFrame(a+u,b),y+3.9,13,16.3);

  prism(batch,entranceHall,y-.44,y+.04,metal,deckColor);
  for(const side of [-1,1]){
    const wall=rect(entrance,side*13.8,0,15,11.8);
    prism(batch,wall,y,y+3.54,glass,deckColor,litSurface.ferryGlass);
  }
  prism(batch,rect(entrance,0,0,45.4,13),y+3.53,y+4.02,metal,'#e1e4dc');
  // The road/BRT side opens onto the same waiting complex.
  const threshold=lineFrame(plan.entry,plan.transfer), transferLength=span(plan.entry,plan.transfer);
  const halfTransfer=transferLength/2;
  const streetY=groundY(geo,...plan.transfer)+.29;
  const ramp=rect(threshold,0,0,transferLength,5.0);
  const elevations=[y-.04,streetY,streetY,y-.04];
  batch.top(ramp.map((p,i)=>up(p,elevations[i])),deckColor);
  for(const [a,b] of [[0,1],[2,3]])
    batch.face([up(ramp[a],elevations[a]-.28),up(ramp[b],elevations[b]-.28),
      up(ramp[b],elevations[b]),up(ramp[a],elevations[a])],metal);
  for(const offset of [-2.45,2.45])
    pathTube(batch,[up(threshold(-halfTransfer,offset),y+.89),up(threshold(halfTransfer,offset),streetY+.93)],.063,metal,5);
  for(const v of [-6.59,6.59])signs.push({label:'厦门第一码头',a:entrance(-8*Math.sign(v),v),b:entrance(8*Math.sign(v),v),
    y:y+2.15,height:1.14});
  obstacles.add(entranceHall,y+4.02);

  const outer=plan.outerDeck;
  prism(batch,outer,-.53,y,metal,deckColor,litSurface.stone);
  obstacles.add(outer,y);
  const outerFrame=localFrame([-6026,1750],plan.angle);
  for(const u of [-25,-8,14,29])canopy(batch,(a,b)=>outerFrame(a+u,b),y+3.9,13,20);
  const floatFrame=localFrame(plan.floatCenter,plan.angle), float=rect(floatFrame,0,0,...plan.floatSize);
  prism(batch,float,-.47,floatY,'#5b6968','#a6a89d');
  obstacles.add(float,floatY);
  canopy(batch,floatFrame,floatY+3.9,44,10.5);
  for(const end of [-1,1]){
    for(const v of [-5,0,5])cylinder(batch,...floatFrame(end*29.65,v),.12,1.55,.38,.36,'#424745',8);
    lamps.add(...up(floatFrame(end*25,5.5),floatY+3.7),'#fee3b2',.8);
  }
  for(const [shore,dock] of plan.floatBridges){
    const frame=lineFrame(shore,dock), len=span(shore,dock), half=len/2;
    batch.top([up(frame(-half,-2),y),up(frame(half,-2),floatY),up(frame(half,2),floatY),up(frame(-half,2),y)],deckColor);
    for(const v of [-2,2])pathTube(batch,[up(frame(-half,v),y+1.03),up(frame(half,v),floatY+1.03)],.08,metal,5);
    obstacles.add(rect(frame,0,0,len,4),y+1.03);
  }
}
