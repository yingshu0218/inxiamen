import { MeshBatch, groundY, litSurface, prism, signedArea } from './scenery-mesh.js';
import { residentialFacades, residentialFloorPitch } from './residential-facades.js';
import { localFrame, rect, up } from './landmark-forms.js';
import { siliParcels, siliPoint, siliRing, siliStreets } from './sili-layout.js';
import { buildSimingServiceBody } from './civic-service-centres.js';

// The silhouette stays on the traced eave. Build the glazing behind the piers
// on long wall runs; individual bay widths and recess depths are estimates.
function recessedFacades(batch, outline, bottom, top) {
  const ring=signedArea(outline)>0 ? outline : outline.toReversed();
  const floorPitch=residentialFloorPitch.tower;
  for(let i=0;i<ring.length;i++){
    const a=ring[i], b=ring[(i+1)%ring.length];
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const ux=(b[0]-a[0])/length, uz=(b[1]-a[1])/length;
    const point=(s,depth,y)=>[a[0]+s*ux-depth*uz,y,a[1]+s*uz+depth*ux];
    function panel(s,d,t,e,color,style=0){
      const width=Math.hypot(t-s,e-d), h=top-bottom;
      batch.face([point(s,d,bottom),point(s,d,top),point(t,e,top),point(t,e,bottom)],
        color,style,.24,[[0,0],[0,h],[width,h],[width,0]]);
    }
    // The short returns and end walls read as solid pale wall in the handover views.
    const alongRow=Math.abs(ux*.961-uz*.275)>.84;
    if(length<4.2 || !alongRow){
      panel(0,0,length,0,'#d4cfc2');
      continue;
    }
    const bays=Math.max(1,Math.round(length/5.5));
    const span=length/bays, depth=.62;
    for(let n=0;n<bays;n++){
      const left=n*span+.42,right=(n+1)*span-.42;
      panel(n*span,0,left,0,'#d4cfc2');
      panel(left,0,left,depth,'#b3b0a7');
      panel(left,depth,right,depth,'#869ba1',residentialFacades.tower);
      panel(right,depth,right,0,'#c9c6bc');
      panel(right,0,(n+1)*span,0,'#d4cfc2');
      // Thin projecting sills give the stacked windows a floor rhythm even
      // at a grazing angle. All vertices remain inside the building footprint.
      for(let y=bottom+floorPitch;length>=8 && y<top-.2;y+=floorPitch){
        batch.face([point(left,.20,y-.16),point(left,.20,y),point(right,.20,y),
          point(right,.20,y-.16)],'#aab1af');
        const railTop=Math.min(top,y+.82);
        batch.face([point(left,.27,y),point(left,.27,railTop),point(right,.27,railTop),
          point(right,.27,y)],'#68828b');
        batch.top([point(left,.20,y),point(left,depth,y),point(right,depth,y),
          point(right,.20,y)],'#c6cac3');
      }
      const soffit=[point(left,0,top),point(right,0,top),point(right,depth,top),point(left,depth,top)];
      batch.face(soffit,'#bab9af');
    }
  }
}

export function drawSiliHome(batch, home, bottom, base, index) {
  const ring=home.rings[0], top=base+home.height;
  const deck=home.terrace ? top-2.7 : top;
  prism(batch,ring,bottom,base+3.5,'#ada493','#b9b6aa',litSurface.graniteFacing);
  recessedFacades(batch,ring,base+3.5,deck-.35);
  prism(batch,ring,deck-.35,deck,'#d4cfc2','#969895',0,0,0,22);
  if(home.terrace){
    prism(batch,ring,deck,deck+.65,'#c9c5b9','#d6d3c8',0,0,0,22,[home.terrace]);
    prism(batch,home.roofCore,deck,top-.76,'#b7b6ac',null);
    prism(batch,home.roofCore,top-.76,top-.23,'#697878',null);
    prism(batch,home.roofCore,top-.23,top,'#dedbcf','#d4d0c3',0,0,0,22);
    index.add(home.roofCore,top);
    index.add(ring,deck+.65,[home.terrace]);
  }
  index.add(ring,deck);
}

