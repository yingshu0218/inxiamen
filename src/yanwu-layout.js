import plan from './yanwu-plan.json' with { type: 'json' };

export const yanwuPlatformLevel = 4.28;

// Keep the two ramp-to-surface-road seams on the mapped Ring Road nodes.
export const yanwuBaichengJoins = {
  seaward: plan.baichengSeaward.at(-1), // Joins 环岛南路 way 1329802046.
  landward: plan.baichengLandward.at(-1), // Joins 环岛南路 way 1329802045.
};

export function yanwuRoadDatum(geo, point, lift = 0) {
  return geo.heightAt(...point) + .39 + lift;
}

// Same finished asphalt level and width as the paired Ring Road carriageways.
export const yanwuBaichengWidth = 8.7;
export const yanwuBaichengRoadLevel = (geo, x, z) => Math.max(.89, geo.heightAt(x,z)) + .46;
// First landward segment of each receiving carriageway, in eastbound order.
export const yanwuBaichengNormals = [[18.8,7.1],[40.4,16.2]].map(([dx,dz]) => {
  const distance = Math.hypot(dx,dz);
  return [-dz/distance,dx/distance];
});

// The legacy street tile contains three truncated renderings of these same mapped
// footways. The model owns the over-water pieces; the land paths keep their joins.
const platformTileEnds = [
  [-4165, 4829, -4126, 4775],
  [-4043, 4941, -4010, 4888],
  [-3933, 4875, -3949, 4997],
];
export function replacesYanwuPlatformTile(way) {
  return platformTileEnds.some(([x,z,ex,ez]) =>
    (way[0]===x && way[1]===z && way.at(-2)===ex && way.at(-1)===ez) ||
    (way[0]===ex && way[1]===ez && way.at(-2)===x && way.at(-1)===z));
}

// The four legacy continuations are already drawn by the Yanwu model.
// Keep the independent ground-level road under them, including its west
// end where the ground and bridge centre lines briefly run parallel.
const chenggongRows=[
  [5,3,1,-4658,3987,-4631,3969,-4607,3950,-4578,3930,-4532,3904,-4470,3878],
  [5,3,1,-4644,4001,-4633,3987,-4606,3964,-4562,3935,-4501,3899,-4470,3878],
  [5,3,1,-4448,3852,-4533,3891,-4589,3914,-4654,3932,-4691,3934],
  [5,3,1,-4448,3852,-4480,3872,-4524,3893,-4612,3930],
  [3,0,0,-4301,3720,-4311,3733,-4357,3773,-4420,3819,-4448,3835,-4485,3855,-4540,3881],
];
export function chenggongLayer(row){
  if(row.way || (row[0]!==5 && row[0]!==3))return;
  for(const r of chenggongRows) {
    if(r[3]===row[3] && row.length===r.length && r.every((n,i)=>n===row[i]))
      return r[2];
  }
}

export function reachesYanwuFromLujiang(way) {
  const [a,b] = plan.northEnds;
  return [way.slice(0,2),way.slice(-2)].some(([x,z])=>[a,b].some(([ex,ez])=>Math.hypot(x-ex,z-ez)<1));
}

export const yanwuViews = [
  { id: 'shimao', parent: 'bridge', name: '世茂海峡双子塔', chartName: '世茂双塔',
    aliases: ['世茂海峡大厦', '双子塔', '双塔', '双子楼', '康莱德', '海峡世茂'],
    x: -4172, z: 4633, focusHeight: 145, fov: 52, portraitFovBoost: 10,
    view: { x: -4470, y: 165, z: 4910 }, portraitView: { x: -4590, y: 154, z: 5021 } },
  { id: 'shimao-crown', parent: 'bridge', name: '世茂双塔 · 帆冠',
    x: -4180, z: 4633, focusHeight: 242, fov: 56, portraitFovBoost: 14,
    view: { x: -4265, y: 333, z: 4810 }, portraitView: { x: -4360, y: 366, z: 4956 } },
  { id: 'shimao-podium', parent: 'bridge', name: '世茂双塔 · 演武路街景',
    x: -4172, z: 4633, focusHeight: 22, fov: 53, portraitFovBoost: 13,
    view: { x: -4321, y: 71, z: 4762 }, portraitView: { x: -4380, y: 105, z: 4821 } },
  { id: 'shimao-east', parent: 'bridge', name: '世茂双塔 · 滨海街区',
    x: -4036, z: 4782, focusHeight: 20, fov: 52, portraitFovBoost: 15,
    view: { x: -4090, y: 139, z: 5028 }, portraitView: { x: -4162, y: 205, z: 5120 } },
  { id: 'yanwu-sea', parent: 'bridge', name: '演武大桥 · 海上看弯桥', x: -4103, z: 4767,
    focusHeight: 25, fov: 62, portraitFovBoost: 26,
    view: { x: -4680, z: 5370, y: 154 },
    portraitView: { x: -4650, z: 6660, y: 380 }, portraitFocus: { x: -3960, z: 4685, y: 28 } },
  { id: 'yanwu-platform', parent: 'bridge', name: '星光海岸 · 平台望双子塔', x: -4120, z: 5008,
    lookAt: { x: -4172, z: 4633 }, focusHeight: 145, fov: 63, portraitFovBoost: 10,
    view: { x: -4120, z: 5008, y: yanwuPlatformLevel + 2 },
    portraitView: { x: -4109, z: 5016, y: yanwuPlatformLevel + 2 } },
];
