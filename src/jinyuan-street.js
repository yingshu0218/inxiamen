import { MeshBatch, inRing, litSurface, prism } from './scenery-mesh.js';
import { measuredPath, ribbon } from './measured-path.js';
import { localFrame, rect, paveFootprint, up } from './landmark-forms.js';

// Local roof axes traced on the 2025-03-20 Vantor image, WGS84 to city metres.
export const gardenFrame = localFrame([-2212,932], -.277);
export const gardenRows = [
  // West/east extents, north/south eaves, estimated occupied floors, roof head positions.
  [5,63,-3.5,11.5,7,[10,30,50]], [68,128,-4,11,7,[9,28,48]],
  [3,64,-33,-17,7,[12,33,53]], [68,123,-33,-17,7,[9,28,47]],
  [4,61,-62,-48,6,[12,29,49]], [72,122,-62,-48.5,6,[10,28,43]],
];
// Lengthwise positions and colours of the larger, shallow additions visible
// on the flat terraces. Small fittings are below the reliable image scale.
const terraceCovers = [
  [[20,8,'#949b8f'],[46,9,'#d2ccc0'],[58,5,'#b3b7a9']],
  [[76,8,'#b7917b'],[92,7,'#aaaa98'],[107,7,'#766f67'],[119,8,'#b7b09e']],
  [[14,7,'#a3adac'],[38,13,'#d4cdbd'],[55,6,'#a49b86']],
  [[73,6,'#9d8477'],[87,9,'#98a3a1'],[115,10,'#d1cfc1']],
  [[12,6,'#a4947d'],[34,10,'#d0c7b5'],[49,8,'#b6aa92']],
  [[80,6,'#aa8870'],[96,7,'#929fa3'],[112,8,'#c4bdac']],
];
export const northGate = [-1990,1109];
const northLanding=[-1961.5,1052.5], southLanding=[-1951.1,1092.4];
const northFoot=[-1990.6,1060.3], southFoot=[-1923,1084.9];

// Ordered ground approach, bridge stairs and final public threshold. The two
// short crossings inside the neighbourhood share the existing road surface.
export const gardenWalk = [
  gardenFrame(-2,-9),gardenFrame(132,-9),[-2084.7,883.5],[-2077,910],[-2053.6,991],
  [-2051.7,992.7],[-2049,998.2],[-1970,977],[-1949.5,1044],[-1953.6,1046.5],[-1991.8,1056.9],northFoot,
  northLanding,southLanding,southFoot,[-1922,1088.6],[-1950,1096],[-1973,1102],northGate,
];

// Register the December 2024 traffic plan against the two carriageway axes
// and the Jinbang Road mouth. Kerbs beneath the viaduct are partly obscured.
export const signalCrossing = [[-2013,1068.4],[-2003.2,1104.3]];
export const levelWalk = [...gardenWalk.slice(0,12),...signalCrossing,northGate];

// Interior samples of legacy masks, including the fused east roof and a
// spurious outbuilding in the street. Do not clear a whole residential parcel.
const formerFootprints = [
  [-2198.55,870.75],[-2102.77,897.5],[-2155.45,856.5],[-2142.88,854.25],[-2121.76,848.25],
  [-2178.24,929],[-2084.41,902.25],[-2182.78,900.75],[-2101.26,865],[-2060.69,857.25],
  [-2054.69,1007.75],[-2005.53,1043.5],[-1969.26,1000.25],[-1951.81,1103.5],
];
export function replacesJinyuanBuilding({rings:[ring]}) {
  const [x,z]=ring[0];
  if(x < -2250 || x > -1925 || z < 790 || z > 1128)return false;
  return formerFootprints.some(p => inRing(...p,ring));
}

