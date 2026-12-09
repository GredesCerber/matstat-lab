import assert from 'node:assert/strict';
import test from 'node:test';
import { create } from '../../../src/functional/statistics/distributions.mjs';
import { runLLN, uniform01Law } from '../../../src/functional/simulation/lln.mjs';

test('Uniform(0, 1), 20 paths, k=10000 returns log-grid paths and final absolute errors', () => {
  const out = runLLN({ paths: 20, maxK: 10_000, seed: 3 });
  assert.equal(out.series.length, 20);
  assert.equal(out.grid[0], 1);
  assert.equal(out.grid.at(-1), 10_000);
  assert.ok(out.grid.length >= 50);
  assert.ok(out.grid.every((k, i) => Number.isInteger(k) && (i === 0 || k > out.grid[i - 1])));
  assert.ok(out.series.every((s) => s.means.length === out.grid.length));
  assert.equal(out.finalAbsoluteErrors.length, 20);
  out.series.forEach((series, i) => {
    assert.equal(out.finalAbsoluteErrors[i], Math.abs(series.means.at(-1) - 0.5));
    assert.ok(out.finalAbsoluteErrors[i] < 0.03, `path ${i} final error ${out.finalAbsoluteErrors[i]}`);
  });
});

test('same parameters and seed produce identical series, band, and errors', () => {
  const params = { paths: 20, maxK: 10_000, seed: 3 };
  assert.deepEqual(runLLN(params), runLLN(params));
});

test('built-in Uniform(0, 1) law exactly follows the public distribution sampler', () => {
  const publicUniform = create('uniform', { a: 0, b: 1 });
  for (const seed of [0, 3, 0xffff_ffff]) {
    for (const index of [0, 1, 17, 999]) {
      assert.equal(uniform01Law.sample(seed, index), publicUniform.sample(seed, index));
    }
  }
});

test('each path receives a distinct seed and its own zero-based indexed observation stream', () => {
  const observationsByPathSeed = new Map();
  const law = {
    mean: 0,
    variance: 1,
    sample(pathSeed, index) {
      if (!observationsByPathSeed.has(pathSeed)) observationsByPathSeed.set(pathSeed, []);
      observationsByPathSeed.get(pathSeed).push(index);
      return 0;
    },
  };
  runLLN({ paths: 20, maxK: 8, seed: 3, law });

  assert.equal(observationsByPathSeed.size, 20, 'each path has a distinct derived seed');
  for (const indices of observationsByPathSeed.values()) assert.deepEqual(indices, [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('the theoretical band is labelled approximate and reports the observed share at every grid point', () => {
  const out = runLLN({ paths: 20, maxK: 10_000, seed: 3 });
  assert.equal(out.band.status, 'approximation');
  assert.equal(out.band.label, 'Approximation: μ ± 2σ/√k');
  assert.equal(out.band.lower.length, out.grid.length);
  assert.equal(out.band.upper.length, out.grid.length);
  assert.equal(out.band.insideShare.length, out.grid.length);
  out.grid.forEach((k, i) => {
    const radius = 2 * Math.sqrt(1 / 12) / Math.sqrt(k);
    assert.ok(Math.abs(out.band.lower[i] - (0.5 - radius)) < 1e-15);
    assert.ok(Math.abs(out.band.upper[i] - (0.5 + radius)) < 1e-15);
    const expected = out.series.filter((series) => series.means[i] >= out.band.lower[i] && series.means[i] <= out.band.upper[i]).length / 20;
    assert.equal(out.band.insideShare[i], expected);
  });
});

test('a supplied law uses its moments and sample function for running paths', () => {
  const law = { mean: 1, variance: 0, sample: () => 1 };
  const out = runLLN({ paths: 3, maxK: 16, seed: 7, law });
  assert.ok(out.series.every((series) => series.means.every((mean) => mean === 1)));
  assert.deepEqual(out.band.insideShare, Array(out.grid.length).fill(1));
  assert.deepEqual(out.finalAbsoluteErrors, [0, 0, 0]);
});

test('a supplied increasing law matches independent prefix means at every log-grid point', () => {
  const law = { mean: 0, variance: 1, sample: (_seed, index) => index + 1 };
  const out = runLLN({ paths: 2, maxK: 100, seed: 7, law });
  for (const path of out.series) {
    out.grid.forEach((k, i) => assert.ok(Math.abs(path.means[i] - (k + 1) / 2) < 1e-12, `k=${k}`));
  }
});

test('finite samples with opposite extreme magnitudes retain finite means; unrepresentable final error is rejected', () => {
  const opposite = { mean: 0, variance: 0, sample: (_seed, index) => index === 0 ? 1e308 : -1e308 };
  const out = runLLN({ paths: 1, maxK: 2, seed: 1, law: opposite });
  assert.equal(out.series[0].means[0], 1e308);
  assert.equal(out.series[0].means[1], 0);
  const distantMean = { mean: -1e308, variance: 0, sample: () => 1e308 };
  assert.throws(() => runLLN({ paths: 1, maxK: 1, seed: 1, law: distantMean }), /absolute error overflowed/);
});

test('adding paths leaves every existing path prefix unchanged', () => {
  const params = { maxK: 257, seed: 19 };
  const fewer = runLLN({ ...params, paths: 3 });
  const more = runLLN({ ...params, paths: 7 });
  assert.deepEqual(more.series.slice(0, 3), fewer.series);
});

test('rejects unsafe path counts, limits, seeds, and incomplete laws', () => {
  assert.throws(() => runLLN({ paths: 0, maxK: 10, seed: 1 }), /paths/);
  assert.throws(() => runLLN({ paths: 21, maxK: 10, seed: 1 }), /paths/);
  assert.throws(() => runLLN({ paths: 1, maxK: 10_001, seed: 1 }), /maxK/);
  assert.throws(() => runLLN({ paths: 1.5, maxK: 10, seed: 1 }), /paths/);
  assert.throws(() => runLLN({ paths: 1, maxK: 10, seed: -1 }), /seed/);
  assert.throws(() => runLLN({ paths: 1, maxK: 10, seed: 1, law: { mean: 0 } }), /law/);
  assert.equal(uniform01Law.mean, 0.5);
  assert.equal(uniform01Law.variance, 1 / 12);
});

test('accepts the uint32 seed maximum and single-observation grid; rejects invalid moments and samples', () => {
  const singleton = runLLN({ paths: 1, maxK: 1, seed: 0xffff_ffff });
  assert.deepEqual(singleton.grid, [1]);
  assert.equal(singleton.series[0].means.length, 1);
  assert.equal(singleton.band.insideShare.length, 1);

  for (const law of [
    { mean: NaN, variance: 1, sample: () => 0 },
    { mean: 0, variance: Infinity, sample: () => 0 },
    { mean: 0, variance: -1, sample: () => 0 },
  ]) assert.throws(() => runLLN({ paths: 1, maxK: 1, seed: 1, law }), /law/);

  const nonfiniteSample = { mean: 0, variance: 1, sample: () => NaN };
  assert.throws(() => runLLN({ paths: 1, maxK: 1, seed: 1, law: nonfiniteSample }), /non-finite value/);
});
