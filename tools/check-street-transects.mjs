import {openWorld} from './streaming-headless-world.mjs';
import {writeFileSync as write,readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const dest=process.argv[2]??'.',port=process.argv[3]??'5538';
const world=await openWorld(process.cwd(),true,{packed:true});
const {geo,load,scenery,three}=world;
const round=n=>+n.toFixed(3);
try{
  const {measuredPath}=await load('src/measured-path.js');
  const {siliStreets}=await load('src/sili-layout.js');
  const {xiahe}=await load('src/wucun-layout.js');
  const {gulangyuStreetPoints}=await load('src/gulangyu-street-surface.js');
  const {createIslandRoadNetwork}=await load('src/island-road-network.js');
  const net=createIslandRoadNetwork(geo);
  const design=JSON.parse(read('tools/data/residential-courts.json'));
  const roads=JSON.parse(read('public/geo/urban-streets.json')).roads;
  const line=(x,z,endX)=>roads.find(r=>r[3]===x && r[4]===z && (endX==null||r.at(-2)===endX) && r.length>10).slice(3);
  const road=(x,z,endX)=>{const a=line(x,z,endX);return measuredPath(Array.from({length:a.length/2},(_,i)=>a.slice(i*2,i*2+2)));};
  const street=siliStreets[0];
  const way=id=>measuredPath(JSON.parse(read('src/neighborhood-road-survey.json')).ways.find(w=>w.id===id).points);
  const routes=[
    ['湖滨三里 B15 与 B22 间',measuredPath(design.lanes[1][1]),2,156],
    ['湖滨三里西侧',measuredPath(design.lanes[0][1]),6,248],
    ['湖滨四里 B06 与 B07 南侧',measuredPath([street.start,street.end]),8,346],
    ['高崎进近 · 县后社',road(2413,-5608),3,345],
    ['洪文瑞景 · 蔡岭路',net.corridor('ruijing-software-jfc'),810,1230],
    ['五缘海悦西侧',road(3503,-6799,3318),8,345],
    ['鼓浪屿 · 二中南侧安海路支巷',measuredPath(gulangyuStreetPoints(line(-6193,3450))),1,155],
    ['梧村站北 · 厦禾路',xiahe[0].path,32,418],
    ['湖滨北路',net.corridor('hubin-east'),380,740],
    ['育秀路',way(128827009),4,343],
    ['环岛南路',net.corridor('huandao-east'),220,650],
  ];
  const stats=[],camera=new three.PerspectiveCamera(54,16/9,.2,82000);
  const links=['# XM-028.2 / .3 同机位复查','',
    '每格左为 5534、右为 '+port+'。地面相机取街面以上 1.6 米，其余三档按场景绝对高度。相机参数完全相同。程序采样并非实机截图，通行权限不由模型推断。','',
    '| 区域 | 5000m | 500m | 100m | 地面首段 | 地面中段 | 地面末段 |','|---|---|---|---|---|---|---|'];
  const choice=(cam)=>{
    const dest='/?tour=free&time=afternoon&streamStats&cam='+cam.map(n=>+n.toFixed(6)).join(',');
    return '[前](http://127.0.0.1:5534'+dest+') / [后](http://127.0.0.1:'+port+dest+')';
  };
  for(const [name,path,start,stop] of routes){
    const end=Math.min(stop,Math.floor(path.length-1));
    const mid=path.sample((start+end)/2);
    camera.position.set(mid.x,geo.roadTerrainAt(mid.x,mid.z)+2,mid.z);
    camera.lookAt(mid.x+mid.ux,camera.position.y,mid.z+mid.uz);camera.updateMatrixWorld();
    const stream=scenery.streaming;
    let frames=0;
    do{
      stream.update(1/60,camera,camera.position,540,camera.position.y-2);
      await new Promise(done=>setImmediate(done));
      frames++;
    }while(stream.busy && frames<6000);
    const st=stream.stats();
    const points=[];
    for(let i=start;i<=end;i++){
      const {x,z,ux,uz}=path.sample(i);
      points.push({s:i,x,z,ux,uz,alt:geo.roadTerrainAt(x,z),hits:[]});
    }
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    const grid=new Map();
    const key=(x,z)=>x*10000+z;
    for(const p of points){
      const k=key(Math.floor(p.x/10),Math.floor(p.z/10));
      if(!grid.has(k))grid.set(k,[]);
      grid.get(k).push(p);
    }
    scenery.group.traverseVisible(obj=>{
      if(!obj.isMesh || !/滨海街巷|住宅院落 · |湖滨四里院落|梧村街区|环岛南路、环岛东路|住宅沿街|湖滨北路|一厂|沿街铺地|已测绘人行道/.test(obj.name))return;
      const g=obj.geometry;
      if(!g.index||!g.attributes.surfaceData)return;
      const a=g.attributes.position.array,idx=g.index.array;
      for(let j=0;j<idx.length;j+=3){
        const A=idx[j]*3,B=idx[j+1]*3,C=idx[j+2]*3,ax=a[A],az=a[A+2],bx=a[B],bz=a[B+2],cx=a[C],cz=a[C+2];
        const left=Math.min(ax,bx,cx),right=Math.max(ax,bx,cx),top=Math.min(az,bz,cz),bottom=Math.max(az,bz,cz);
        if(left>maxX || right<minX || top>maxZ || bottom<minZ)continue;
        const det=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);
        if(Math.abs(det)<1e-6)continue;
        for(let x=Math.floor(left/10);x<=Math.floor(right/10);x++)for(let z=Math.floor(top/10);z<=Math.floor(bottom/10);z++){
          for(const p of grid.get(key(x,z))??[]){
            const u=((p.x-ax)*(cz-az)-(p.z-az)*(cx-ax))/det;
            const v=((bx-ax)*(p.z-az)-(bz-az)*(p.x-ax))/det;
            if(u<-.00001||v<-.00001||u+v>1.00001)continue;
            const y=a[A+1]+u*(a[B+1]-a[A+1])+v*(a[C+1]-a[A+1]);
            if(Math.abs(y-p.alt)<3)p.hits.push([y,obj.name,g.attributes.surfaceData.getX(idx[j])]);
          }
        }
      }
    });
    let worstStep=0;
    const gaps=[],blocks=[],overhead=[],names=new Set(),jumps=[],styles={};
    for(const [i,p]of points.entries()){
      p.hits.sort((a,b)=>b[0]-a[0]);
      const hit=p.hits[0];
      if(!hit)gaps.push(p.s);
      else {
        names.add(hit[1]);
        styles[hit[2]]=(styles[hit[2]]??0)+1;
      }
      p.y=hit?.[0]??p.alt;
      const block=scenery.obstacleHeight(p.x,p.z);
      if(block>p.y+1.6){
        // Identify the actual underside of the Jinbang footbridge, not just
        // the obstacle index (which only records the highest roof).
        const bridge=scenery.group.getObjectByName('金源花园、邻街与金榜路口人行天桥');
        const ray=new three.Raycaster(new three.Vector3(p.x,p.y+.01,p.z),new three.Vector3(0,1,0),0,15);
        const deck=bridge&&ray.intersectObject(bridge,false)[0];
        // The prism is open underneath. Verify the roof and the clear eye
        // line across the approach. Subtract the actual 49 cm deck thickness.
        const sight=new three.Raycaster(new three.Vector3(p.x-4*p.ux,p.y+1.6,p.z-4*p.uz),
          new three.Vector3(p.ux,0,p.uz),0,8);
        if(deck && deck.distance>2.7 && Math.abs(deck.point.y-block)<.05 &&
            !sight.intersectObject(bridge,false).length)
          overhead.push([p.s,round(block-p.y-.49)]);
        else blocks.push([p.s,round(block)]);
      }
      if(i){
        const step=Math.abs(p.y-points[i-1].y);worstStep=Math.max(step,worstStep);
        if(step>.45)jumps.push([p.s,round(step)]);
      }
    }
    const ground=p=>choice([p.x,p.y+1.6,p.z,Math.atan2(p.ux,-p.uz),-.06,0,65]);
    const linksFor=[5000,500,100].map(h=>choice([mid.x-h*.35,h,mid.z+h*.56,.5586,-.97,0,56]));
    const overview=[points[0],points[points.length>>1],points.at(-1)];
    links.push('| '+name+' | '+[...linksFor,...overview.map(ground)].join(' | ')+' |');
    const data={name,start,end,samples:points.length,roadHits:points.length-gaps.length,blocked:blocks.length,worstStep:round(worstStep),jumps,
      meshes:[...names],styles,gaps,blocks,overhead,levels:st.levels,errors:st.errors,streamBusy:stream.busy,
      eyes:overview.map(p=>[round(p.x),round(p.y+1.6),round(p.z)])};
    stats.push(data);
    console.log(name,data.samples,data.roadHits,data.blocked,data.worstStep,st.errors,stream.busy);
    write(join(dest,'routes.json'),JSON.stringify(stats,null,2));
    write(join(dest,'routes.md'),links.join('\n')+'\n');
    assert.equal(st.errors,0);
    assert(!stream.busy);
  }
  for(const s of stats){
    assert.equal(s.blocked,0,s.name);
    assert.equal(s.samples,s.roadHits,s.name);
    assert.equal(s.jumps.length,0,s.name);
  }
}finally{await world.close();}
