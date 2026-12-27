// Exercise the shipped deck vertices and lamp buffers with the actual relief.
// Shoreline depth here only protects the rendered waterline, not navigation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openWorld} from './streaming-headless-world.mjs';
import {portSections,bayQuays} from '../src/dongdu-port-layout.js';
import plan from '../src/coast/terminal-plan.json' with {type:'json'};
import {quaySlab,quayLight,obstructionLight} from '../src/coast/terminal-surfaces.js';

const world=await openWorld(process.cwd(),false,{packed:true});
try {
  const {three,geo,load}=world;
  assert(geo.selectTerrain,'terrain packet missing');
  const {buildDongduPort}=await load('src/landmark-dongdu-port.js');
  const {LampBatch,ObstacleIndex}=await load('src/scenery-mesh.js');
  const root=new three.Group(), lights=new LampBatch();
  buildDongduPort(root,geo,new three.MeshBasicMaterial(),lights,new ObstacleIndex());
  const sections=[...portSections,...bayQuays];
  let lampCount=0;
  for(const [i,section] of sections.entries()){
    const {name,length,point,type,cranes}=section;
    const body=root.getObjectByName(name),detail=root.getObjectByName(name+' · 近景');
    assert(body?.isMesh && detail?.isMesh,name);
    const {position,surfaceData,uv}=body.geometry.attributes;
    let low=255,high=0,count=0;
    for(let v=0;v<surfaceData.count;v++){
      if(surfaceData.getX(v)!==quaySlab)continue;
      const x=position.getX(v),z=position.getZ(v),value=surfaceData.getY(v);
      const [px,pz]=point(uv.getX(v),uv.getY(v));
      assert(Math.hypot(x-px,z-pz)<.002,name+' deck UV drift');
      assert(position.getY(v)>geo.roadTerrainAt(x,z),name+' exposed terrain');
      assert(Number.isInteger(value) && value>=0 && value<=255,name+' deck lighting');
      low=Math.min(low,value);
      high=Math.max(high,value);
      count++;
    }
    assert(count>0 && low<70 && high>235,name+' missing light falloff');
    const fittings=detail.geometry.attributes.surfaceData;
    const styles=new Set();
    for(let v=0;v<fittings.count;v++)styles.add(fittings.getX(v));
    const poles=plan[i].lights.length,bridges=type==='container'?cranes.length:0;
    assert.equal(styles.has(obstructionLight),bridges>0,name);
    assert.equal(styles.has(quayLight),poles>0,name);
    lampCount+=poles+bridges*3;
    // Sample on the seaward side of each straight wall, past the fenders.
    for(let u=4;u<length-4;u+=2)for(const r of [-8,-18,-32]){
      const [x,z]=point(u,r);
      assert(geo.rawHeightAt(x,z)<0 || geo.coastDistance(x,z)<0,name+' dry at '+[u,r]);
    }
    console.log(name,count/3,'deck triangles, brightness',low,high);
  }
  assert.equal(lights.strength.length,lampCount);
  assert.equal(lights.positions.length,lampCount*3);
  assert(lights.positions.every(Number.isFinite));
  console.log(lampCount,'lamps');

  // Check the two directions under the long canopy and the full paved
  // width of the north approach against the rendered faces, including
  // piers and the underside. The ceiling is not a solid building.
  const {buildFreeTrade}=await load('src/landmark-free-trade.js');
  const group=new three.Group();
  buildFreeTrade(group,geo,new three.MeshBasicMaterial({side:three.DoubleSide}),new ObstacleIndex());
  const gate=group.getObjectByName('象屿港贸街区');
  assert(gate?.isMesh);
  const {roads}=JSON.parse(readFileSync('public/geo/urban-streets.json'));
  const lanes=roads.filter(r=>r[0]===0 && r[1]===0 && r[2]===0 &&
    (r[3]===-4130 && r[4]===-3798 && r[5]===-3964 ||
     r[3]===-3865 && r[4]===-3762 && r.includes(-4027)));
  assert.equal(lanes.length,2);
  const {xiangyu}=JSON.parse(readFileSync('src/free-trade-survey.json'));
  const north=xiangyu.roads.find(r=>r.width===26);
  const ray=new three.Raycaster(),direction=new three.Vector3(0,1,0);
  function check(points,width,cx,cz){
    let clearance=Infinity,samples=0;
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z,len=Math.hypot(dx,dz);
      const strips=Math.ceil(width/.45);
      for(let j=0;j<=len;j+=.6){
        const a=x+dx*j/len,b=z+dz*j/len;
        if(Math.hypot(a-cx,b-cz)>23)continue;
        for(let k=0;k<=strips;k++){
          const offset=(k/strips-.5)*width,u=a-dz*offset/len,v=b+dx*offset/len;
          const ground=geo.roadTerrainAt(u,v)+.39;
          ray.set(new three.Vector3(u,ground+.25,v),direction);
          const hit=ray.intersectObject(gate,false)[0];
          if(!hit)continue;
          clearance=Math.min(clearance,hit.point.y-ground);
          samples++;
        }
      }
    }
    assert(samples>100 && clearance>6,'gate obstruction at '+[cx,cz]+' '+clearance);
    console.log('Gate',cx,cz,'road width',width,'under-roof samples',samples,'min clearance',clearance.toFixed(2));
  }
  for(const row of lanes)
    check(row.slice(3).filter((_,i)=>!(i%2)).map((x,i)=>[x,row[4+2*i]]),3.6,-4028,-3784);
  check(north.points,north.width,-3947,-3886);
} finally {
  await world.close();
}
