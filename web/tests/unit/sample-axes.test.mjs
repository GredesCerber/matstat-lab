// #413: the variation-series panel of lecture 10 step 9 shows y-axis ticks only inside the range of the sample.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seriesTickValues } from '../../src/app/lectures/figures/sample-axes.mjs';
import { describe, LAWS } from '../../src/app/lectures/figures/sample-model.mjs';

test('whole-number ticks lie inside the sample range only', () => {
  assert.deepEqual(seriesTickValues(-0.4, 3.2), [0, 1, 2, 3]);
  assert.deepEqual(seriesTickValues(-2.6, 2.4), [-2, -1, 0, 1, 2]);
  assert.deepEqual(seriesTickValues(1, 4), [1, 2, 3, 4]);
});

test('a narrow sample with no two whole numbers inside it is labelled by its extreme values', () => {
  assert.deepEqual(seriesTickValues(0.12, 0.61), [0.12, 0.61]);
});

test('degenerate input gives no ticks instead of ticks outside the data', () => {
  assert.deepEqual(seriesTickValues(NaN, 3), []);
  assert.deepEqual(seriesTickValues(3, 1), []);
});

test('for real samples of every law, no tick lies below the smallest or above the largest observation', () => {
  for (const law of Object.keys(LAWS).map(Number))
    for (const n of [10, 40, 100])
      for (const seed of [1010, 7, 99]) {
        const d = describe({ law, n, bins: 0, seed });
        const ticks = seriesTickValues(d.min, d.max);
        assert.ok(ticks.length >= 1, `law ${law}, n ${n}, seed ${seed}: at least one tick`);
        for (const v of ticks) assert.ok(v >= d.min && v <= d.max, `law ${law}, n ${n}, seed ${seed}: tick ${v} in [${d.min}, ${d.max}]`);
      }
});
