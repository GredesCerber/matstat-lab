import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawSample } from '../../src/app/kernels/lecture-sampling-goodness-of-fit/kernel.mjs';
import { replaySample, encodeDescriptor, decodeDescriptor, sampleEstimates, sampleInterval, sampleTest } from '../../src/app/stations/carried-sample.mjs';

const descriptor = { seed: 42, n: 10, law: 1, digits: 2, view: 0 };

test('replay reproduces the exact seeded source sample, including displayed rounding', () => {
  const expected = [1.08, 1.75, 1.34, 0.76, 0.37, -0.23, 0.02, 0.91, 2.11, 1.56];
  assert.deepEqual(replaySample(descriptor), expected);
  assert.deepEqual(replaySample(descriptor), replaySample({ ...descriptor }));
  assert.notDeepEqual(replaySample({ ...descriptor, seed: 43 }), expected);
});

test('source view 2 draws the unrounded random sample even when digits is set', () => {
  assert.deepEqual(replaySample({ ...descriptor, view: 2 }), drawSample(1, 10, 42));
});

test('a URL descriptor round-trips and carries no raw sample values', () => {
  const encoded = encodeDescriptor(descriptor);
  assert.equal(typeof encoded, 'string');
  const decoded = decodeDescriptor(encoded);
  assert.deepEqual(decoded, descriptor);
  assert.deepEqual(replaySample(decoded), replaySample(descriptor));
  assert.ok(!encoded.includes('1.08,1.75'));
});

test('invalid and out-of-range descriptors cannot be replayed as a valid sample', () => {
  const bad = [
    { seed: -1 }, { seed: 2 ** 32 }, { seed: 0.5 },
    { n: 9 }, { n: 1001 }, { n: 10.5 },
    { law: -1 }, { law: 4 }, { digits: 4 }, { digits: -1 },
    { view: 3 }, { law: 3, custom: 'not a distribution' },
  ];
  for (const patch of bad) {
    assert.throws(() => replaySample({ ...descriptor, ...patch }));
  }
});

test('typed custom law survives the descriptor and replay', () => {
  const typed = { ...descriptor, law: 3, custom: '0 1 | 0.2 0.8' };
  const restored = decodeDescriptor(encodeDescriptor(typed));
  assert.deepEqual(restored, typed);
  const values = replaySample(restored);
  assert.equal(values.length, 10);
  assert.ok(values.every((v) => v === 0 || v === 1));
  assert.deepEqual(values, replaySample(typed));
});


test('estimates and Student interval use the carried observations', () => {
  const estimates = sampleEstimates([1, 2, 3]);
  assert.equal(estimates.n, 3);
  assert.equal(estimates.mean, 2);
  assert.equal(estimates.median, 2);
  assert.ok(Math.abs(estimates.varianceN - 2 / 3) < 1e-12);
  assert.ok(Math.abs(estimates.varianceN1 - 1) < 1e-12);
  const interval = sampleInterval([1, 2, 3], 0.95);
  assert.equal(interval.df, 2);
  assert.ok(Math.abs(interval.lower - (-0.4841377)) < 1e-4);
  assert.ok(Math.abs(interval.upper - 4.4841377) < 1e-4);
});

test('known-sigma hypothesis statistic uses the carried mean and sample size', () => {
  const result = sampleTest([1, 2, 3], { a0: 1, alpha: 0.05, tail: 0, sigma: 1 });
  assert.equal(result.xbar, 2);
  assert.ok(Math.abs(result.stat - Math.sqrt(3)) < 1e-10);
});

test('constant observations produce a point interval and no undefined Student statistic', () => {
  const interval = sampleInterval([2, 2, 2], 0.95);
  assert.equal(interval.lower, 2);
  assert.equal(interval.upper, 2);
  assert.equal(sampleTest([2, 2, 2], { a0: 2, alpha: 0.05, tail: 0, sigma: null }), null);
});
