import assert from 'node:assert/strict';
import test from 'node:test';
import { create } from '../../../src/functional/statistics/distributions.mjs';
import { kolmogorovDistance, kolmogorovRun } from '../../../src/functional/statistics/kolmogorov/index.mjs';

const close = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

/** Brute force: ECDF and CDF on a fine grid plus a tiny step to the left of every sample point. */
function bruteForce(sample, dist, lo, hi, step) {
  const ecdf = (x) => sample.filter((v) => v <= x).length / sample.length;
  let d = 0;
  for (let x = lo; x <= hi; x += step) d = Math.max(d, Math.abs(ecdf(x) - dist.cdf(x)));
  return d;
}

test('continuous: upper side of a jump is the maximum', () => {
  const u = create('uniform', { a: 0, b: 1 });
  const r = kolmogorovDistance([0.1, 0.4, 0.7], u);
  // At 0.1: Fn(0.1)=1/3 vs 0.1 -> 0.2333; at 0.4: 2/3-0.4=0.2667; at 0.7: 1-0.7=0.3 (above, right).
  close(r.d, 0.3);
  assert.equal(r.at, 0.7);
  assert.equal(r.side, 'above');
  assert.equal(r.limit, 'right');
  assert.equal(r.status, 'ok');
  assert.ok(Object.isFrozen(r));
});

test('continuous: lower side of a jump is the maximum', () => {
  const u = create('uniform', { a: 0, b: 1 });
  const r = kolmogorovDistance([0.9, 0.95, 0.99], u);
  // Left limit at 0.9: Fn(0.9-)=0, F=0.9 -> 0.9.
  close(r.d, 0.9);
  assert.equal(r.at, 0.9);
  assert.equal(r.side, 'below');
  assert.equal(r.limit, 'left');
  close(r.dMinus, 0.9);
});

test('continuous: ties jump by count / n', () => {
  const u = create('uniform', { a: 0, b: 1 });
  const r = kolmogorovDistance([0.5, 0.5, 0.5, 0.5], u);
  close(r.d, 0.5);
  assert.equal(r.at, 0.5);
  const unsorted = kolmogorovDistance([0.7, 0.1, 0.4, 0.1], u);
  const sorted = kolmogorovDistance([0.1, 0.1, 0.4, 0.7], u);
  assert.deepEqual(unsorted, sorted);
});

test('empty sample returns a named reason and invalid values are rejected', () => {
  const r = kolmogorovDistance([], create('normal', { mu: 0, sigma: 1 }));
  assert.equal(r.status, 'empty');
  assert.equal(r.d, null);
  assert.equal(typeof r.undefinedReasons.d, 'string');
  for (const v of [NaN, Infinity]) assert.throws(() => kolmogorovDistance([1, v], create('normal', { mu: 0, sigma: 1 })), /index 1.*finite/i);
});

test('does not mutate the input', () => {
  const s = [3, 1, 2];
  kolmogorovDistance(s, create('normal', { mu: 2, sigma: 1 }));
  assert.deepEqual(s, [3, 1, 2]);
});

test('continuous result matches a dense two-sided brute force', () => {
  for (const [family, params] of [['normal', { mu: 0, sigma: 1 }], ['exponential', { rate: 1 }], ['uniform', { a: 0, b: 1 }]]) {
    const dist = create(family, params);
    const sample = Array.from(dist.sampleMany(11, 40));
    const r = kolmogorovDistance(sample, dist);
    const lo = Math.min(...sample) - 1;
    const hi = Math.max(...sample) + 1;
    const brute = bruteForce(sample, dist, lo, hi, 1e-3);
    assert.ok(r.d >= brute - 1e-12, `${family}: exact D ${r.d} below grid ${brute}`);
    assert.ok(r.d - brute < 0.02, `${family}: grid ${brute} too far from ${r.d}`);
    // Approach every jump from both sides explicitly.
    let sup = 0;
    for (const x of sample) {
      const left = sample.filter((v) => v < x).length / sample.length;
      const right = sample.filter((v) => v <= x).length / sample.length;
      sup = Math.max(sup, Math.abs(left - dist.cdf(x)), Math.abs(right - dist.cdf(x)));
    }
    close(r.d, sup);
  }
});

test('discrete: matches a fine-grid brute force and is attained at a support point', () => {
  const cases = [['binomial', { n: 10, p: 0.3 }], ['poisson', { rate: 4 }], ['bernoulli', { p: 0.4 }]];
  for (const [family, params] of cases) {
    const dist = create(family, params);
    const sample = Array.from(dist.sampleMany(5, 60));
    const r = kolmogorovDistance(sample, dist);
    const hi = Math.max(...sample) + 2;
    const brute = bruteForce(sample, dist, -2, hi, 1e-3);
    close(r.d, brute);
    assert.ok(Number.isInteger(r.at), `${family}: at ${r.at} is a support point`);
    assert.ok(r.at >= dist.support.lower && r.at <= dist.support.upper);
  }
});

test('discrete: a support point missing from the sample is still checked', () => {
  const dist = create('binomial', { n: 5, p: 0.5 });
  // All draws at 0 and 5; the biggest gap is at the unsampled middle values.
  const sample = [0, 0, 5, 5];
  const r = kolmogorovDistance(sample, dist);
  close(r.d, bruteForce(sample, dist, -1, 6, 1e-3));
  assert.ok(Number.isInteger(r.at));
});

test('criterion: Exp(1), seed 7, n 20 versus n 2000 stored in the run summary', () => {
  const run = kolmogorovRun({ family: 'exponential', params: { rate: 1 }, seed: 7, sizes: [20, 2000] });
  assert.equal(run.seed, 7);
  assert.deepEqual(run.runs.map((x) => x.n), [20, 2000]);
  const [small, large] = run.runs;
  assert.ok(large.d < small.d, `${large.d} < ${small.d}`);
  assert.ok(Object.isFrozen(run) && Object.isFrozen(run.runs));
  const dist = create('exponential', { rate: 1 });
  close(small.d, kolmogorovDistance(Array.from(dist.sampleMany(7, 20)), dist).d, 0);
  // Reproducible.
  assert.deepEqual(kolmogorovRun({ family: 'exponential', params: { rate: 1 }, seed: 7, sizes: [20, 2000] }), run);
});
