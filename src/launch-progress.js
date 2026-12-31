// Relative work, not elapsed time or bytes. Terrain and city requests overlap,
// so each batch contributes independently, whichever finishes first.
const world = {
  module: [6, '正在启动三维引擎'],
  renderer: [3, '正在加载厦门地形与城市资源'],
  terrainFiles: [8],
  cityFiles: [9],
  groundBytes: [6],
  buildingBytes: [6],
  roadBytes: [10],
  fields: [2, '正在处理地面高程'],
  shores: [2, '正在拼合海岸与山地'],
  terrain: [3, '正在准备天空与云层'],
  sky: [2, '正在上传地表纹理'],
  textures: [7, '正在准备城市材质'],
  assetsReady: [2, '正在构建机场与地标'],
  sites: [12, '正在准备街区与港口'],
  blocks: [2, '正在布置车站与沿海道路'],
  landmarks: [2, '正在铺设道路与桥梁'],
  streets: [5, '正在生成城市建筑'],
  skyline: [4, '正在布置海岸与植被'],
  vegetation: [2, '正在准备海陆交通'],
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
      windows: [6, '正在校准进场视角'],
    }),
    camera: [3, '正在设置飞行视角'],
    scene: [4, '正在绘制海面倒影'],
    reflection: [warm ? 8 : 15, '正在绘制第一帧'],
    ready: [warm ? 6 : 23, '加载完成'],
  };
  const total = Object.values(steps).reduce((sum, [weight]) => sum + weight, 0);
  const completed = new Map();
  let work = 0, label = '', shown = -1;
  return (name, fraction = 1) => {
    if (completed.has('ready') || !Object.hasOwn(steps, name)) return;
    const previous = completed.get(name) ?? 0;
    if (fraction <= previous) return;
    const [weight, message] = steps[name];
    work += (fraction - previous) * weight;
    completed.set(name, fraction);
    const next = message && fraction === 1 ? message : label;
    const percent = name === 'ready' ? 100 : Math.min(99, Math.round(100 * work / total));
    if (percent === shown && next === label) return;
    shown = percent;
    label = next;
    // Only these two synchronous WebGL calls have no finer-grained events.
    // Keep the next confirmed percentage (especially 100) out of reach.
    const pending = name === 'scene' ? 'reflection' : name === 'reflection' ? 'ready' : null;
    const limit = pending ? Math.min(99, Math.round(100 * (work + steps[pending][0]) / total) - 1) : percent;
    display(percent, label, limit);
  };
}

// Both animations run on the compositor. A timer on the main thread would
// freeze during the very calls we're measuring. The real milestone and
// accessible progress value are never overwritten by an estimate.
export function estimateDraw(fill, reel, start, limit) {
  const count = limit - start;
  if (count < 1 || !fill?.animate || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const rows = Array.from({length: count + 1}, (_, i) => i);
  reel.textContent = rows.map(i => (i ? '约' : '') + (start + i) + '%').join('\n');
  // Gradually slow the estimate during a cold shader compilation. Neither
  // a fast draw nor a failed draw ever waits for the animation to finish.
  const time = i => 700 * i + 145 * i * (i - 1);
  const duration = time(count);
  const animate = (element, transform) => element.animate(rows.map(i => ({
    transform: transform(i), offset: time(i) / duration, easing: 'steps(1, end)',
  })), {duration, fill: 'forwards'});
  const digits = animate(reel, i => 'translateY(' + -100 * i + '%)');
  const bar = animate(fill, i => 'scaleX(' + (start + i) / start + ')');
  const plane = animate(fill.firstElementChild, i =>
    'translate(50%, -50%) scaleX(' + start / (start + i) + ')');
  const animations = [digits, bar, plane];
  // A particularly slow renderer can outlast the estimated range. Replace
  // the stalled number with the elapsed time for this draw, in mm:ss.
  const clock = reel.nextElementSibling;
  const handoff = {delay: duration + 2000, duration: 150, fill: 'forwards'};
  animations.push(reel.animate([{opacity:1}, {opacity:0}], handoff),
    clock.animate([{opacity:0}, {opacity:1}], handoff));
  clock.querySelectorAll('i').forEach((digit, i) => {
    const base = i === 2 ? 6 : 10;
    digit.textContent = Array.from({length:base}, (_, k) => k).join('\n');
    animations.push(digit.animate([{transform:'translateY(0)'}, {transform:'translateY(-'+100*base+'%)'}],
      {duration:[6000000,600000,60000,10000][i], easing:'steps('+base+', end)', iterations:Infinity}));
  });
  return () => animations.forEach(animation => animation.cancel());
}

// Measure the large transfers before our own decompression. A browser may
// have already inflated an HTTP-encoded response: never compare decoded
// bytes with its compressed Content-Length.
export function trackTransfer(response, notify) {
  if (!notify || !response.body || !response.headers?.get) return response;
  const size = Number(response.headers.get('Content-Length'));
  if (!(size > 0) || response.headers.get('Content-Encoding') ||
      typeof TransformStream === 'undefined') return response;
  let bytes = 0;
  return new Response(response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes < size) notify(bytes / size);
      controller.enqueue(chunk);
    },
  })));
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
