import { Vector3 } from 'three';
import { viewDistanceBands } from './distance.js';

const MiB = 1024 * 1024;
const forward = new Vector3();
const abortError = () => new DOMException('View changed', 'AbortError');

export function geometryUsage(root) {
  const arrays = new Set();
  let triangles = 0;
  root.traverse(node => {
    const g = node.geometry;
    if (!g) return;
    if (g.index) arrays.add(g.index.array);
    for (const a of Object.values(g.attributes)) arrays.add((a.data ?? a).array);
    if (node.instanceMatrix) arrays.add(node.instanceMatrix.array);
    if (node.instanceColor) arrays.add(node.instanceColor.array);
    if (node.isMesh) {
      const instances = node.isInstancedMesh ? node.count :
        g.isInstancedBufferGeometry && Number.isFinite(g.instanceCount) ? g.instanceCount : 1;
      triangles += (g.index?.count ?? g.attributes.position.count) / 3 * instances;
    }
  });
  let bytes = 0;
  for (const a of arrays) bytes += a.byteLength;
  return { triangles, bytes };
}

function release(asset) {
  asset.group.removeFromParent();
  if (asset.dispose) return asset.dispose();
  const geometries = new Set();
  asset.group.traverse(node => {
    if (node.geometry) geometries.add(node.geometry);
    if (node.isInstancedMesh) node.dispose();
  });
  for (const g of geometries) g.dispose();
}

