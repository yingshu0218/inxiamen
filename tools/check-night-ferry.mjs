import {createServer} from 'vite';
import assert from 'node:assert/strict';
const server=await createServer({server:{middlewareMode:true,ws:false,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}});
try{
  const {sampleFerryTraffic}=await server.ssrLoadModule('/src/ferry-traffic.js');
  const get=t=>sampleFerryTraffic(t,'2026-12-12').filter(v=>v.serviceKind==='tourist-night'&&v.active);
  const changes=[],rates=[];
  let previous;
  for(let t=-900;t<86400;t++){
    const rows=get(t);
    assert(rows.length<=1);
    const row=rows[0];
    if(row && row.scheduledSeconds===t && t>=0)changes.push([row.scheduledTime,row.origin]);
    if(previous && row && previous.id===row.id){
      const turn=previous.heading-row.heading;
      const speed=Math.hypot(previous.x-row.x,previous.z-row.z);
      assert(speed<4.2);
      rates.push([+(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))*180/Math.PI).toFixed(3),t,Math.round(row.x),Math.round(row.z)]);
    }
    previous=row;
  }
  rates.sort((a,b)=>b[0]-a[0]);
  console.log(JSON.stringify({changes,maxYaw:rates.slice(0,4)},null,2));
  assert.equal(changes.length,27);
  assert(get(440*60)[0].id.endsWith('extra'));
  assert.equal(get(86410)[0].origin,'鼓浪屿三丘田码头');
  assert.equal(get(86410)[0].x,get(10)[0].x);
  assert(rates[0][0]<8);
}finally{await server.close();}