// One existing street-front block has a roof overhang extending across
// the measured east pavement. Keep its other walls and inherited height.
export function fitJinyuanFrontage(building) {
  const ring=building.rings[0], [x,z]=ring[0];
  if(x < -2080 || x > -2040 || z < 920 || z > 960 || !inRing(-2064,937,ring))return building;
  const [a,b]=gardenWalk.slice(3,5);
  const dx=b[0]-a[0], dz=b[1]-a[1],length=Math.hypot(dx,dz);
  const distance=([px,pz])=>((px-a[0])*dz-(pz-a[1])*dx)/length-2.1;
  const fitted=[];
  for(let i=0;i<ring.length;i++){
    const p=ring[i],q=ring[(i+1)%ring.length],d=distance(p),e=distance(q);
    if(d>=0)fitted.push(p);
    if((d>=0)!==(e>=0)){
      const t=d/(d-e);
      fitted.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
    }
  }
  return fitted.length>=3 ? {...building,rings:[fitted,...building.rings.slice(1)]} : building;
}

export function replacesJinbangFootbridge(kind,flags,flat) {
  return kind===-1 && (flags&1) && flat.length===4 &&
    ((flat[0]===-1961 && flat[1]===1053 && flat[2]===-1951 && flat[3]===1092) ||
     (flat[2]===-1961 && flat[3]===1053 && flat[0]===-1951 && flat[1]===1092));
}

