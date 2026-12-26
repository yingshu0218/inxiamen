// Exercise the actual street packet. A valid survey alone cannot catch a
// stale bake, a triangulated-over island or a missing contact at a seam.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { openWorld } from './streaming-headless-world.mjs';

const world = await openWorld(process.cwd(),false,{packed:true});
const {read,load,geo,three} = world;
const json = path => JSON.parse(read(path));
const sites = json('src/island-crossings.json');
const file = json('src/streaming/street-base.json');
const dir = 'public/geo/street-stream/';
const manifest = json(dir+'manifest.json');
const meters = xy => Math.hypot(...xy);
try {
  assert.equal(file.core,manifest.core);
  assert.equal(file.mask,manifest.mask);
  assert.equal(file.file,json('src/streaming/court-base.json').roads);
  const bytes = read(dir+file.file);
  const key = createHash('sha256').update(bytes).digest('hex').slice(0,12);
  assert.equal(file.file,'roads-'+key+'.gz');
  const {unpackStreetBase} = await load('src/streaming/street-base.js');
  const {pavementHeightAt,registerPavement} = await load('src/road-pavement.js');
  const {createIslandRoadNetwork} = await load('src/island-road-network.js');
  const {LampBatch,signedArea} = await load('src/scenery-mesh.js');
  const group = new three.Group();
  unpackStreetBase(gunzipSync(bytes),file.core,{
    group,geo,material:new three.MeshBasicMaterial(),lamps:new LampBatch(),
    vegetation:{seedCore(){}},furniture(){},
  });
  const network = createIslandRoadNetwork(geo);
  const surface = group.getObjectByName('滨海街巷 · 本岛平交路面');
  const paint = group.getObjectByName('本岛路口 · 停止线、斑马线与分隔岛');
  assert.equal(surface.userData.drivable,'all');
  assert(!paint.userData.drivable);
  const road = {}, stripes = {};
  const register = (mesh,reference,allow) => {
    const {index,attributes} = mesh.geometry;
    registerPavement(reference,attributes.position.array,index.array,i=>allow(attributes,i));
  };
  register(surface,road,()=>true);
  register(paint,stripes,({color},i)=>color.getX(i)>.7);
  const {index,attributes:{position:p}} = surface.geometry;
  const areas = new Map(sites.map(site=>[site,0]));
  for (let i=0; i<index.count; i+=3) {
    const triangle = [0,1,2].map(k=>{
      const v = index.getX(i+k);
      return [p.getX(v),p.getZ(v)];
    });
    const [x,z] = triangle[0];
    const site = sites.find(({center:[u,v]})=>meters([x-u,z-v])<150);
    assert(site);
    areas.set(site,areas.get(site)+Math.abs(signedArea(triangle)));
  }

  let crossings=0, stopBars=0, wheels=0, journeys=0;
  function verifyCar(pose,context) {
    const {x,z,ux,uz,y} = pose;
    for (const forward of [1.38,-1.37]) for (const right of [-.81,.81]) {
      const px=x+forward*ux-right*uz, pz=z+forward*uz+right*ux;
      const h=pavementHeightAt(geo,px,pz,y);
      assert(h!==null && Math.abs(y-h)<.25, context+' wheel '+[px,pz,h,y]);
      wheels++;
    }
  }

  for (const site of sites) {
    const {center:[x,z],name} = site;
    const area = ring => Math.abs(signedArea(ring));
    const measured = site.pavement.reduce((a,[outer,...holes]) =>
      a+area(outer)-holes.reduce((v,r)=>v+area(r),0),0);
    assert(Math.abs(areas.get(site)-measured)<.5, name+' pavement area differs');
    const onPaint = ([[ax,az],[bx,bz]],t) => {
      const u=x+ax+(bx-ax)*t,v=z+az+(bz-az)*t;
      const h=pavementHeightAt(road,u,v,geo.roadTerrainAt(u,v));
      const ink=pavementHeightAt(stripes,u,v,h);
      assert(h!==null && ink!==null && ink>h && ink<h+.085,name+' marking '+[u,v,h,ink]);
    };
    for (const [ends] of site.crossings) {
      const count = Math.floor(meters(ends[1].map((n,i)=>n-ends[0][i]))/.9);
      for (let i=0;i<count;i++)onPaint(ends,(i+.5)/count);
      crossings++;
    }
    for (const bar of site.stops) {
      for (const t of [.1,.5,.9])onPaint(bar,t);
      stopBars++;
    }

    // Straddle the retained road end caps and run all directed lanes through
    // the joint, including one-way slips and reverse local connections.
    const incoming=[], outgoing=[];
    const near = p => Math.hypot(p.x-x,p.z-z)<42;
    for (const edge of network.edges.values()) {
      const cut=site.cuts.find(([id])=>id===edge.way.id);
      if (!cut) continue;
      const from=Math.max(0,cut[1]-edge.base-12), to=Math.min(edge.length,cut[2]-edge.base+12);
      if (from>=to) continue;
      const directed=s=>edge.sign>0?s:edge.length-s;
      const n=Math.ceil((to-from)*4);
      for (let lane=0; lane<edge.lanes; lane++) for (let i=0; i<=n; i++) {
        const s=directed(from+(to-from)*i/n);
        verifyCar(network.onLane(edge,s,lane),name+' '+edge.way.id);
      }
      if (!edge.way.name) continue;
      const inside=near(edge.path.sample(0));
      if (inside===near(edge.path.sample(edge.length))) continue;
      let a=0,b=edge.length;
      for (let i=0; i<24; i++) {
        const s=(a+b)/2;
        if (near(edge.path.sample(s))===inside) a=s;
        else b=s;
      }
      const s=(a+b)/2, p=edge.path.sample(s);
      (inside===(edge.sign>0)?outgoing:incoming).push({edge,s:directed(s),ux:p.ux*edge.sign,uz:p.uz*edge.sign});
    }
    const start=journeys;
    for (const a of incoming) for (const b of outgoing) {
      if (a.ux*b.ux+a.uz*b.uz<-.82)continue;
      for (let lane=0; lane<Math.min(a.edge.lanes,b.edge.lanes); lane++) {
        const trip=network.trip([a,b],lane);
        if (!trip || trip.length>126) continue;
        for (let s=0; s<trip.length; s+=.5) verifyCar(trip.sample(s),name);
        journeys++;
      }
    }
    assert(journeys>start,name+' has no connected trip');
  }
  assert(sites.length>=12 && crossings>=59 && stopBars>=42 && journeys>=262 && wheels>540000);
  console.log({file:file.file,sites:sites.length,crossings,stopBars,journeys,wheels});

  // Match the source fallback with the installed packet. Matching only by
  // distance previously dropped parallel service roads and other levels.
  const {islandStreetRecords} = await load('src/island-road-surface.js');
  const {visualStreetRecord} = await load('src/scenery-streets.js');
  const {streetSection} = await load('src/island-street-repairs.js');
  const {outerPavement} = await load('src/streaming/outer-streets.js');
  const core = JSON.parse(gunzipSync(read(dir+file.core)));
  const fallback = islandStreetRecords(json('public/geo/urban-streets.json').roads);
  assert.deepEqual(core,fallback.filter(row => !row.way && !visualStreetRecord(row)).map(row=>[...row]));
  const keys = new Set(core.map(row=>row.join(',')));
  const repairs = Object.values(json('src/island-street-repairs.json')).flat();
  let restored = 0;
  for (const {source,points,width,lanes} of repairs) {
    assert(!keys.has(source.join(',')), 'retired strip still in packet '+source);
    if (!points) continue;
    const row = [...source.slice(0,3),...points.flat()];
    assert(keys.has(row.join(',')), 'missing replacement '+row);
    const section = streetSection(row);
    assert.equal(section.width,width);
    assert.equal(section.lanes,lanes);
    for (let i=1;i<points.length;i++) {
      const [x,z]=points[i-1], dx=points[i][0]-x, dz=points[i][1]-z;
      const n = Math.ceil(Math.hypot(dx,dz)*2);
      for (let j=0;j<n;j++) {
        const t=(j+.5)/n, u=x+t*dx, v=z+t*dz, h=geo.heightAt(u,v)+.39;
        const y=pavementHeightAt(geo,u,v,h);
        assert(y!==null && Math.abs(y-h)<.65,'missing surface at '+[u,v,y,h]);
        restored++;
      }
    }
  }
  assert.equal(repairs.length,24);
  assert(restored>6000);
  assert(outerPavement(geo,-4175,-1517,0),'tree on Haicang approach');

  // Load the adjoining landmark panel too. At either end a car straddles
  // the seam before its centre reaches the end of the network edge.
  const {buildHaicang} = await load('src/landmark-haicang.js');
  const {MeshBatch,ObstacleIndex} = await load('src/scenery-mesh.js');
  buildHaicang(new MeshBatch(),geo,new LampBatch(),new ObstacleIndex());
  const ways = new Set([127162211,127162397,127162492,472104828,472104830]);
  const checked = new Set();
  let contacts=0;
  for (const edge of network.edges.values()) {
    if (!ways.has(edge.way.id)) continue;
    checked.add(edge.way.id);
    const n = Math.ceil(edge.length*2);
    for (let lane=0;lane<edge.lanes;lane++) {
      let last;
      for (let j=0;j<=n;j++) {
        const {x,y,z,ux,uz} = network.onLane(edge,edge.length*j/n,lane);
        for (const d of [-.81,0,.81]) {
          const h=pavementHeightAt(geo,x-d*uz,z+d*ux,y);
          assert(h!==null && Math.abs(y-h)<.25,'unsupported lane '+[edge.id,lane,x,z,h,y]);
          if (d===0) {
            assert(last===undefined || Math.abs(h-last)<.25,'abrupt change '+[edge.id,x,z,h,last]);
            last=h;
          }
          contacts++;
        }
      }
    }
  }
  assert.deepEqual(checked,ways);
  // A contact query only sees the lower carriageway. Test the actual
  // overhead geometry as well, including the flared bases of ramp piers.
  const {buildXiangan} = await load('src/landmark-north-crossings.js');
  const bridge = new MeshBatch();
  buildXiangan(bridge,geo,new LampBatch(),new ObstacleIndex());
  const clearance = new three.Box3(new three.Vector3(2935,2.4,-7395.8),
    new three.Vector3(2974.6,6.9,-7385.4));
  const triangle = new three.Triangle();
  let overhead=0;
  for (let i=0;i<bridge.indices.length;i+=3) {
    triangle.a.fromArray(bridge.positions,3*bridge.indices[i]);
    triangle.b.fromArray(bridge.positions,3*bridge.indices[i+1]);
    triangle.c.fromArray(bridge.positions,3*bridge.indices[i+2]);
    assert(!clearance.intersectsTriangle(triangle),'bridge obstructs Fangzhong underpass');
    if (triangle.a.y>6.9 && clearance.containsPoint(new three.Vector3(triangle.a.x,3,triangle.a.z))) overhead++;
  }
  assert(overhead>0,'missing upper deck at Fangzhong');
  console.log({repairs:repairs.length,restored,contacts,overhead});
} finally {
  await world.close();
}
