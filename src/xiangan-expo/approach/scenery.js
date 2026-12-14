import { Group } from 'three';
import { expoPoint } from '../layout.js';
import { MeshBatch, cylinder, litSurface as mat, prism } from '../../scenery-mesh.js';
import { paveFootprint, rect, up } from '../../landmark-forms.js';
import { measuredPath, ribbon } from '../../measured-path.js';
import { addVenueSigns } from '../../venue-signs.js';
import { approachPavements, approachRoads, approachSurface, approachUV, metroExits } from './layout.js';
import { drawShoreCrossings, drawShoreCrossingRails } from './shore-crossing.js';

const asphalt = '#5c6060';
const granite = '#b7b3a5';
const marking = '#dfdfd1';

const beds = {
  west: [
    [[-118,-352],[-103,-352],[-105,-190],[-116,-186]],
    [[-116,-87],[-104,-84],[-104,-59],[-116,-59]],
    [[-115,-30],[-104,-27],[-104,-8],[-115,-8]],
    [[-116,83],[-102,80],[-101,111],[-115,116]],
    [[-117,141],[-104,142],[-103,215],[-118,222]],
    [[-119,234],[-101,233],[-105,295],[-118,299]],
  ],
  east: [
    [[946,-329],[952,-325],[951,-186],[946,-181]],
    [[988,-127],[1003,-123],[1009,-69],[993,-55]],
    [[989,15],[1006,10],[1010,38],[990,43]],
    [[958,91],[963,94],[965,242],[958,240]],
    [[990,149],[1006,149],[1008,260],[992,266]],
  ],
  north: [
    [[-117,-483],[72,-486],[118,-480],[118,-476],[-117,-476]],
    [[165,-481],[327,-483],[370,-478],[165,-477]],
    [[701,-483],[760,-484],[866,-479],[884,-475],[701,-476]],
  ],
  south: [
    [[-56,335],[72,340],[169,347],[179,351],[122,352],[47,348],[-58,341]],
    [[394,341],[430,335],[555,329],[578,338],[568,345],[400,349]],
    [[598,334],[648,328],[689,332],[706,340],[675,344],[608,344]],
    [[725,336],[824,325],[910,329],[927,336],[907,341],[750,342]],
    [[310,443],[363,442],[422,434],[476,435],[492,444],[399,450],[314,452]],
    [[813,427],[922,426],[948,436],[927,440],[823,436]],
  ],
};

const trees = {
  west: [
    ...Array.from({ length: 10 }, (_,i) => [-113,-347+i*16.5,4.7]),
    [-113,-78,4.5],[-113,-67,4.9],[-112,-22,4.2],[-112,-13,4.7],
    [-111,91,5.1],[-110,104,4.7],
    ...Array.from({ length: 9 }, (_,i) => [-112,149+i*17.2,5.1]),
  ],
  east: [
    ...Array.from({ length: 8 }, (_,i) => [955,-321+i*18,3.8]),
    ...Array.from({ length: 7 }, (_,i) => [961,96+i*21,4.3]),
    [997,-113,5.4],[1001,-95,6],[1002,-73,5.7],[998,23,5.6],[1002,33,5],
    ...Array.from({ length: 6 }, (_,i) => [1001,160+i*18,5.3]),
  ],
  north: [[-102,-479,4.8],[-83,-479,5],[109,-479,4.8],[189,-479,4.3],[214,-479,4.6],[753,-479,4.6],[822,-478,4.7]],
  south: [[-46,339,5.2],[-17,341,4.9],[430,340,5.0],[460,338,4.4],[504,337,5.1],
    [636,338,4.8],[663,338,4.7],[749,338,4.9],[817,335,5.8],[869,335,5.4],[913,335,4.8],
    [336,447,4.8],[380,445,4.4],[436,440,4.9],[910,433,5.1]],
};

const tileLimits = {
  west: [-345,-642,-64,383],
  east: [795,-661,1050,404],
  north: [-405,-707,1010,-370],
  south: [-425,310,1035,470],
};

const tiles = Object.entries(tileLimits).map(([id,[a,b,c,d]]) => {
  const ring = [expoPoint(a,b),expoPoint(a,d),expoPoint(c,b),expoPoint(c,d)];
  const xs = ring.map(p=>p[0]), zs = ring.map(p=>p[1]);
  return { id, bounds:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)],
    maxY:27, near:true, mid:true };
});

const roadSurface = (geo,x,z) => geo.roadTerrainAt(x,z)+.13;
const roadTrim = (geo, road) => (x,z) => {
  const isSideRoad = road.kind==='service' || road.id==='zhanhui';
  return roadSurface(geo,x,z)-(isSideRoad?.009:road.id.startsWith('binhai')?.006:0);
};
const routeTile = (runs,id) => runs.filter(run=>run.tile===id);