export function buildJinyuanStreet(parent,geo,material,index,signs,plantings) {
  const batch=new MeshBatch(), xy=gardenFrame;
  const terrain=(x,z)=>geo.roadTerrainAt(x,z);
  function volume(ring,h,wall,roof,style=0) {
    const ground=ring.map(p=>geo.heightAt(...p));
    const level=Math.max(...ground)+h;
    prism(batch,ring,Math.min(...ground)-.45,level,wall,roof,style,.36,0,22);
    index.add(ring,level);
    return level;
  }
  function pave(ring,color,lift=.50,subdivisions=2) {
    paveFootprint(batch,ring,(x,z)=>terrain(x,z)+lift,color,subdivisions);
  }

  gardenRows.forEach(([left,right,back,front,floors,heads],row)=>{
    const width=right-left,depth=front-back,u=(left+right)/2,v=(back+front)/2;
    const ring=rect(xy,u,v,width,depth);
    const floor=3.04, wall=row<2?'#c39779':'#c8b5a0';
    const roof=volume(ring,floors*floor+.65,wall,'#aaa697',20);
    const base=roof-floors*floor-.65;
    for(const [position,w,color] of terraceCovers[row]){
      // Keep the north half clear for the stair heads.
      const cover=rect(xy,position,front-3.4,w,4.6);
      prism(batch,cover,roof,roof+1.15,'#ada797',color,0,.35,0,22);
      index.add(cover,roof+1.15);
    }
    for(const edge of [back,front])
      prism(batch,rect(xy,u,edge,width,.22),roof,roof+.42,'#cec7b7','#d5cdbe');
    for(const offset of heads) {
      const bay=left+offset;
      const head=rect(xy,bay,back+depth*.43,5.3,5.0);
      prism(batch,head,roof,roof+2.0,'#cfc6b7','#b2ada1',1,.4,0,22);
      index.add(head,roof+2.0);
      // Recessed balcony windows and pale concrete slab edges in the gate photos.
      for(const side of [-1,1]) {
        const face=side>0?front:back, balcony=rect(xy,bay,face+side*.25,7.2,.82);
        prism(batch,balcony,base+2.9,roof-.36,'#8b9190','#c6c4b7',20,.42);
        for(let f=1;f<floors;f++)
          prism(batch,rect(xy,bay,face+side*.38,7.65,1.02),base+f*floor,base+f*floor+.27,'#ddd7c9','#d3cdbf');
      }
    }
  });
  // The north pair of rows encloses an open court with planted strips.
  pave(rect(xy,64,-40.5,118,13.8),'#bcaf9b');
  for(const u of [37,90])pave(rect(xy,u,-41.8,38,5.4),'#74876b',.59);
  for(const u of [32,94])pave(rect(xy,u,-12.5,44,2.7),'#839275',.59);

  const plaque=rect(xy,.7,-15.0,.8,5.4);
  const signTop=volume(plaque,2.55,'#dad6c9','#c4c0b3',litSurface.graniteFacing);
  prism(batch,rect(xy,.24,-15,.14,4.25),signTop-1.73,signTop-.35,'#343e39','#a99a77');
  signs.push({label:'金源花园',ink:'#d7bb79',a:xy(.155,-16.94),b:xy(.155,-13.06),y:signTop-1.45,height:.75});

  const gatePost=rect(xy,.7,-11.95,1.1,.74);
  const postTop=volume(gatePost,2.78,'#d4cfc0','#bbb4a5',litSurface.graniteFacing);
  prism(batch,rect(xy,.13,-11.95,.07,.49),postTop-2.38,postTop-.24,'#a44332','#b26047');
  prism(batch,rect(xy,.7,-11.95,1.32,.96),postTop,postTop+.15,'#afa999','#c3bdab');
  // The market opened in January 2026. Its predecessor in the city mesh
  // represented a construction-stage roof as a 31.5 m apartment block.
  const market=localFrame([-2051,851],-.277);
  const canopy=rect(market,0,0,61,34);
  const hallTop=volume(canopy,6.6,'#c6b9a3','#a9ada4',litSurface.shopfront);
  prism(batch,rect(market,30.9,0,2.4,25),hallTop-1.75,hallTop-1.32,'#99745c','#c1a68a');
  signs.push({label:'凯旋市集',ink:'#f6dfaa',a:market(30.56,5),b:market(30.56,-5),y:hallTop-.93,height:.86});

  // Split the old fused Xiahe frontage into four wings surrounding a true void.
  const court=localFrame([-2008.7,1024.4],-.276);
  for(const [u,v,w,d,h] of [[0,-23,84,12,32],[0,23,84,12,32],[-35.5,0,13,34,33.5],[35.5,0,13,34,32]]) {
    const wing=rect(court,u,v,w,d);
    const top=volume(wing,h,'#c8c2ae','#acae9e',20);
    if(v>0) {
      const curb=rect(court,u,v+d/2+.52,w,.95);
      const base=top-h;
      prism(batch,curb,base-.25,base+3.35,'#b5a893','#c0b4a0',litSurface.shopfront);
    }
  }

  // South of the stair the old mask extended into the public pavement.
  const southFront=localFrame([-1942,1106],-.245);
  volume(rect(southFront,0,0,27,11),15.2,'#c8bba7','#b0a694',20);

  // Leave the existing street surfaces exposed at the two small intersections.
  let eastEdge;
  for(const [from,to,width] of [[0,1,3.1],[2,4,2.4],[6,11,2.7],[14,17,4.2]]) {
    const rows=measuredPath(gardenWalk.slice(from,to+1)).sections(2.5);
    ribbon(batch,rows,-width/2,width/2,(x,z)=>terrain(x,z)+.53,'#bcb6a8',litSurface.stone);
    if(to===17) {
      const end=rows.at(-1);
      eastEdge=[1,-1].map(k=>[end.x+k*end.rx*width/2,end.z+k*end.rz*width/2]);
    }
  }
  for(const [u,v,size,form] of [[2,-.7,2,8],[1,2,2,9],[5,-13.2,5.6,0],
    [21,-41.8,5,2],[35,-42,6,1],[52,-41.8,4.9,1],[84,-42,6,2],[99,-42,5.4,0],
    [27,-12.6,3.8,2],[46,-12.6,4.1,2],[92,-12.6,3.9,1],[108,-12.6,4.2,2]]){
    const [x,z]=xy(u,v);
    plantings.push([x,terrain(x,z),z,size,form,.66]);
  }

  // Two legs share a central waiting area under the BRT. The adjacent stair
  // route stays independently usable, including while the signal is red.
  const northCurb=measuredPath([northFoot,signalCrossing[0]]);
  ribbon(batch,northCurb.sections(2),-1.5,1.5,(x,z)=>terrain(x,z)+.53,'#bcb6a8',litSurface.stone);
  // Both south pavements meet on one apron. Its south edge is the exact
  // cross-section of XM-010's first ribbon, including its terrain offset.
  const gateEdge=[-1,1].map(k=>[northGate[0]-k*2.1*7/Math.sqrt(53),northGate[1]-k*2.1*2/Math.sqrt(53)]);
  const apron=[...eastEdge,...gateEdge,[-2003.0,1106.2],[-2004.0,1102.6],[-1990,1101.8]];
  paveFootprint(batch,apron,(x,z)=>{
    const blend=Math.max(0,Math.min(1,((x-northGate[0])*(-2)+(z-northGate[1])*7)/Math.sqrt(53)/6+1));
    const road=terrain(x,z)+.53;
    return road+blend*(geo.heightAt(x,z)+.14-road);
  },'#bcb6a8',3);
  const [n,s]=signalCrossing, path=measuredPath(signalCrossing);
  const crossing=localFrame(n,Math.atan2(s[1]-n[1],s[0]-n[0]));
  for(const [lo,hi] of [[1.6,16],[21.2,path.length-1.3]])
    for(let u=lo;u<hi;u+=1.3)
      pave(rect(crossing,u,0,.56,4.4),'#dbdbce',.60,1);
  pave(rect(crossing,18.4,0,4.3,4.7),'#bfb6a2',.55,2);
  for(const [u,side] of [[.4,1],[18.4,-1],[path.length-.3,1]]){
    const p=crossing(u,side*2.65),base=terrain(...p);
    prism(batch,rect(crossing,u,side*2.65,.12,.12),base+.4,base+3.0,'#7d8079');
    prism(batch,rect(crossing,u,side*2.65,.26,.34),base+2.4,base+3.12,'#444a46','#62665f');
  }

  // Red-tread return stairs sit along opposite pavements. A level footbridge
  // passes underneath the existing BRT viaduct; the stairs join at deck level.
  const deckY=Math.max(terrain(...northLanding),terrain(...southLanding))+5.1;
  function bridgeRun(a,b,y0,y1,steps) {
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),frame=localFrame(a,Math.atan2(dz,dx));
    for(let i=0;i<steps;i++) {
      const t=i/steps,end=(i+1)/steps,y=y0+(y1-y0)*end;
      const ring=rect(frame,(t+end)*length/2,0,(end-t)*length,3.7);
      prism(batch,ring,y-.49,y,'#917b6b','#b9947e');
      index.add(ring,y);
    }
    for(const side of [-1,1]) {
      const v=side*1.76;
      for(const h of [.54,1.0])batch.face([up(frame(0,v),y0+h),up(frame(length,v),y1+h),
        up(frame(length,v),y1+h+.09),up(frame(0,v),y0+h+.09)],'#b7b2a3');
      const count=Math.ceil(length/2.5);
      for(let i=0;i<=count;i++){
        const t=i/count,y=y0+(y1-y0)*t;
        prism(batch,rect(frame,t*length,v,.095,.11),y-.10,y+1.08,'#9d998e','#a8a496');
      }
    }
  }
  bridgeRun(northFoot,northLanding,terrain(...northFoot)+.54,deckY,32);
  bridgeRun(northLanding,southLanding,deckY,deckY,1);
  bridgeRun(southLanding,southFoot,deckY,terrain(...southFoot)+.54,32);
  for(const p of [northLanding,southLanding]){
    const landing=rect(localFrame(p,-.262),0,0,3.75,3.75);
    prism(batch,landing,deckY-.51,deckY+.012,'#917b6b','#b9947e');
    index.add(landing,deckY+.012);
  }
  for(const p of [northLanding,southLanding])volume(rect(localFrame(p,-.27),0,0,.9,2.7),deckY-geo.heightAt(...p)-.48,'#a3a298','#a3a298');
  const mesh=batch.finish(parent,material,'金源花园、邻街与金榜路口人行天桥');
  mesh.castShadow=mesh.receiveShadow=true;
}