// A loaded near/mid group owns its geometry. Far geometry, shared materials, terrain,
// collision and traffic belong to the provider and survive every view transition.
export function createSpatialStream(parent, providers, { mobile = false } = {}) {
  const residentLimit = mobile ? 48 : 96;
  const bytesLimit = (mobile ? 48 : 96) * MiB;
  const warmLimit = (mobile ? 6 : 14) * MiB;
  const warmBlockLimit = mobile ? 8 : 18;
  const frameBudget = mobile ? 2 : 3;
  const rows = providers.flatMap(provider => provider.tiles.map(tile => ({
    provider, tile, active: null, desired: 'far', score: Infinity, retryAt: 0,
  })));
  const cache = new Map(), pending = new Map(), ready = [];
  const tasks = [];
  let queue = [], dead = false, frame = 0, nextRefresh = 0, pos, heading, projection;
  let velocityX = 0, velocityZ = 0, bytes = 0, triangles = 0, warmBytes = 0;
  let bands = viewDistanceBands(), generation = 0, clock = 0, warmBlocks = 0, freesLeft = 0;
  const counts = { started: 0, attached: 0, created: 0, aborted: 0, stale: 0, hits: 0, evicted: 0, errors: 0,
    peakBytes: 0, peakTriangles: 0, peakBlocks: 0, peakWithReadyBytes: 0, maxAttachMs: 0, maxBuilderSliceMs: 0, refused: 0 };
  const costs={plan:0,release:0,install:0,flush:0}, transitions={retargets:0,retained:0,retainedBytes:0};
  let checkRetained=false,lastProgress=0;
  counts.overdueSteps=0;
  counts.checkpoints=0;
  const cacheKey = (r, level) => r.provider.id + '/' + r.tile.id + '/' + level;
  function discard(item) {
    cache.delete(item.key);
    if (!item.active) { warmBytes -= item.bytes; warmBlocks--; }
    bytes -= item.bytes; triangles -= item.triangles;
    const start=performance.now();
    release(item.asset); counts.evicted++;
    costs.release=Math.max(costs.release,performance.now()-start);
  }
  function trim(extraBytes = 0, extraCount = 0) {
    for (const entry of cache.values()) {
      if (entry.active) continue;
      if (clock-entry.lastUsed < 6 && warmBlocks<=warmBlockLimit && warmBytes<=warmLimit &&
          bytes+extraBytes<=bytesLimit && cache.size+extraCount<=residentLimit) break;
      if(freesLeft<=0)break;
      discard(entry);freesLeft--;
    }
  }
  function deactivate(row) {
    const old = row.active;
    if (!old) return;
    old.asset.group.removeFromParent();
    old.active = false; old.lastUsed = clock; warmBytes += old.bytes; warmBlocks++; row.active = null;
    // LRU order for warm blocks, oldest first.
    cache.delete(old.key); cache.set(old.key, old);
    row.provider.setLevel?.(row.tile, 'far');
  }
  function abort(row) {
    const job = pending.get(row);
    if (!job || job.controller.signal.aborted) return;
    job.controller.abort(); counts.aborted++;
  }
  function plan(p, dx, dz, ground) {
    const fast = Math.hypot(velocityX, velocityZ);
    const lead = Math.min(1.35, 600 / Math.max(1, fast));
    for (const row of rows) {
      const t = row.tile, [x0,z0,x1,z1] = t.bounds;
      const distance = (x,z) => Math.hypot(Math.max(x0-x,0,x-x1), Math.max(z0-z,0,z-z1));
      const horizontal = distance(p.x,p.z);
      const altitude = Math.max(0, p.y - (t.maxY ?? ground + 55));
      row.distance=Math.hypot(horizontal,altitude);
      const d = Math.hypot(Math.min(horizontal, distance(p.x+velocityX*lead,p.z+velocityZ*lead) + 80), altitude);
      const cx = (x0+x1)/2-p.x, cz = (z0+z1)/2-p.z;
      const facing = (cx*dx+cz*dz)/Math.max(1,Math.hypot(cx,cz));
      const bias = facing < -.15 && horizontal > 900 ? 1.32 : 1;
      const near = bands.near * (row.desired === 'near' ? 1.22 : 1);
      const mid = bands.mid * (row.desired !== 'far' ? 1.15 : 1);
      const level = t.near && d*bias < near ? 'near' : t.mid && d*bias < mid ? 'mid' : 'far';
      row.score = (d + .055*Math.hypot(cx,cz)) * bias - 100*facing;
      if (row.desired !== level) row.retryAt = 0;
      row.desired = level;
    }
    const wanted = rows.filter(r => r.desired !== 'far').sort((a,b) => a.score-b.score);
    for (const r of wanted.slice(residentLimit)) r.desired = 'far';
    for (const r of rows) {
      if (r.desired === 'far') deactivate(r);
      if (pending.get(r)?.level !== r.desired) abort(r);
    }
    if(checkRetained){
      transitions.retained=transitions.retainedBytes=0;
      for(const row of rows)if(row.active && row.active.level===row.desired){
        transitions.retained++;transitions.retainedBytes+=row.active.bytes;
      }
      checkRetained=false;
    }
    trim();
    queue = wanted.slice(0,residentLimit).filter(r => r.desired !== r.active?.level);
  }
  function attach(row, item) {
    if (row.active === item) return;
    deactivate(row);
    if (!item.active) { warmBytes -= item.bytes; warmBlocks--; }
    item.active = true; row.active = item;
    parent.add(item.asset.group);
    row.provider.setLevel?.(row.tile,item.level);
    counts.attached++;
  }
  function start(row) {
    const controller = new AbortController(), level = row.desired;
    const job = { row, level, controller };
    pending.set(row,job); counts.started++;
    // Cooperative builders resume on a later render frame, within the same budget as uploads.
    let sliceStart;
    function finishSlice() {
      const ms=sliceStart===undefined?0:performance.now()-sliceStart;
      if(ms>counts.maxBuilderSliceMs){
        counts.maxBuilderSliceMs=ms;
        counts.longestBuilder=cacheKey(row,level);
      }
      sliceStart=undefined;
    }
    const checkpoint = async () => {
      await new Promise((resolve,reject) => {
        finishSlice();
        if (controller.signal.aborted) reject(abortError());
        else tasks.push({ signal:controller.signal, resolve, reject });
      });
      controller.signal.throwIfAborted();
      sliceStart=performance.now();
    };
    // Providers call this before awaiting a network or decompression task.
    // Time waiting for bytes must not be attributed to synchronous geometry.
    checkpoint.suspend=finishSlice;
    Promise.resolve().then(() => {
      controller.signal.throwIfAborted();
      return row.provider.load(row.tile,level,{signal:controller.signal,checkpoint});
    }).then(asset => {
      finishSlice();
      if (dead || controller.signal.aborted || row.desired !== level) { release(asset); counts.stale++; }
      else {
        const usage=geometryUsage(asset.group);
        ready.push({row,level,asset,usage}); counts.created++;
        counts.peakWithReadyBytes=Math.max(counts.peakWithReadyBytes,bytes+ready.reduce((n,job)=>n+job.usage.bytes,0));
      }
    }).catch(error => {
      if (controller.signal.aborted || error.name === 'AbortError') return;
      counts.errors++; row.retryAt = performance.now()+4000;
      console.warn('城市分块读取失败', row.provider.id, row.tile.id, error);
    }).finally(() => { if (pending.get(row) === job) pending.delete(row); if(controller.signal.aborted)nextRefresh=0; });
  }
  function update(dt, camera, viewer, heightPx = 900, ground = 0) {
    if (dead) return;
    const from = performance.now();
    // Each release can trigger driver work. Drain old views incrementally,
    // with an upper bound even when many adjacent tiles go cold together.
    freesLeft=1;
    frame++; clock += Math.max(dt,1/120);
    const p = camera?.position ?? viewer;
    if (!p) return;
    if (camera?.getWorldDirection) camera.getWorldDirection(forward);
    else forward.set(0,-1,0);
    const fov = camera?.getEffectiveFOV?.() ?? camera?.fov ?? 55;
    const moved = pos ? Math.hypot(p.x-pos.x,p.y-pos.y,p.z-pos.z) : Infinity;
    const jump = moved > 1400;
    if (jump) { velocityX=velocityZ=0; generation++; }
    else if (pos && dt>0) {
      velocityX = .70*velocityX+.30*(p.x-pos.x)/dt;
      velocityZ = .70*velocityZ+.30*(p.z-pos.z)/dt;
    }
    const projected = fov+'/'+heightPx;
    if (jump || clock >= nextRefresh || !heading || Math.abs(forward.x-heading.x)+Math.abs(forward.z-heading.z)>.30 || projected!==projection) {
      bands = viewDistanceBands(fov,heightPx); projection=projected;
      const started=performance.now();
      plan(p,forward.x,forward.z,ground);
      costs.plan=Math.max(costs.plan,performance.now()-started);
      heading={x:forward.x,z:forward.z}; nextRefresh=clock+.18;
    }
    pos={x:p.x,y:p.y,z:p.z};
    trim();
    // Planning, eviction or a driver stall can consume the whole update
    // budget for many consecutive frames. Let one queued operation through
    // after 120 ms without progress, preserving both the two-job limit and
    // the per-frame cap on uploads. Canceled jobs never receive this slot.
    let overdue=from-lastProgress>=120;
    const within=()=>performance.now()-from<frameBudget || overdue;
    function progress(){
      lastProgress=performance.now();
      if(overdue && lastProgress-from>=frameBudget)counts.overdueSteps++;
      overdue=false;
    }
    // One new heavy renderable per frame; discard obsolete fetches even when they complete out of order.
    while (ready.length && within()) {
      const {row,level,asset,usage} = ready.shift();
      if (row.desired !== level) { release(asset); counts.stale++; continue; }
      trim(usage.bytes,1);
      const replacing=row.active?.bytes??0;
      const exceedsCount=cache.size+(row.active?0:1)>residentLimit;
      if (warmBlocks && (exceedsCount || bytes+usage.bytes-replacing>bytesLimit)) {
        ready.unshift({row,level,asset,usage});break;
      }
      let shortage=bytes+usage.bytes-replacing-bytesLimit;
      if (shortage>0 && usage.bytes<=bytesLimit) {
        const lower=[...cache.values()].filter(i=>i.active && i.row!==row && i.row.score>row.score)
          .sort((a,b)=>b.row.score-a.row.score);
        if(lower.reduce((total,i)=>total+i.bytes,0)>=shortage) {
          for(const old of lower) {
            deactivate(old.row);
            old.row.retryAt=performance.now()+4000;
            discard(old); shortage-=old.bytes;
            if(shortage<=0)break;
          }
        }
      }
      if(shortage>0 || usage.bytes>bytesLimit) {
        release(asset); counts.refused++; row.retryAt=performance.now()+4000; continue;
      }
      progress();
      const old=row.active;
      const installed=performance.now();
      deactivate(row);
      if(old && (cache.size>=residentLimit || bytes+usage.bytes>bytesLimit))discard(old);
      trim(usage.bytes,1);
      const key=cacheKey(row,level);
      const item={row,key,level,asset,...usage,active:false};
      cache.set(key,item); bytes+=usage.bytes; triangles+=usage.triangles; warmBytes+=usage.bytes; warmBlocks++;
      attach(row,item); trim();
      costs.install=Math.max(costs.install,performance.now()-installed);
      counts.peakBytes=Math.max(counts.peakBytes,bytes);
      counts.peakBlocks=Math.max(counts.peakBlocks,cache.size);
      counts.peakTriangles=Math.max(counts.peakTriangles,triangles);
      break;
    }
    while(tasks.length && within()){
      const task=tasks.shift();
      if(task.signal.aborted)task.reject(abortError()); else {progress();counts.checkpoints++;task.resolve();break;}
    }
    while(queue.length && within() && pending.size+ready.length < 2){
      const row=queue.shift();
      if(row.desired==='far' || row.active?.level===row.desired || pending.has(row) ||
         ready.some(e=>e.row===row) || row.retryAt>performance.now()) continue;
      progress();
      const item=cache.get(cacheKey(row,row.desired));
      if(item){attach(row,item);counts.hits++;break;}
      else { start(row);break; }
    }
    const flush=performance.now();
    for(const p of providers)p.flush?.();
    costs.flush=Math.max(costs.flush,performance.now()-flush);
    counts.maxAttachMs=Math.max(counts.maxAttachMs,performance.now()-from);
  }
  function retarget(){
    // Force the next frame to plan at the new pose, without extrapolating
    // the camera cut as velocity or discarding overlapping near/mid cells.
    pos=heading=null; nextRefresh=0; queue=[];
    velocityX=velocityZ=0;
    transitions.retargets++;checkRetained=true;
  }
  function reset() {
    checkRetained=false;lastProgress=0;
    for(const row of rows){row.desired='far';deactivate(row);abort(row);}
    for(const item of cache.values())discard(item);
    for(const job of ready.splice(0))release(job.asset);
    for(const task of tasks.splice(0))task.reject(abortError());
    for(const p of providers)p.flush?.();
    pos=heading=null; nextRefresh=0; queue=[];
  }
  return { update,reset,retarget,
    get busy(){return queue.length>0 || pending.size>0 || ready.length>0 || warmBlocks>warmBlockLimit || warmBytes>warmLimit;},
    stats() {
      const levels={near:0,mid:0,far:0},byProvider={},reach={near:0,mid:0};
      for(const r of rows){
        levels[r.active?.level??'far']++;
        const data=byProvider[r.provider.id]??={tiles:0,active:0,near:0,mid:0};
        data.tiles++;
        if(r.active){
          data.active++;data[r.active.level]++;
          reach[r.active.level]=Math.max(reach[r.active.level],Math.round(r.distance));
        }
      }
      for(const p of providers)if(p.baseStats)byProvider[p.id].base=p.baseStats();
      return {frame,generation,bands,levels,reach,byProvider,pending:pending.size,ready:ready.length,readyBytes:ready.reduce((n,job)=>n+job.usage.bytes,0),queued:queue.length,
        resident:cache.size,bytes,triangles,warmBytes,warmBlocks,bytesLimit,residentLimit,frameBudget,...counts,streamCosts:{...costs},transitions:{...transitions}};
    },
    dispose(){dead=true;reset();for(const p of providers)p.dispose?.();},
  };
}
