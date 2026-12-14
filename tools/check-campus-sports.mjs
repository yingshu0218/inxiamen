import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openWorld } from './streaming-headless-world.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const world = await openWorld(root, false);
try {
  const { Group, MeshBasicMaterial, PerspectiveCamera, Vector3 } = world.three;
  const { sportsSites, sportsViews, registerSports, sportsReserved } = await world.load('src/sports/index.js');
  const campus = sportsSites.filter(site => site.id.startsWith('sport-campus-') && (site.status === 'built' || site.status === 'reuse'));
  const { venueViews, tourStops } = await world.load('src/route.js');
  const { fieldLevel, partRing, sportsGround } = await world.load('src/sports/geometry.js');
  const { updateLandmarkDetail, releaseLandmarkDetail } = await world.load('src/landmark-detail.js');
  const host = new Group();
  const scene = new Group();
  scene.add(host);
  const hits = [];
  registerSports(host, world.geo, new MeshBasicMaterial(), { add(ring, y) { hits.push({ ring, y }); } });
  const answer = { built: [], reuse: [], samples: [] };
  const names = new Set(campus.map(p => p.name));
  const camera = new PerspectiveCamera(50, 1.65, 0.1, 20000);
  const resident = name => host.children.filter(m => m.name === name && m.visible);
  const point = (camera, lookAt, x, y, z) => {
    camera.position.set(x, y, z);
    camera.lookAt(new Vector3(...lookAt));
    camera.updateMatrixWorld(true);
  };
  for (const site of campus) {
    if (site.status === 'reuse') {
      assert([...venueViews, ...tourStops].some(view => view.id === site.existingTour && [view.name, ...(view.aliases ?? [])].some(name => site.aliases.some(alias => name.includes(alias)))));
      answer.reuse.push([site.name, site.existingTour]);
      continue;
    }
    const view = venueViews.find(view => view.id === site.id);
    assert(view && sportsViews.includes(view), site.id);
    assert(resident(site.name).length === 1, site.name);
    const track = site.parts.find(part => part.kind === 'track');
    const trackLevel = track && (track.level ?? fieldLevel(world.geo, partRing(track)));
    const examples = site.parts.filter(part => ['track','football','surface','deck'].includes(part.kind));
    const metrics = examples.map(part => {
      const ring = partRing(part);
      assert(ring.length > 2 && ring.flat().every(Number.isFinite));
      const y = part.level ?? (part.inTrack && trackLevel !== undefined ? trackLevel + .034 : fieldLevel(world.geo, ring));
      const ground = ring.map(p => sportsGround(world.geo, ...p));
      const clearance = +(y - Math.min(...ground)).toFixed(2);
      assert(ground.every(Number.isFinite) && clearance >= 0);
      assert(sportsReserved(view.x, view.z) || site.parts.length > 1, site.id);
      if (part.kind === 'deck') {
        assert(part.piers.length >= 4);
        assert(part.piers.every(p => sportsGround(world.geo, ...p) < part.level - part.thickness));
        const surface = site.parts.find(surface =>
          (surface.kind === 'football' || (['track', 'surface'].includes(surface.kind) && surface.supported)) &&
          Number.isFinite(surface.level) && surface.level > y && surface.level < y + .1);
        assert(surface, site.id);
        assert(hits.some(hit => hit.ring === part.corners && hit.y === y));
      }
      return { kind: part.kind, gameLevel: +y.toFixed(2), clearance };
    });
    answer.built.push({ id: site.id, name: site.name, district: site.district, metrics });
  }
  assert.equal(answer.built.length, [...names].filter(name => resident(name).length > 0).length);
  const ocean = venueViews.find(view => view.id === 'sport-campus-osm-3210842');
  assert(ocean.aliases.some(alias => alias.includes('思明区体育路61号')));
  assert.equal(campus.find(site => site.id === ocean.id).district, '思明区');
  answer.ocean = {id:ocean.id, x:ocean.x, z:ocean.z, search:ocean.aliases};
  const { yanwuCourts, yanwuPickleballIds } = await world.load('src/campus-layout.js');
  const converted = yanwuCourts.filter(([id]) => yanwuPickleballIds.has(id));
  assert.equal(converted.length, 3);
  const pickleball = tourStops.find(view => view.id === 'campus-yanwu-pickleball');
  assert(pickleball?.name.includes('匹克球'));
  const natatorium = campus.find(site => site.id === 'sport-campus-xmu-wang-qingming');
  const [natatoriumHall, pool, canopy] = natatorium.parts;
  const { inRing } = await world.load('src/scenery-mesh.js');
  assert(pool.corners.every(point => inRing(...point, natatoriumHall.ring)));
  assert(canopy.corners.every(point => inRing(...point, natatoriumHall.ring)));
  assert.equal(canopy.level, natatoriumHall.level + natatoriumHall.height);
  assert(Math.abs(pool.level - canopy.level) < .1);
  assert(hits.some(hit => hit.ring === canopy.corners && hit.y > pool.level));
  answer.xmu = {pickleballTour:pickleball.id,courts:converted.flatMap(([id, center, angle]) =>
    [-7.15,7.15].map(offset => ({formerCourt:id, center:[center[0]+Math.cos(angle)*offset,center[1]+Math.sin(angle)*offset]}))),
    natatorium:{id:natatorium.id,poolY:pool.level,canopySupportY:canopy.level},
    gym:venueViews.find(view => view.id === 'sport-campus-xmu-mingpei')};
  for (const id of ['sport-campus-osm-3210842','sport-campus-keji-wuyuan','sport-campus-osm-20820356']) {
    const view = venueViews.find(s => s.id === id);
    const site = campus.find(s => s.id === id);
    const base = sportsGround(world.geo, view.x, view.z);
    const triangles = () => resident(site.name)[0].geometry.index.count / 3;
    const far = triangles();
    point(camera,[view.x,base,view.z],view.x+1000,base+150,view.z+3000);
    updateLandmarkDetail(host,camera,900,{maxBuilds:100});
    const middle = triangles();
    point(camera,[view.x,base+3,view.z],view.x+115,base+92,view.z+80);
    updateLandmarkDetail(host,camera,900,{maxBuilds:100});
    const near = triangles();
    assert(near > far && middle > far, JSON.stringify({id,far,middle,near}));
    releaseLandmarkDetail(host);
    assert.equal(triangles(),far);
    answer.samples.push({id,far,middle,near,reset:triangles()});
  }
  console.log(JSON.stringify(answer,null,2));
} finally {
  await world.close();
}
