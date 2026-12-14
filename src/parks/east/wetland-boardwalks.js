import { ShapeUtils, Vector2 } from 'three';
import { drawLandmarkPart, landmarkTier } from '../../landmark-detail.js';
import { measuredPath, ribbon } from '../../measured-path.js';
import { cylinder, groundY, inRing } from '../../scenery-mesh.js';
import layouts from './wetland-boardwalks.json' with { type: 'json' };

export const wetlandBoardwalks = layouts.map(site => ({
  ...site,
  edges: site.outlines.map(ring => measuredPath([...ring, ring[0]])),
  courses: site.courses.map(course => ({ ...course, line: measuredPath(course.points) })),
  approaches: (site.approaches??[]).map(course => ({ ...course, line: measuredPath(course.points) })),
  bounds: [
    Math.min(...site.outlines.flat().map(point => point[0])) - 3,
    Math.min(...site.outlines.flat().map(point => point[1])) - 3,
    Math.max(...site.outlines.flat().map(point => point[0])) + 3,
    Math.max(...site.outlines.flat().map(point => point[1])) + 3,
  ],
}));

export function replacesWetlandBoardwalk([kind,,[first]]) {
  return kind === 1 && wetlandBoardwalks.some(site =>
    site.replaces.some(([x,z]) => x === first[0] && z === first[1]));
}

export function wetlandBoardwalkTreeGap(x,z) {
  return wetlandBoardwalks.some(site => {
    const [left,north,right,south] = site.bounds;
    return x >= left && x <= right && z >= north && z <= south && site.outlines.some((ring, i) =>
      inRing(x,z,ring) || site.edges[i].nearest(x,z).distance < .44);
  });
}

export function wetlandBoardwalkHeight(geo, site) {
  const landings = (site.flat ? [] : site.landings).map(({point,length}) =>
    ({point,length,y:groundY(geo,...point) + .24}));
  const [left,north,right,south]=site.bounds;
  const shores=geo.lakes.filter(({bounds:[a,b,c,d]})=>
    left<=b&&right>=a&&north<=d&&south>=c).map(lake=>({
    lake,
    lines:lake.rings.map(ring=>measuredPath([...ring,ring[0]])),
  }));
  const slopingHeight=(x,z) => {
    let height = site.level;
    for (const {point:[a,b],length,y} of landings) {
      const progress = Math.max(0,1-Math.hypot(x-a,z-b)/length);
      height += (y-site.level)*progress*progress;
    }
    let minimum=-Infinity;
    const water=geo.waterAt(x,z);
    for (const {lake,lines} of shores) {
      const clearance=lake.h+.13+site.depth+.265;
      const distance=water===lake ? 0 : Math.min(...lines.map(line=>line.nearest(x,z).distance));
      minimum=Math.max(minimum,clearance-distance*.16);
    }
    return Math.max(height,minimum,geo.roadTerrainAt(x,z)+.12);
  };
  const caps=site.landings.map(({point:[x,z]})=>{
    const connected=site.approaches.some(({points})=>points.some(([a,b])=>Math.hypot(x-a,z-b)<.01));
    const capY=connected ? Math.max(...[[0,0],[1.2,0],[0,1.2],[-1.2,0],[0,-1.2]]
      .map(([dx,dz])=>slopingHeight(x+dx,z+dz))) : slopingHeight(x,z);
    return {x,z,capY};
  });
  return (x,z)=>{
    const y=slopingHeight(x,z);
    for(const {x:a,z:b,capY} of caps){
      const d=Math.hypot(x-a,z-b);
      if(d<1.6)return capY;
      if(d<3.6)return capY+(y-capY)*(d-1.6)/2;
    }
    return y;
  };
}

const position = (point,y) => [point[0],y,point[1]];

function rail(batch, a, b, ay, by, height, color, width) {
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  const offset=[-dz*width/length,dx*width/length];
  const sides=[-1,1].map(side=>[a,b].map(([x,z])=>[x+side*offset[0],z+side*offset[1]]));
  const [[p,q],[r,s]]=sides;
  batch.top([position(p,ay+height),position(q,by+height),position(s,by+height),position(r,ay+height)],color);
  const front=[position(p,ay+height),position(p,ay+height-.06),position(q,by+height-.06),position(q,by+height)];
  batch.face(front,color);
  batch.face([position(s,by+height),position(s,by+height-.06),position(r,ay+height-.06),position(r,ay+height)],color);
}

