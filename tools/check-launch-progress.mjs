import assert from 'node:assert/strict';
import { createLaunchProgress, animateProgress, loadBatch, trackTransfer } from '../src/launch-progress.js';

// The final resource can be from either group. The first usable frame, not
// download completion, is the finish line even if the world is already cached.
for (const warm of [false, true]) {
  for (const airliner of [false, true]) {
    const seen = [];
    const estimates = [];
    const progress = createLaunchProgress({ warm, airliner }, (value, label, limit) => {
      assert.ok(Number.isInteger(value) && value >= (seen.at(-1)?.value ?? 0) && value <= 100);
      assert.ok(label);
      if (limit > value) estimates.push({value, limit, label});
      seen.push({ value, label });
    });
    progress('lobby');
    if (!warm) {
      progress('module');
      progress('renderer');
      progress('cityFiles', .5);
      const count = seen.length;
      progress('cityFiles', .25);
      progress('renderer');
      assert.equal(seen.length, count);
      progress('groundBytes', .5);
      progress('buildingBytes');
      progress('roadBytes', .125);
      progress('groundBytes');
      progress('roadBytes');
      if (airliner) progress('cityFiles');
      progress('terrainFiles');
      progress('fields');
      progress('shores');
      progress('terrain');
      progress('sky');
      for (let i=1; i<=10; i++) progress('textures', i/10);
      if (!airliner) progress('cityFiles');
      for (const name of ['assetsReady', 'linkQueued', 'sites', 'blocks', 'landmarks', 'streets',
        'skyline', 'vegetation', 'transit', 'world']) progress(name);
    }
    if (airliner) {
      progress('approach');
      progress('approachFiles', .5);
      progress('approachFiles');
    }
    progress('camera');
    if (airliner) progress('windows');
    progress('scene');
    progress('reflection');
    assert.ok(seen.at(-1).value >= 75);
    assert.ok(seen.every(item => item.value < 100));
    assert.equal(seen.some(item => item.label.includes('787')), airliner);
    assert.equal(seen.some(item => item.label.includes('城市资源')), !warm);
    progress('ready');
    progress('ready');
    progress('cityFiles');
    assert.deepEqual(seen.filter(item => item.value === 100), [{ value: 100, label: '加载完成' }]);
    assert.deepEqual(estimates.map(e => e.label), ['正在绘制海面倒影', '正在绘制第一帧']);
    assert.equal(estimates[0].limit, estimates[1].value - 1);
    assert.equal(estimates[1].limit, 99);
    for (const {value, limit} of estimates) {
      const animations = [];
      function animate(frames, options) {
        const record = {frames, options, cancelled:false};
        animations.push(record);
        return {cancel(){record.cancelled=true;}};
      }
      const clock = {animate, firstElementChild:{}, querySelectorAll:() => Array.from({length:4}, () => ({animate}))};
      const fill = {animate, firstElementChild:{animate}}, reel = {animate, nextElementSibling:clock};
      globalThis.matchMedia = () => ({matches:false});
      assert.equal(animateProgress(fill, reel, value, limit), undefined);
      assert.equal(animations.length, 0);
      globalThis.matchMedia = () => ({matches:true});
      assert.equal(animateProgress(fill, reel, 100, 100), undefined);
      const resume = animateProgress(fill, reel, 8, 8);
      assert.equal(reel.textContent,'8%');
      assert.equal(clock.firstElementChild.textContent,'等待');
      assert.equal(animations.length,6);
      assert.ok(animations.every(a => a.options.delay === 5000));
      resume();
      assert.ok(animations.every(a => a.cancelled));
      animations.length = 0;
      const stop = animateProgress(fill, reel, value, limit);
      assert.equal(clock.firstElementChild.textContent,'绘制');
      delete globalThis.matchMedia;
      const [digits, bar, fade, reveal, ...wheels] = animations;
      const rows = reel.textContent.split('\n');
      assert.equal(rows.length, limit-value+1);
      const count = limit - value;
      assert.deepEqual(bar.options, digits.options);
      assert.equal(bar.options.easing, 'steps('+count+', end)');
      assert.equal(digits.frames[1].transform, 'translateY('+(-100*count)+'%)');
      assert.equal(bar.frames[1].transform, 'translateX('+100*count/value+'%)');
      assert.deepEqual(fade.options, reveal.options);
      assert.equal(reveal.options.delay, digits.options.duration + 2000);
      assert.deepEqual(wheels.map(a => a.options.duration), [6000000,600000,60000,10000]);
      for (const {options} of wheels) {
        assert.equal(options.delay, reveal.options.delay);
        assert.ok(Math.abs(options.iterationStart * options.duration - options.delay)<1e-6);
      }
      rows.forEach((text,i) => assert.equal(text, (i?'约':'')+(value+i)+'%'));
      stop();
      assert.ok(animations.every(a=>a.cancelled));
    }
    console.log({ warm, airliner, values: seen.map(item => item.value) });
  }
}

const first = Promise.withResolvers(), second = Promise.withResolvers();
const fractions = [];
const result = loadBatch([first.promise, second.promise], value => fractions.push(value));
second.resolve('skyline');
await second.promise;
assert.deepEqual(fractions, [.5]);
first.resolve('terrain');
assert.deepEqual(await result, ['terrain', 'skyline']);
assert.deepEqual(fractions, [.5, 1]);
const failure = new Error('missing terrain');
await assert.rejects(loadBatch([Promise.reject(failure)], () => assert.fail('failed item counted')), failure);

// A proxy may supply a compressed length with an already inflated body.
for (const headers of [{}, {'Content-Length': '4'}, {'Content-Length':'4', 'Content-Encoding':'gzip'}]) {
  const received = [];
  const response = new Response(new ReadableStream({
    start(writer) {
      writer.enqueue(Uint8Array.of(1));
      writer.enqueue(Uint8Array.of(2,3));
      writer.enqueue(Uint8Array.of(4));
      writer.close();
    },
  }), {headers});
  const stream = trackTransfer(response, value => received.push(value));
  assert.deepEqual(new Uint8Array(await stream.arrayBuffer()), Uint8Array.of(1,2,3,4));
  assert.deepEqual(received, Object.keys(headers).length === 1 ? [.25, .75] : []);
}
