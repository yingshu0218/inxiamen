import {survey} from './layout.js';
import {huandaoRoadHeightAt} from './carriageways.js';
import {easedLine,ribbon,sections} from './geometry.js';

export const coastalCrossings = [
  {id:'pearl-west', nodes:['12303514599','12303515130']},
  {id:'pearl-east', nodes:['12303515007','12303515121'],
    coastApproach:[[-1573,5400],[-1579,5419],[-1585,5443],[-1587.4,5485.8]]},
  {id:'huangcuo', nodes:['12850256785','12850256786'],coastApproach:[[3418.3,3662.5]]},
].map(row=>({...row,centres:row.nodes.map(node=>survey.markedCrossings.find(mark=>mark.node===node).center)}));

export function crossingGeometry(geo,{centres:[a,b]}) {
  const span=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const dx=(b[0]-a[0])/span,dz=(b[1]-a[1])/span;
  const xy=(s,r)=>[a[0]+dx*s-dz*r,a[1]+dz*s+dx*r];
  const asphalt=(s,r,direction)=>huandaoRoadHeightAt(geo,...xy(s,r),direction);
  function edge(center,r,sign,direction) {
    let a=0,b=9.5;
    for(let i=0;i<12;i++){
      const m=(a+b)/2;
      if(asphalt(center+sign*m,r,direction)===null)b=m;
      else a=m;
    }
    return center+sign*a;
  }
  const limits=r=>[edge(0,r,-1,'toBaicheng'),edge(0,r,1,'toBaicheng'),
    edge(span,r,-1,'toWuyuan'),edge(span,r,1,'toWuyuan')];
  return {xy,asphalt,limits};
}

export function drawCoastalCrossings(roads,paths,geo) {
  for(const crossing of coastalCrossings){
    const {xy,asphalt,limits}=crossingGeometry(geo,crossing);
    const [mainA,innerA,innerB,mainB]=limits(0);
    for(const s of [-1.59,-1.06,-.53,0,.53,1.06,1.59]){
      const [l,h]=[s-.16,s+.16],a=limits(l),b=limits(h);
      for(const [i,j] of [[0,1],[2,3]]){
        const point=(station,w)=>{const [x,z]=xy(station,w);return [x,(asphalt(station,w)??geo.roadTerrainAt(x,z))+.028,z];};
        const range=(array,i,j)=>[array[i]+.13,array[j]-.13];
        const [p,q]=range(a,i,j),[r,t]=range(b,i,j);
        roads.top([point(p,l),point(q,l),point(t,h),point(r,h)],'#e4ddc4');
      }
    }
    // Turn the two split zebra halves into a continuous pedestrian surface.
    // Vehicle lanes keep their original paved triangles and lane priorities.
    const seaward=mainB+4.1;
    for(const [start,end] of [[mainA-4.1,mainA],[innerA,innerB],[mainB,seaward]]){
      if(end-start<.16)continue;
      const cuts=Math.ceil((end-start)/.65);
      const heights=[start,end].map(s=>asphalt(s,0)??geo.roadTerrainAt(...xy(s,0))+.16);
      const point=(i,r)=>{
        const t=i/cuts,s=start+(end-start)*t,[x,z]=xy(s,r);
        const deck=heights[0]+(heights[1]-heights[0])*t;
        return [x,Math.max(geo.roadTerrainAt(x,z)+.12,deck)+.018,z];
      };
      for(let i=1;i<=cuts;i++){
        paths.top([point(i-1,-1.91),point(i-1,1.91),point(i,1.91),point(i,-1.91)],
          i===1||i===cuts?'#b9a17c':'#bcb8a4');
      }
    }
    if(crossing.coastApproach){
      const xyStart=xy(seaward,0);
      const grounds=(x,z)=>Math.max(.89,geo.roadTerrainAt(x,z));
      const frames=sections(easedLine([xyStart,...crossing.coastApproach]),2);
      ribbon(paths,frames,-1.45,1.45,(x,z,f)=>grounds(x,z)+.178+.362*Math.min(1,f.distance/5),
        '#bdb29c');
    }
  }
}
