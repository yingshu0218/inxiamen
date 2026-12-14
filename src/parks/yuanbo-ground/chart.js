import { measuredPath } from '../../measured-path.js';
import { expoBridges, expoGround, expoGroundRoutes, expoIslands } from './layout.js';

const lines=new Map([...expoGroundRoutes.map(path=>[path.id,measuredPath(path.points)]),
  ...expoBridges.map(bridge=>[bridge.id,bridge.line])]);
const walks=expoGround.walks.map(walk=>walk.legs.map(([id,from,to])=>{
  const line=lines.get(id);
  const a=from==='end'?line.length:from,b=to==='end'?line.length:to;
  const lo=Math.min(a,b),hi=Math.max(a,b);
  const stations=[lo,...line.sections(Number.MAX_VALUE).map(p=>p.s).filter(s=>s>lo&&s<hi),hi];
  return stations.map(s=>{const {x,z}=line.sample(s);return [x,z];});
}));

export function drawExpoChart(ctx,tx,ty,scale,w,h,city) {
  const [west,north,east,south]=expoGround.bounds;
  if(tx(east)<0||tx(west)>w||ty(south)<0||ty(north)>h)return;
  const trace=(points,close)=>{
    points.forEach(([x,z],i)=>i?ctx.lineTo(tx(x),ty(z)):ctx.moveTo(tx(x),ty(z)));
    if(close)ctx.closePath();
  };
  ctx.save();
  ctx.beginPath();
  trace(expoGround.basin,true);
  ctx.fillStyle='#203c42';
  ctx.fill();
  ctx.lineWidth=.72;
  for(const island of expoIslands){
    ctx.beginPath();
    trace(island.ring,true);
    for(const hole of island.holes??[])trace(hole,true);
    ctx.fillStyle=island.access==='observe'?'#676e54':island.access==='works'?'#6c6858':'#536c60';
    ctx.fill('evenodd');
    ctx.strokeStyle='#a1a48b91';
    ctx.stroke();
  }
  if(city&&scale>.034){
    ctx.beginPath();
    trace(expoGround.fence,true);
    ctx.fillStyle='#ae885c4d';
    ctx.fill();
    const colours=['#ecd096','#94d6c6'];
    walks.forEach((legs,i)=>{
      ctx.beginPath();
      for(const leg of legs)trace(leg,false);
      ctx.strokeStyle=colours[i];
      ctx.lineWidth=1.55;
      ctx.stroke();
    });
  }
  ctx.restore();
}
