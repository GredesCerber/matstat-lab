import assert from 'node:assert/strict';
import test from 'node:test';
import { create } from '../../../src/functional/statistics/distributions.mjs';
import {
  MAX_INFERENCE_DRAWS,
  MAX_INFERENCE_REPLICATIONS,
  MAX_INFERENCE_SAMPLE_SIZE,
  MIN_NORMAL_VARIANCE,
  MAX_NORMAL_VARIANCE,
  normalVarianceConsistencySeries,
  studyNormalVarianceEstimators,
} from '../../../src/functional/inference/variance-estimators.mjs';

const args = { n: 5, R: 10_000, seed: 5, variance: 4 };
const byDivisor = (result, divisor) => result.estimators.find((item) => item.divisor === divisor);
const close = (actual, expected, tolerance = 1e-12) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected} ± ${tolerance}`);

function independentReference({ n, R, seed, variance }, d) {
  const normal = create('normal', { mu: 0, sigma: Math.sqrt(variance) });
  const errors = [];
  for (let r = 0; r < R; r++) {
    const sample = Array.from({ length: n }, (_, i) => normal.sample(seed, r * n + i));
    const mean = sample.reduce((sum, value) => sum + value, 0) / n;
    const estimate = sample.reduce((sum, value) => sum + (value - mean) ** 2, 0) / d;
    errors.push(estimate - variance);
  }
  const bias = errors.reduce((sum, error) => sum + error, 0) / R;
  const centered = errors.map((error) => error - bias);
  const sampleVariance = centered.reduce((sum, error) => sum + error ** 2, 0) / (R - 1);
  const fourthPopulationMoment = centered.reduce((sum, error) => sum + error ** 4, 0) / R;
  const squaredErrors = errors.map((error) => error ** 2);
  const mse = squaredErrors.reduce((sum, error) => sum + error, 0) / R;
  const squaredErrorMean = mse;
  const squaredErrorVariance = squaredErrors.reduce((sum, error) => sum + (error - squaredErrorMean) ** 2, 0) / (R - 1);
  return {
    bias,
    variance: sampleVariance,
    mse,
    mcse: {
      bias: Math.sqrt(sampleVariance / R),
      variance: Math.sqrt(Math.max(0, (fourthPopulationMoment - ((R - 3) / (R - 1)) * sampleVariance ** 2) / R)),
      mse: Math.sqrt(squaredErrorVariance / R),
    },
  };
}

test('Normal n=5, R=10000 returns theory, MC moments and MCSE for all three divisors', () => {
  const result = studyNormalVarianceEstimators(args);
  assert.deepEqual(result.estimators.map((item) => item.divisor), ['n-1', 'n', 'n+1']);
  const expected = [
    ['n-1', 4, 0, 8, 8],
    ['n', 5, -0.8, 5.12, 5.76],
    ['n+1', 6, -4 / 3, 32 / 9, 16 / 3],
  ];
  for (const [divisor, denominator, bias, variance, mse] of expected) {
    const row = byDivisor(result, divisor);
    assert.equal(row.denominator, denominator);
    close(row.theoretical.bias, bias);
    close(row.theoretical.variance, variance);
    close(row.theoretical.mse, mse);
    for (const key of ['bias', 'variance', 'mse']) {
      assert.ok(Number.isFinite(row.monteCarlo[key]), `${divisor} Monte Carlo ${key} is finite`);
      assert.ok(Number.isFinite(row.monteCarlo.mcse[key]) && row.monteCarlo.mcse[key] >= 0, `${divisor} MCSE ${key} is finite and non-negative`);
    }
  }
  assert.ok(Math.abs(byDivisor(result, 'n-1').monteCarlo.bias) <= 3 * byDivisor(result, 'n-1').monteCarlo.mcse.bias);
  close(byDivisor(result, 'n-1').monteCarlo.bias, -0.0114492747955266, 1e-10);
  close(byDivisor(result, 'n-1').monteCarlo.variance, 8.081606935317534, 1e-10);
  close(byDivisor(result, 'n-1').monteCarlo.mse, 8.080929860517342, 1e-10);
  assert.ok(byDivisor(result, 'n+1').theoretical.mse < byDivisor(result, 'n').theoretical.mse);
  assert.ok(byDivisor(result, 'n').theoretical.mse < byDivisor(result, 'n-1').theoretical.mse);
  assert.ok(byDivisor(result, 'n+1').monteCarlo.mse < byDivisor(result, 'n').monteCarlo.mse);
  assert.ok(byDivisor(result, 'n').monteCarlo.mse < byDivisor(result, 'n-1').monteCarlo.mse);
});

test('Monte Carlo bias, variance and MSE standard errors match an independent replication calculation', () => {
  const small = { n: 5, R: 31, seed: 17, variance: 2.5 };
  const result = studyNormalVarianceEstimators(small);
  const actual = byDivisor(result, 'n+1').monteCarlo;
  const reference = independentReference(small, 6);
  for (const key of ['bias', 'variance', 'mse']) close(actual[key], reference[key], 1e-11);
  for (const key of ['bias', 'variance', 'mse']) close(actual.mcse[key], reference.mcse[key], 1e-11);
  close(actual.mse, ((small.R - 1) / small.R) * actual.variance + actual.bias ** 2, 1e-11);
});

test('indexed samples give exact repeatable studies and disjoint replication blocks', () => {
  const first = studyNormalVarianceEstimators({ n: 4, R: 12, seed: 99, variance: 1.25 });
  const second = studyNormalVarianceEstimators({ n: 4, R: 12, seed: 99, variance: 1.25 });
  assert.deepEqual(second, first);
});

test('consistency series returns every divisor per n and labels the result as illustration only', () => {
  const sampleSizes = [5, 10, 20, 50, 100, 500];
  const series = normalVarianceConsistencySeries({ sampleSizes, R: 10_000, seed: 5, variance: 4 });
  assert.equal(series.interpretation, 'Illustration only; not a proof of consistency.');
  assert.equal(series.isProof, false);
  assert.match(series.samplingNote, /disjoint within each n.*correlated/i);
  assert.deepEqual(series.points.map((point) => point.n), sampleSizes);
  for (const point of series.points) {
    assert.deepEqual(point.estimators.map((item) => item.divisor), ['n-1', 'n', 'n+1']);
    for (const row of point.estimators) {
      assert.ok(Number.isFinite(row.theoretical.bias));
      assert.ok(Number.isFinite(row.theoretical.mse));
      assert.ok(Number.isFinite(row.monteCarlo.bias));
      assert.ok(Number.isFinite(row.monteCarlo.mse));
    }
  }
  for (const divisor of ['n-1', 'n', 'n+1']) {
    const start = byDivisor(series.points[0], divisor);
    const end = byDivisor(series.points.at(-1), divisor);
    assert.ok(Math.abs(end.theoretical.bias) < Math.abs(start.theoretical.bias) || start.theoretical.bias === 0);
    assert.ok(end.theoretical.mse < start.theoretical.mse);
  }
});

test('study rejects invalid sample size, replication count, seed and population variance', () => {
  for (const invalid of [
    { ...args, n: 1 }, { ...args, n: 2.5 }, { ...args, n: MAX_INFERENCE_SAMPLE_SIZE + 1 },
    { ...args, R: 3 }, { ...args, R: MAX_INFERENCE_REPLICATIONS + 1 },
    { ...args, seed: -1 }, { ...args, seed: 1.5 }, { ...args, seed: 0x1_0000_0000 },
    { ...args, variance: 0 }, { ...args, variance: -1 }, { ...args, variance: 1e-100 }, { ...args, variance: Infinity },
    { ...args, variance: MAX_NORMAL_VARIANCE * 2 },
  ]) assert.throws(() => studyNormalVarianceEstimators(invalid), /invalid|must|range|at most/i);
  assert.throws(() => studyNormalVarianceEstimators(null), /study input must be an object/i);
});

test('study rejects work above the deterministic draw budget before sampling', () => {
  assert.throws(
    () => studyNormalVarianceEstimators({ n: 500, R: Math.floor(MAX_INFERENCE_DRAWS / 500) + 1, seed: 1, variance: 1 }),
    /draw budget|work limit/i,
  );
});

test('series validates increasing sample sizes and the aggregate draw budget', () => {
  assert.throws(() => normalVarianceConsistencySeries({ sampleSizes: [], R: 10, seed: 1, variance: 1 }), /non-empty/i);
  assert.throws(() => normalVarianceConsistencySeries({ sampleSizes: [5, 5], R: 10, seed: 1, variance: 1 }), /strictly increasing/i);
  assert.throws(() => normalVarianceConsistencySeries({ sampleSizes: [10, 5], R: 10, seed: 1, variance: 1 }), /strictly increasing/i);
  assert.throws(() => normalVarianceConsistencySeries({ sampleSizes: [250, 500], R: Math.floor(MAX_INFERENCE_DRAWS / 750) + 1, seed: 1, variance: 1 }), /draw budget|work limit/i);
  assert.throws(() => normalVarianceConsistencySeries(null), /series input must be an object/i);
});

test('valid minimum and maximum variances keep every reported result finite', () => {
  for (const variance of [MIN_NORMAL_VARIANCE, MAX_NORMAL_VARIANCE]) {
    const result = studyNormalVarianceEstimators({ n: 2, R: 4, seed: 42, variance });
    for (const row of result.estimators) {
      const positive = [
        row.theoretical.variance, row.theoretical.mse,
        row.monteCarlo.variance, row.monteCarlo.mse,
        ...Object.values(row.monteCarlo.mcse),
      ];
      for (const value of [...Object.values(row.theoretical), row.monteCarlo.bias, row.monteCarlo.variance, row.monteCarlo.mse, ...Object.values(row.monteCarlo.mcse)]) {
        assert.ok(Number.isFinite(value), `${row.divisor} result remains finite at variance ${variance}`);
      }
      assert.ok(positive.every((value) => value > 0), `${row.divisor} positive moments/MCSEs stay above zero at variance ${variance}`);
    }
  }
});

