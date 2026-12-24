import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';

// The loader waits on real I/O, decompression and cooperative geometry jobs.
// CPU-only ticks can advance many seconds of simulated time in a few ms.
// Bound elapsed time at the nominal frame rate and fail early on a stalled queue.
export async function settleStream(stream, label, tick, {
  timeoutMs, minFrames=1, ready=()=>true,
}){
  assert(Number.isFinite(timeoutMs) && timeoutMs>0);
  const start=performance.now();
  let lastProgress=start, last='', frames=0;
  for(;;){
    tick();
    frames++;
    await sleep(2);
    const now=performance.now(), stats=stream.stats();
    const {queued,pending,attached,created,started,evicted,errors,resident,refused,checkpoints}=stats;
    const progress=[queued,pending,attached,created,started,evicted,refused,checkpoints].join('/');
    if(progress!==last){last=progress;lastProgress=now;}
    const elapsedMs=Math.round(now-start);
    if(errors || now-start>timeoutMs || now-lastProgress>4000){
      assert.fail(JSON.stringify({label,frames,elapsedMs,timeoutMs,stalledMs:Math.round(now-lastProgress),
        queued,pending,ready:stats.ready,errors,resident,attached,refused,checkpoints,providers:stats.byProvider}));
    }
    if(frames>=minFrames && !stream.busy && ready(stats))return {frames,elapsedMs,stats};
  }
}