export function buildSiliGround(parent,geo,material,index,signs,plantings) {
  const batch=new MeshBatch();
  function paving(ring,color,lift=.36) {
    // Short triangles follow the local terrain so long parcels do not slice
    // through the ground mesh between their corners.
    function triangle(a,b,c){
      const cycle=[a,b,c,a,b];
      const lengths=[0,1,2].map(i=>Math.hypot(cycle[i][0]-cycle[i+1][0],cycle[i][1]-cycle[i+1][1]));
      const side=lengths.indexOf(Math.max(...lengths));
      if(lengths[side]<15) {
        batch.top([a,b,c].map(p=>up(p,groundY(geo,...p)+lift)),color,22);
        return;
      }
      const [p,q,r]=cycle.slice(side,side+3);
      const mid=[(p[0]+q[0])/2,(p[1]+q[1])/2];
      triangle(p,mid,r);triangle(mid,q,r);
    }
    for(let i=1;i<ring.length-1;i++)triangle(ring[0],ring[i],ring[i+1]);
  }
  const volume=(ring,height,wall,roof,style=1) => {
    const levels=ring.map(p=>groundY(geo,...p)),top=Math.max(...levels)+height;
    prism(batch,ring,Math.min(...levels)-.45,top,wall,roof,style,.28,0,22);
    index.add(ring,top);
    return top;
  };
  // The B17 parcel paving follows the terrain under the registered school field.
  for(const [parcel,ring] of Object.entries(siliParcels))
    paving(ring,'#bcb9a8',parcel==='B17'?.06:.36);
  for(const {length,width,xy} of siliStreets){
    paving(rect(xy,length/2,0,length,width+2.8),'#b7b6a9',.41);
    paving(rect(xy,length/2,0,length,width),'#80837e',.54);
    for(let u=4;u<length-2;u+=11)
      paving(rect(xy,u,0,3.4,.15),'#c5c2ae',.62);
  }
  // Planted islands and meandering paved walks occupy the open space between
  // the two rows. Keep the connecting street between B06 and B07 clear.
  // Planted areas digitised between the B06 and B07 rows, including the
  // paved cross passages. No inferred planting in the B25 street corner.
  const beds=[
    [[91,303],[137,288],[159,282],[168,286],[160,298],[117,316],[92,318]],
    [[169,282],[197,268],[231,261],[246,265],[231,275],[189,291],[171,289]],
    [[250,263],[296,247],[312,244],[320,254],[307,266],[273,277],[254,273]],
    [[402,213],[428,207],[450,203],[461,211],[453,222],[414,234]],
    [[469,199],[498,187],[520,185],[526,193],[518,202],[480,214]],
  ];
  for(const outline of beds) paving(siliRing(outline),'#819775',.72);
  // Representative crown centres read in the LG04 frame, 2025-03-20.
  // Last two entries are small shrubs in the B07 court, using the shrub atlas.
  const courtPlantings=[
    [104,308,3.8,1],[123,300,4.6,2],[145,292,4.1,0],
    [185,281,4.0,2],[202,275,4.0,1],[214,278,3.7,0],
    [273,261,3.8,1],[293,255,4.4,2],
    [437,213,2.1,8],[504,195,2.3,9],
  ];
  for(const [u,v,size,form] of courtPlantings){
    const [x,z]=siliPoint([u,v]);
    plantings.push([x,groundY(geo,x,z)+.72,z,size,form,.56]);
  }
  const school='#d3cdbd', cement='#bcbcb0';
  // Three connected wings and a west circulation spine border two open courts.
  const shell=siliRing([
    [636,282],[473,330],[485.5,356.9],[521,488],[547,481],[546.7,480],
    [594.9,466.3],[607,509],[682,489],[666,435],[600.6,453.6],[597.8,441.3],
    [604,445],[616,398],[602,399],[587,435],[593.7,438.9],[539.5,453.9],
    [526.9,408.2],[602,387],[600.6,381.4],[604,383],[623.4,318.1],[645,312]
  ]);
  const voids=[siliRing([
    [618.6,319.4],[605,328],[589.2,369.1],[521.3,387.9],[510.8,349.8]
  ])];
  const campusLevels=shell.map(p=>groundY(geo,...p));
  const schoolTop=Math.max(...campusLevels)+23;
  prism(batch,shell,Math.min(...campusLevels)-.45,schoolTop,school,cement,20,.32,0,22,voids);
  index.add(shell,schoolTop,voids);
  const roofCourt=(px,py,w,d,level)=>{
    const xy=localFrame(siliPoint([px,py]),-.28);
    const court=rect(xy,0,0,w,d);
    batch.top(court.map(p=>up(p,level+.18)),'#5f7b9d');
    const paint=(u,v,ww,dd)=>batch.top(rect(xy,u,v,ww,dd).map(p=>up(p,level+.22)),'#d3cfb3');
    for(const v of [-d*.43,d*.43])paint(0,v,w*.91,.15);
    for(const u of [-w*.45,0,w*.45])paint(u,0,.15,d*.87);
  };
  const blueRoof=rect(localFrame(siliPoint([558,321]),-.28),0,0,64,10);
  batch.top(blueRoof.map(p=>up(p,schoolTop+.18)),'#5c7494');
  roofCourt(636,472,28,17,schoolTop);
  buildSimingServiceBody(batch,geo,index);
  volume(siliRing([[421,367],[444,361],[487,509],[464,515]]),12,'#bfbcb1','#a6aca3',20);

  // The school-side market is semi-underground. Build only its visible mouth.
  // Steps descend from the paved landing to terrain level, under the gable.
  const xy=localFrame(siliPoint([494,512]),-.278), y=groundY(geo,...xy(0,0))+.35;
  const slab=(u,v,w,d,h0,h1,wall,roof) =>
    prism(batch,rect(xy,u,v,w,d),y+h0,y+h1,wall,roof);
  for (let i=0;i<12;i++) slab(0,-1+i*.55,5.5,.56,-.4,.18+i*.16,'#a9a59b','#c9c7b9');
  for(const u of [-3.08,3.08]){
    slab(u,-2,1.6,2,-.55,2.7,'#a57664','#ba8876');
    slab(u*.96,2.1,.28,7.6,-.3,2.15,'#aaa69a','#bdb7a5');
  }
  slab(0,-2,7.75,1.9,2.7,3.65,'#a36c5b','#d3cbbc');
  const gable=[[-3.93,3.6],[-3.93,4.32],[-2.1,4.46],[0,6.05],[2.1,4.46],[3.93,4.32],[3.93,3.6]];
  for(let i=0;i<gable.length-1;i++){
    const [a,ha]=gable[i],[b,hb]=gable[i+1];
    if(b<=a)continue;
    batch.face([up(xy(a,-.98),y+3.6),up(xy(b,-.98),y+3.6),up(xy(b,-.98),y+hb),up(xy(a,-.98),y+ha)],'#e8ded0');
  }
  signs.push({label:'四里菜市场',ink:'#f3d594',a:xy(-2.3,-1.025),b:xy(2.3,-1.025),y:y+2.78,height:.76});
  const mesh=batch.finish(parent,material,'湖滨四里院落、滨东小学四里校区与四里市集入口');
  mesh.castShadow=mesh.receiveShadow=true;
}
