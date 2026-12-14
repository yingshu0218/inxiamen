import sites from './public-service-sites.json' with { type: 'json' };

const types = { police: '公安', fire: '消防救援', hospital: '医院' };
const sceneLabels = { model: '专属建筑', existing: '现有建筑', location: '位置参考' };

export const publicServiceViews = sites.map(site => {
  const {mode, label, x, z, height} = site.sceneTarget;
  return {
    id: site.id,
    name: site.name,
    kind: [site.district, types[site.kind], site.address, sceneLabels[mode] + ' · ' + label].join(' · '),
    x: site.x,
    z: site.z,
    lookAt: {x, z},
    view: site.view,
    focusHeight: height,
    groundRelative: true,
    fov: 62,
    portraitFovBoost: 22,
    chartName: mode === 'model' ? site.name.replace('复旦大学附属中山医院厦门医院', '复旦中山厦门医院') : undefined,
    chartOffset: [8, -12],
  };
});
