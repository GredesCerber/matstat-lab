import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../../../src/functional/statistics/summary/index.mjs';

test('quartiles use R-7 linear quantiles', () => {
  const result = summarize([7, 1, 6, 2, 5, 3, 4]);

  assert.equal(result.q1, 2.5);
  assert.equal(result.median, 4);
  assert.equal(result.q3, 5.5);
});

test('Welford moments remain accurate for a large offset and the input is not mutated', () => {
  const sample = [1e12 + 2, 1e12 - 2, 1e12 + 1, 1e12, 1e12 - 1];
  const before = sample.slice();

  const result = summarize(sample);

  assert.equal(result.mean, 1e12);
  assert.equal(result.varianceN, 2);
  assert.equal(result.varianceNMinus1, 2.5);
  assert.deepEqual(sample, before);
});

test('non-finite sample values are rejected with the offending index', () => {
  for (const value of [Number.NaN, Infinity, -Infinity]) {
    assert.throws(() => summarize([1, value, 3]), /index 1.*finite/i);
  }
});
