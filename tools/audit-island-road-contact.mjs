// Run from the repository root. Coordinates are metres east/south in game
// space. A failed sample is a triage candidate, not proof of missing pavement.
// --dense samples every 25 cm. --neighborhoods includes the district links.
import {gunzipSync} from 'node:zlib';
import {openWorld} from './streaming-headless-world.mjs';

const world = await openWorld(process.cwd(),false,{packed:true});
const {geo,load,read,three:{Group,MeshBasicMaterial}} = world;
const round = v => +v.toFixed(2);
const step = process.argv.includes('--dense') ? .25 : 1;
const halfTrack = .81, tolerance = .65, jump = .45;
try {
  const {buildLandmarks} = await load('src/scenery-landmarks.js');
  const {unpackStreetBase} = await load('src/streaming/street-base.js');
  const {createIslandRoadNetwork} = await load('src/island-road-network.js');
  const {streetHeightAt:pavementHeightAt,registerPavement} = await load('src/road-pavement.js');
  const {MeshBatch,LampBatch,ObstacleIndex} = await load('src/scenery-mesh.js');
  const {drawHuandaoRoads} = await load('src/coast/carriageways.js');
  const {buildWuyuanBridge} = await load('src/coast/wuyuan-bridge.js');
  const material = new MeshBasicMaterial();
  buildLandmarks(new Group(),geo,material,new LampBatch(),new ObstacleIndex(),[],material,[]);
  const {buildAirportForecourts}=await load('src/airport-forecourt.js');
  const {airportFrame}=await load('src/airport-layout.js');
  buildAirportForecourts(new Group(),airportFrame(world.runway),world.runway,material,new LampBatch(),geo);
  const shore = new MeshBatch();
  drawHuandaoRoads(shore,new MeshBatch(),geo,new LampBatch());
  const coast = shore.finish(new Group(),material,'road').geometry;
  registerPavement(geo,coast.attributes.position.array,coast.index.array,()=>true);
  buildWuyuanBridge(new Group(),(x,z)=>Math.max(.89,geo.heightAt(x,z)),material,
    new LampBatch(),new ObstacleIndex(),geo.roadTerrainAt,geo);
  const base = JSON.parse(read('src/streaming/street-base.json'));
  unpackStreetBase(gunzipSync(read('public/geo/street-stream/'+base.file)),base.core,{
    group:new Group(),geo,material,lamps:new LampBatch(),vegetation:{seedCore(){}},furniture(){},
  });

  const network = createIslandRoadNetwork(geo,{neighborhoods:process.argv.includes('--neighborhoods')});
  const stats = {edges:network.edges.size,lanes:0,centres:0,missing:0,sides:0,missingSides:0,jumps:0};
  const candidates = [];
  for (const edge of network.edges.values()) {
    const n = Math.max(1,Math.ceil(edge.length/step));
    const {id,name} = edge.way;
    for (let lane=0;lane<edge.lanes;lane++) {
      stats.lanes++;
      let previous, run;
      for (let i=0;i<=n;i++) {
        const station = edge.length*i/n;
        const {x,y,z,ux,uz} = network.onLane(edge,station,lane);
        const missing = offset => {
          const h = pavementHeightAt(geo,x-uz*offset,z+ux*offset,y);
          return h===null || Math.abs(h-y)>tolerance;
        };
        const mid = +missing(0), sides = +missing(-halfTrack) + +missing(halfTrack);
        const dy = Math.abs(y-(previous ?? y));
        previous = y;
        stats.centres++;
        stats.sides+=2;
        stats.missing+=mid;
        stats.missingSides+=sides;
        if (dy>jump) stats.jumps++;
        if (!mid && !sides && dy<=jump) {
          run = undefined;
          continue;
        }
        if (!run) {
          run = {id,name,edge:edge.id,lane,at:[round(x),round(z)],from:round(station),mid:0,sides:0,dy:0};
          candidates.push(run);
        }
        run.mid+=mid;
        run.sides+=sides;
        run.dy=Math.max(run.dy,round(dy));
        run.to=round(station);
        run.end=[round(x),round(z)];
      }
    }
  }
  console.log(JSON.stringify({base,step,halfTrack,tolerance,jump,stats,candidates},null,2));
} finally {
  await world.close();
}
