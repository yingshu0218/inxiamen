const gardenViews = {
  'island-park-location-rongyu': {
    kind: '开禾路与担水巷口 · 古榕与街角广场',
    x: -5621, z: 2017, focusHeight: 16,
    view: { x: -5590, y: 58, z: 2042 }, portraitView: { x: -5584, y: 77, z: 2044 },
    fov: 47, portraitFovBoost: 25,
  },
  'island-park-location-shitoupi': {
    kind: '塘边 · 火炬园站旁登山入口、疏林草坡和花岗岩',
    x: -1301, z: -3709, focusHeight: 44,
    view: { x: -1120, y: 237, z: -3880 }, portraitView: { x: -1112, y: 316, z: -3895 },
    fov: 52, portraitFovBoost: 23,
  },
  'island-park-location-gaolin': {
    kind: '五通居住区西侧 · 地铁停车场上盖园路与活动坪',
    x: 6100, z: -3285, focusHeight: 19,
    view: { x: 6270, y: 233, z: -3125 }, portraitView: { x: 6280, y: 315, z: -3115 },
    fov: 52, portraitFovBoost: 25,
  },
};

export function cityGardenView(view) {
  const update = gardenViews[view.id];
  return update ? { ...view, ...update, groundRelative: false } : view;
}

export const cityGardenCloseViews = [
  {
    id: 'island-park-rongyu-banyan', name: '榕屿园 · 古榕树下',
    kind: '担水巷街角铺地、圆座与台阶绿地',
    x: -5620, z: 2017, focusHeight: 16.8,
    view: { x: -5607, y: 29, z: 2036 }, portraitView: { x: -5600, y: 40, z: 2043 },
    fov: 57, portraitFovBoost: 25,
  },
  {
    id: 'island-park-shitoupi-entry', name: '石头皮山公园 · 登山入口',
    kind: '从疏林草坡侧回望火炬园站一号口旁的入口和石阶',
    x: -1199, z: -3751, focusHeight: 44.8,
    view: { x: -1237.874, y: 58.8, z: -3709.313 },
    portraitFocus: { x: -1193.5, y: 44.8, z: -3743.5 },
    fov: 48, portraitFovBoost: 24,
  },
  {
    id: 'island-park-gaolin-entry', name: '高林公园 · 东口园路',
    kind: '从五通居住区一侧进入上盖环路',
    x: 6138, z: -3309, focusHeight: 17.5,
    view: { x: 6188, y: 48, z: -3286 }, portraitView: { x: 6203, y: 60, z: -3279 },
    fov: 52, portraitFovBoost: 24,
  },
];
