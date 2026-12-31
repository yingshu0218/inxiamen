import assert from 'node:assert/strict';
import { createLaunchProgress, loadBatch } from '../src/launch-progress.js';

// The final resource can be from either group. The first usable frame, not
// download completion, is the finish line even if the world is already cached.
for (const warm of [false, true]) {
  for (const airliner of [false, true]) {
    const seen = [];
    const progress = createLaunchProgress({ warm, airliner }, (value, label) => {
      assert.ok(Number.isInteger(value) && value >= (seen.at(-1)?.value ?? 0) && value <= 100);
      assert.ok(label);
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
      if (airliner) progress('cityFiles');
      progress('terrainFiles');
      progress('terrain');
      progress('sky');
      if (!airliner) progress('cityFiles');
      for (const name of ['assetsReady', 'linkQueued', 'sites', 'landmarks', 'streets',
        'skyline', 'vegetation', 'transit', 'world']) progress(name);
    }
    if (airliner) {
      progress('approach');
      progress('approachFiles', .5);
      progress('approachFiles');
    }
    progress('camera');
    assert.ok(seen.every(item => item.value < 100));
    assert.equal(seen.some(item => item.label.includes('787')), airliner);
    assert.equal(seen.some(item => item.label.includes('城市资源')), !warm);
    progress('ready');
    progress('ready');
    progress('cityFiles');
    assert.deepEqual(seen.filter(item => item.value === 100), [{ value: 100, label: '加载完成' }]);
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