function planter(mesh, geo, points, index) {
  paveFootprint(mesh,points.map(p=>expoPoint(...p)),(x,z)=>geo.roadTerrainAt(x,z)+.074,
    index%2?'#65764a':'#5f7248',3,mat.airportTurf);
}

function portal(mesh, geo, exit) {
  const {u,v,size} = exit, [w,d]=size;
  const centre = expoPoint(u,v);
  const y = approachSurface(geo,...centre);
  const solid = (a,b,width,depth,lo,hi,wall,top=wall) =>
    prism(mesh,rect(expoPoint,a,b,width,depth),y+lo,y+hi,wall,top);
  // The surface shelter has an open mouth facing the sidewalk.
  const front=u-w/2+.42;
  solid(u,v,w,d,-.15,.046,'#9b9a91','#6b7778');
  solid(u+w/2-.42,v,.55,d-.38,.05,3.27,'#788e97');
  for(const s of [-1,1]){
    solid(u+.12,v+s*(d/2-.27),w-.51,.32,.05,3.28,'#82979b');
    solid(front,v+s*(d/4+1.50),.45,d/2-3,.05,3.28,'#82979b');
  }
  solid(front,v,.45,6,2.38,3.28,'#52676d');
  solid(u-.3,v,w+.7,d+.95,3.22,3.49,'#b3b9b6','#c9ceca');
  for (const b of [v-d*.42,v-3,v+3,v+d*.42]) {
    solid(front-.18,b,.20,.21,.05,3.26,'#bdc5c1');
  }
  return y;
}

function tree(mesh,geo,[u,v,height],near,index) {
  const [x,z] = expoPoint(u,v), y = geo.roadTerrainAt(x,z);
  const shade = ['#566c44','#63764a','#657a4e','#566844'][index%4];
  cylinder(mesh,x,z,y-.06,y+height*.70,.14,.085,'#746657',near?7:4);
  cylinder(mesh,x,z,y+height*.53,y+height*.87,height*.31,height*.26,shade,near?8:5);
  cylinder(mesh,x+.24,z-.22,y+height*.72,y+height, height*.28,height*.062,shade,near?8:5);
}

function crosswalk(mesh, geo, run) {
  const {line,width} = run;
  const paintY = (x,z) => approachSurface(geo,x,z)+.061;
  for(let s=5.1;s<line.length-6;s+=1.02) {
    ribbon(mesh,[line.sample(s-.30),line.sample(s+.30)].map(row=>({...row,rx:-row.uz,rz:row.ux})),
      -width/2,width/2,paintY,marking);
  }
  for(const s of [1.4,line.length-2.1]) {
    const row=line.sample(s), p=approachUV(row.x,row.z);
    const landing=rect(expoPoint,...p,5.4,width+1.3);
    paveFootprint(mesh,landing,(x,z)=>approachSurface(geo,x,z)+.035,'#b1aa8d',0);
  }
}

function lanePaint(mesh, geo, road, near) {
  const {id,line,width,lanes,kind} = road, rows=line.sections(near?5:12);
  const top = roadTrim(geo,road);
  const height = (x,z) => top(x,z)+.023;
  const curbTop = (x,z) => top(x,z)+.065;
  for (const edge of [-width/2,width/2]) {
    const inward = -Math.sign(edge);
    ribbon(mesh,rows,Math.min(edge-.095*inward,edge+.17*inward),
      Math.max(edge-.095*inward,edge+.17*inward),curbTop,'#a8a79a');
    if(kind!=='service') ribbon(mesh,rows,edge+inward*.37-.055,edge+inward*.37+.055,height,marking);
  }
  if (!near || kind==='service' || lanes < 2) return;
  const clearance = {
    'wuying-inner':[69,475,830],
    'wuying-outer':[71,477,830],
    'binhai-in':[255,1190,1270],
    'binhai-out':[255,1160,1240],
    zhanhui:[175,198],
  }[id] ?? [];
  for(let s=7;s<line.length-6;s+=11.7) {
    if(clearance.some(j=>Math.abs(s-j)<13)) continue;
    const a=line.sample(s),b=line.sample(s+4.4);
    const rows=[a,b].map(row=>({...row,rx:-row.uz,rz:row.ux}));
    for(let i=1;i<lanes;i++){
      const lateral=width*(i/lanes-.5);
      ribbon(mesh,rows,lateral-.067,lateral+.067,height,marking);
    }
  }
}

function groundRun(mesh, geo, run) {
  if (run.kind==='crossing') return crosswalk(mesh,geo,run);
  const {line,width,kind}=run;
  const road = kind==='street' || kind==='service';
  const height = road ? roadTrim(geo,run) : (x,z)=>approachSurface(geo,x,z)+(kind==='seam'?0:.007);
  const color = road ? (kind==='service'?'#777975':asphalt) : kind==='cycle'?'#88736c':granite;
  const material = road ? mat.streetAsphalt : mat.railPlaza;
  ribbon(mesh,line.sections(5),-width/2,width/2,height,color,material);
}