function deck(batch, site, height, tier) {
  const metal=site.rail==='light', color=metal ? '#848680' : '#746459';
  for (const edge of site.edges) {
    const rows=edge.sections(1.2);
    const rim=rows.slice(0,-1).map(({x,z})=>[x,z]);
    const roof=rim.map(point=>position(point,height(...point)));
    for(const face of ShapeUtils.triangulateShape(rim.map(p=>new Vector2(...p)),[])){
      batch.top(face.map(i=>roof[i]),site.color);
      if(tier)batch.face(face.toReversed().map(i=>position(rim[i],roof[i][1]-site.depth)),'#6e665b');
    }
    let nextPost=0;
    for(const [i,p] of rim.entries()){
      const j=(i+1)%rim.length, q=rim[j], a=roof[i], b=roof[j];
      const bottomA=position(p,a[1]-site.depth),bottomB=position(q,b[1]-site.depth);
      const side=[a,b,bottomB,bottomA];
      batch.face(side,'#746a5d');
      batch.face(side.toReversed(),'#746a5d');
      if(!tier)continue;
      const x=(p[0]+q[0])*.5,z=(p[1]+q[1])*.5;
      if(site.landings.some(({point:[u,v]})=>Math.hypot(x-u,z-v)<1.9))continue;
      rail(batch,p,q,a[1],b[1],.91,color,metal ? .021 : .041);
      if(tier===2)rail(batch,p,q,a[1],b[1],.48,color,.033);
      if(rows[i].s<nextPost)continue;
      cylinder(batch,p[0],p[1],a[1]-.03,a[1]+.94,metal ? .035 : .06,metal ? .035 : .057,color,5);
      nextPost=rows[i].s+(tier===2 ? 2.45 : 5.2);
    }
  }
}

function fittings(batch, geo, site, height, tier) {
  for (const {line,width} of site.courses) {
    for (let s=3.1;s<line.length-2;s+=tier===2 ? 5.8 : 10.2){
      const {x,z,ux,uz}=line.sample(s);
      if(!geo.waterAt(x,z))continue;
      for(const side of [-.29,.29]){
        const px=x-uz*side*width,pz=z+ux*side*width;
        const bottom=Math.min(geo.roadTerrainAt(px,pz)-.19,geo.waterAt(x,z).h-.38);
        cylinder(batch,px,pz,bottom,height(px,pz)-site.depth+.035,.10,.10,'#7c7568',5);
      }
    }
    if(tier<2)continue;
    for(let s=.38;s<line.length-.25;s+=.54){
      const {x,z,ux,uz}=line.sample(s);
      const corners=[[-.016,-.46],[-.016,.46],[.016,.46],[.016,-.46]].map(([u,v])=>
        [x+ux*u-uz*width*v,z+uz*u+ux*width*v]);
      if(!site.outlines.some(ring=>corners.every(point=>inRing(...point,ring))))continue;
      batch.top(corners.map(point=>position(point,height(...point)+.018)),'#7c6a5a');
    }
  }
}

export function buildWetlandBoardwalks(batch, geo) {
  for(const site of wetlandBoardwalks) {
    const height=wetlandBoardwalkHeight(geo,site);
    drawLandmarkPart(batch,site.name,part=>{
      const tier=landmarkTier(part);
      deck(part,site,height,tier);
      for(const {points,width,line} of site.approaches){
        const [x,z]=points[0], half=width/2;
        const rows=line.sections(3.4), endRow=rows.at(-1);
        const fromDeck=site.landings.some(({point:[u,v]})=>Math.hypot(x-u,z-v)<.01);
        const start=fromDeck ? height(x,z) : Math.max(groundY(geo,x,z),geo.roadTerrainAt(x,z))+.256;
        const mate=site.courses.flatMap(course=>[course.line.sample(0),course.line.sample(course.line.length)])
          .find(p=>Math.hypot(p.x-endRow.x,p.z-endRow.z)<.01);
        if(mate){
          const sign=Math.sign(endRow.rx*(-mate.uz)+endRow.rz*mate.ux)||1;
          endRow.rx=-mate.uz*sign;
          endRow.rz=mate.ux*sign;
        }
        ribbon(part,rows,-half,half,(a,b,s)=>{
          const progress=s/line.length;
          return Math.max(start+(height(a,b)-start)*progress,geo.roadTerrainAt(a,b)+.13);
        },'#9b9686');
      }
      if(tier)fittings(part,geo,site,height,tier);
    },1.65);
  }
}
