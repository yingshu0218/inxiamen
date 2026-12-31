// Relative work, not elapsed time or bytes. Terrain and city requests overlap,
// so each batch contributes independently, whichever finishes first.
const world = {
  module: [9, '正在启动三维引擎'],
  renderer: [3, '正在加载厦门地形与城市资源'],
  terrainFiles: [20],
  cityFiles: [18],
  terrain: [6, '正在准备天空与云层'],
  sky: [3, '正在加载城市模型'],
  assetsReady: [2, '正在构建机场与地标'],
  sites: [14, '正在准备街区与港口'],
  landmarks: [4, '正在铺设道路与桥梁'],
  streets: [5, '正在生成城市建筑'],
  skyline: [4, '正在布置海岸与植被'],
  vegetation: [5, '正在准备海陆交通'],
  transit: [3, '正在准备飞行视角'],
  world: [2],
};

export function createLaunchProgress({ warm, airliner }, display) {
  const steps = {
    lobby: [3, warm ? '正在准备飞行视角' : '正在加载飞行引擎'],
    ...(!warm && world),
    ...(airliner && {
      approach: [1, '正在加载波音 787 与进场地形'],
      approachFiles: [16, '正在准备客机与涂装'],
    }),
    camera: [3, '正在绘制第一帧'],
    ready: [10, '加载完成'],
  };
  const total = Object.values(steps).reduce((sum, [weight]) => sum + weight, 0);
  const completed = new Map();
  let work = 0, label = '';
  return (name, fraction = 1) => {
    if (completed.has('ready') || !Object.hasOwn(steps, name)) return;
    const previous = completed.get(name) ?? 0;
    if (fraction <= previous) return;
    const [weight, message] = steps[name];
    work += (fraction - previous) * weight;
    completed.set(name, fraction);
    if (message && fraction === 1) label = message;
    display(name === 'ready' ? 100 : Math.min(99, Math.round(100 * work / total)), label);
  };
}

// Keep Promise.all ordering, parallelism and failure semantics for the loaders.
export function loadBatch(tasks, onProgress) {
  if (!onProgress) return Promise.all(tasks);
  let done = 0;
  return Promise.all(tasks.map(async task => {
    const result = await task;
    onProgress(++done / tasks.length);
    return result;
  }));
}

// Allow the browser to paint the new phase before a long synchronous build.
export function paintProgress() {
  if (document.hidden) return;
  return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
}