function connectedRoadCorners(mesh,geo,tile) {
  if(tile!=='south')return;
  for(const [a,b] of [['yangfan-inner','hongjiang-inner'],['yangfan-outer','hongjiang-outer']]) {
    const [east,south]=[a,b].map(id=>approachRoads.find(road=>road.id===id));
    const section = ({line,width}) => {
      const row=line.sections(Infinity).at(-1);
      return [-width/2,width/2].map(d=>[row.x+d*row.rx,row.z+d*row.rz]);
    };
    const [p,q]=section(east),[r,s]=section(south);
    const centre=[(p[0]+q[0])/2,(p[1]+q[1])/2];
    for(const [left,right] of [[p,s],[q,r]]) {
      const local = [centre,left,right];
      mesh.top(local.map(point=>up(point,roadSurface(geo,...point))),asphalt,mat.streetAsphalt);
    }
  }
}

function westLabels(geo) {
  return metroExits.map(exit=>{
    const {u,v,size,number}=exit, y=approachSurface(geo,...expoPoint(u,v));
    const side=u-size[0]/2-.4;
    return { label:'地铁 '+number+' 号口', a:expoPoint(side,v-2.8),b:expoPoint(side,v+2.8),
      y:y+2.49,height:.49,ink:'#f3faf5' };
  });
}

// Ground and small station silhouettes are always present. Near/mid assets add
// markings and furniture to the same surface and are released by the city stream.
export function createXianganApproachProvider({group,geo,material,obstacles,darkness}) {
  for (const tile of tiles) {
    const base = new MeshBatch();
    for(const run of [...routeTile(approachRoads,tile.id),...routeTile(approachPavements,tile.id)]) groundRun(base,geo,run);
    connectedRoadCorners(base,geo,tile.id);
    if(tile.id==='east')paveFootprint(base,rect(expoPoint,935,348,3.8,4.7),
      (x,z)=>approachSurface(geo,x,z)+.010,granite,0,mat.railPlaza);
    beds[tile.id].forEach((bed,i)=>planter(base,geo,bed,i));
    if(tile.id==='west') for(const exit of metroExits) {
      const baseY=portal(base,geo,exit);
      obstacles.add(rect(expoPoint,exit.u,exit.v,...exit.size),baseY+3.49);
    }
    const mesh=base.finish(group,material,'翔安国博场外 · '+tile.id+' · 地面');
    if(mesh)mesh.receiveShadow=true;
  }
  const crossings=new MeshBatch();
  drawShoreCrossings(crossings,geo,obstacles);
  const bridges=crossings.finish(group,material,'翔安国博场外 · 荻花洲天桥');
  if(bridges)bridges.receiveShadow=true;
  return {
    id:'xiangan-approach',
    tiles,
    async load(tile,level,{signal,checkpoint}) {
      const near=level==='near', detail = new MeshBatch(), layer = new Group();
      layer.name='翔安国博场外 · '+tile.id+' · '+level;
      for(const road of routeTile(approachRoads,tile.id)){
        await checkpoint();
        lanePaint(detail,geo,road,near);
      }
      await checkpoint();
      trees[tile.id].forEach((point,i)=>{
        if(near || i%2===0)tree(detail,geo,point,near,i);
      });
      const mesh=detail.finish(layer,material,'路缘、标线与行道树');
      if(mesh)mesh.receiveShadow=true;
      if(tile.id==='south'){
        const crossingDetails = new MeshBatch();
        drawShoreCrossingRails(crossingDetails);
        crossingDetails.finish(layer,material,'荻花洲天桥栏杆');
      }
      const signLayer=new Group();
      if(tile.id==='west'){
        const labels=addVenueSigns(signLayer,westLabels(geo));
        signLayer.children[0].onBeforeRender=()=>labels.update(darkness.value);
        layer.add(signLayer);
      }
      signal.throwIfAborted();
      return {group:layer,dispose(){
        for(const node of layer.children)node.geometry?.dispose();
        signLayer.traverse(node=>{
          if(!node.isMesh)return;
          node.geometry.dispose();
          node.material.map.dispose();
          node.material.dispose();
        });
      }};
    },
  };
}

const vegetationRuns = [...approachRoads,...approachPavements.filter(run=>run.kind!=='crossing')];
export function approachVegetationBlocked(x,z,padding=0) {
  if (x<7450 || x>9500 || z<-9600 || z>-7400) return false;
  return vegetationRuns.some(({line,width})=>line.nearest(x,z).distance < width/2+padding);
}
