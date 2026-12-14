import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Frustum, Group, MeshBasicMaterial, PerspectiveCamera, WebGLCoordinateSystem } from 'three';
import { createServer } from 'vite';

const profilesOnly = process.argv.includes('--profiles');
const server = await createServer({
  configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
  plugins: [{
    name: 'facade-audit',
    enforce: 'pre',
    transform(source, id) {
      if (!id.endsWith('/src/city-volume-mesh.js')) return;
      if (profilesOnly) {
        const profile = 'const facadeProfile = b.residentialProfile;';
        const walls = /prism\(batch,ring,sill,slab-rise,[\s\S]*?\);/;
        assert.ok(source.includes(profile) && walls.test(source));
        return source
          .replace(profile, 'const facadeProfile = globalThis.facadeAuditBaseline ? null : b.residentialProfile;')
          .replace(walls, call => `const firstWall = batch.surfaces.length;
            ${call}
            if (b.residentialProfile && batch.surfaces.length > firstWall) globalThis.facadeAuditRows.push({
              location: [b.x,b.z], profile: b.residentialProfile, style: batch.surfaces[firstWall],
              wallHeight: slab-rise-sill, uvHeight: batch.uvs[firstWall+3],
            });`);
      }
      const marker = 'const style=facade ??';
      assert.ok(source.includes(marker));
      return source.replace(marker, 'const style=(globalThis.facadeAuditBaseline ? null : facade) ??')
        .replace('residentialWallUvHeight(style,facadeProfile)', 'undefined');
    },
  }],
});
try {
  const load = name => server.ssrLoadModule(name);
  const { buildCity } = await load('/src/city-layout.js');
  const { runway } = await load('/src/route.js');
  const { airportFrame } = await load('/src/airport-layout.js');
  const { ObstacleIndex } = await load('/src/scenery-mesh.js');
  const { residentialFacades, residentialFloorPitch } = await load('/src/residential-facades.js');
  const { loadMainlandRoadGeography } = await load('/tools/mainland-road-geography.mjs');
  const geo = loadMainlandRoadGeography();
  const read = name => readFileSync(new URL('../public/geo/' + name, import.meta.url));
  const input = name => {
    const bytes = read(name);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  };
  const buildings = input('city-layout.bin'), islandFootprints = input('island-footprints.bin');
  const { blocks } = JSON.parse(read('residential-blocks.json'));
  const views = [
    ['luling-near', [965,115,-1700], [965,15,-1905], 58],
    ['hongwen-aerial', [3695,580,-176], [3695,18,-258], 54],
    ['wuyuan-northwest', [3660,480,-6130], [3660,35,-6430], 54],
    ['luling-far', [-6100,1600,-1885], [965,15,-1905], 35],
  ];
  const styles = new Map(Object.entries(residentialFacades).map(([name, value]) => [value, name]));
  const regions = { northwest:[-1,-1], northeast:[1,-1], middleWest:[-1,0], middleEast:[1,0], southwest:[-1,1], southeast:[1,1] };
  const regionByKey = new Map(Object.entries(regions).map(([name,key])=>[key.join(','),name]));
  const totals = meshes => ({ batches: meshes.length,
    triangles: meshes.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0) });
  async function measure(baseline) {
    globalThis.facadeAuditBaseline = baseline;
    globalThis.facadeAuditRows = [];
    const group = new Group(), index = new ObstacleIndex(), material = new MeshBasicMaterial();
    const update = await buildCity(group, geo, airportFrame(runway), material, index,
      buildings, undefined, blocks, islandFootprints);
    const hash = createHash('sha256');
    const coverage = Object.fromEntries(Object.keys(regions).map(name => [name,
      Object.fromEntries(Object.values(residentialFacades).map(value => [styles.get(value), 0]))]));
    for (const mesh of group.children) {
      const { attributes, index } = mesh.geometry;
      for (const attr of [attributes.position, attributes.normal, attributes.color, index, ...(profilesOnly ? [] : [attributes.uv])])
        hash.update(Buffer.from(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength));
      const data = attributes.surfaceData.array, positions = attributes.position.array;
      for (let i=0; i<index.count; i+=3) {
        const a = index.array[i], type = styles.get(data[a*2]);
        if (!type) continue;
        const x = positions[a*3], z = positions[a*3+2];
        const key = [x<1000 ? -1 : 1, z< -4000 ? -1 : z<1000 ? 0 : 1];
        coverage[regionByKey.get(key.join(','))][type]++;
      }
    }
    const visible = {};
    for (const [name, position, target, fov] of views) {
      update(position[0], position[2]);
      const camera = new PerspectiveCamera(fov, 1120/680, 4, 82000);
      camera.position.set(...position);
      camera.lookAt(...target);
      camera.updateMatrixWorld();
      const frustum = new Frustum().setFromProjectionMatrix(
        camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse), WebGLCoordinateSystem);
      visible[name] = totals(group.children.filter(mesh => mesh.visible && frustum.intersectsObject(mesh)));
    }
    return { ...totals(group.children), geometrySha256: hash.digest('hex'), visible, coverage,
      rows: globalThis.facadeAuditRows };
  }
  const before = await measure(true), after = await measure(false);
  assert.equal(before.geometrySha256, after.geometrySha256);
  assert.equal(before.batches, after.batches);
  assert.equal(before.triangles, after.triangles);
  assert.deepEqual(before.visible, after.visible);
  for (const name of Object.values(residentialFacades).map(value => styles.get(value)))
    assert.ok(Object.values(after.coverage).some(region => region[name] > 0));
  const beforeRows = before.rows, afterRows = after.rows;
  delete before.rows;
  delete after.rows;
  const profiles = {};
  if (profilesOnly) {
    assert.ok(afterRows.length > 1400);
    assert.equal(beforeRows.length, afterRows.length);
    const samples = new Set(['benma','jinshang','huxindao','xiaodongshan']);
    for (let i=0; i<afterRows.length; i++) {
      const a = afterRows[i], b = beforeRows[i], { type, source, floorCount } = a.profile;
      assert.equal(a.style, residentialFacades[type]);
      assert.deepEqual(a.location, b.location);
      assert.equal(a.wallHeight, b.wallHeight);
      assert.equal(b.uvHeight, b.wallHeight);
      assert.equal(a.uvHeight, floorCount ? residentialFloorPitch[type] * floorCount : a.wallHeight);
      const key = samples.has(source) ? source : 'other';
      const g = profiles[key] ??= { count:0, changedStyle:0, countedFloors:0, types:{}, examples:{} };
      g.count++;
      g.changedStyle += a.style !== b.style;
      g.countedFloors += Boolean(floorCount);
      g.types[type] = (g.types[type] ?? 0) + 1;
      if (!g.examples[type] || (g.examples[type].beforeStyle === a.style && a.style !== b.style))
        g.examples[type] = { ...a, beforeStyle:b.style };
      if (key === 'other' && floorCount && !g.floorCountExample)
        g.floorCountExample = { ...a, beforeUvHeight:b.uvHeight };
    }
    for (const site of samples) assert.ok(profiles[site]?.count > 0);
    assert.ok(profiles.other.countedFloors > 0);
  }
  console.log(JSON.stringify({
    scope:'buildCity only, same data and cameras, generic bridge filter omitted',
    ...(profilesOnly ? {profiles, comparison:'profile type and exact floor count enabled vs height/shape fallback; geometry excludes UV'} : {}),
    thresholdRegions:{eastX:1000,northZ:-4000,southZ:1000},
    before, after, views,
  }, null, 2));
} finally {
  delete globalThis.facadeAuditBaseline;
  delete globalThis.facadeAuditRows;
  await server.close();
}
