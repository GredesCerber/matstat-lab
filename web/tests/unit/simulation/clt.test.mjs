import assert from 'node:assert/strict';
import test from 'node:test';
import { create } from '../../../src/functional/statistics/distributions.mjs';
import { exponentialLaw, simulateClt } from '../../../src/functional/simulation/clt.mjs';

const exp1 = exponentialLaw();

test('Exp(1) sample means have the theoretical scale and less skew at n=30 than n=5', async () => {
  const small = await simulateClt({ law: exp1, n: 5, repetitions: 10_000, seed: 11 }, { chunkSize: 4096 });
  const large = await simulateClt({ law: exp1, n: 30, repetitions: 10_000, seed: 11 }, { chunkSize: 4096 });

  for (const result of [small, large]) {
    assert.equal(result.means.length, 10_000);
    assert.equal(result.theory.mean, 1);
    assert.equal(result.theory.standardDeviation, 1 / Math.sqrt(result.n));
    assert.ok(Math.abs(result.statistics.standardDeviation - result.theory.standardDeviation) < 0.03);
    assert.ok(Number.isFinite(result.statistics.skewness));
  }
  assert.ok(Math.abs(large.statistics.skewness) < Math.abs(small.statistics.skewness));
});

test('standardization returns z values and a labelled standard-normal approximation', async () => {
  const result = await simulateClt({ law: exp1, n: 5, repetitions: 128, seed: 11, standardize: true }, { chunkSize: 64 });
  assert.equal(result.standardizedMeans.length, result.means.length);
  for (let i = 0; i < result.means.length; i++) {
    assert.equal(result.standardizedMeans[i], (result.means[i] - 1) / (1 / Math.sqrt(5)));
  }
  assert.deepEqual(result.referenceCurve.distribution, 'N(0, 1)');
  assert.equal(result.referenceCurve.approximation, true);
  assert.equal(result.referenceCurve.kind, 'pdf');
  assert.ok(result.referenceCurve.x.length >= 3);
  assert.equal(result.referenceCurve.x.length, result.referenceCurve.y.length);
});

test('the built-in exponential law delegates exact indexed draws to the public sampler', () => {
  const rate = 2;
  const law = exponentialLaw(rate);
  const publicExponential = create('exponential', { rate });
  for (const [seed, index] of [[0, 0], [11, 1], [42, 17], [0xffff_ffff, 999]]) {
    assert.equal(law.sample(seed, index), publicExponential.sample(seed, index));
  }
  assert.equal(law.mean, publicExponential.mean);
  assert.equal(law.variance, law.mean * law.mean);
});

test('progress is reported at bounded chunk boundaries and timer cancellation stops within one chunk', async () => {
  const updates = [];
  await simulateClt({ law: exp1, n: 7, repetitions: 1_000, seed: 42 }, {
    chunkSize: 256,
    onProgress: (progress) => updates.push(progress.processed),
  });
  assert.ok(updates.length > 10);
  assert.ok(updates.at(-1) === 7_000);
  assert.ok(updates.every((value, i) => i === 0 || value - updates[i - 1] <= 256));

  const controller = new AbortController();
  setTimeout(() => controller.abort(), 0);
  await assert.rejects(
    simulateClt({ law: exp1, n: 1, repetitions: 10_000, seed: 42 }, { signal: controller.signal, chunkSize: 64 }),
    (error) => error.name === 'AbortError' && error.partial.processed <= 64 && error.partial.means.length === error.partial.processed,
  );

  const finalChunkController = new AbortController();
  setTimeout(() => finalChunkController.abort(), 0);
  await assert.rejects(
    simulateClt({ law: exp1, n: 1, repetitions: 16, seed: 42 }, { signal: finalChunkController.signal, chunkSize: 64 }),
    (error) => error.name === 'AbortError' && error.partial.processed <= 64,
  );
});

test('callback cancellation preserves a deterministic prefix that a later run replays', async () => {
  let partial;
  await assert.rejects(
    simulateClt({ law: exp1, n: 2, repetitions: 100, seed: 77 }, {
      chunkSize: 3,
      onProgress: (progress) => { if (progress.processed >= 6) partial = progress; },
      shouldCancel: () => Boolean(partial),
    }),
    (error) => { partial = error.partial; return error.name === 'AbortError' && partial.processed <= 6; },
  );
  const full = await simulateClt({ law: exp1, n: 2, repetitions: 100, seed: 77 }, { chunkSize: 16 });
  assert.deepEqual(partial.means, full.means.slice(0, partial.means.length));
});

test('invalid CLT inputs and non-finite law draws fail with named errors', async () => {
  for (const input of [
    { law: exp1, n: 0, repetitions: 10, seed: 1 },
    { law: exp1, n: 2, repetitions: 1, seed: 1 },
    { law: exp1, n: 1_000, repetitions: 10_000, seed: 1 },
    { law: exp1, n: 2, repetitions: 10, seed: -1 },
    { law: { ...exp1, variance: 0 }, n: 2, repetitions: 10, seed: 1 },
  ]) await assert.rejects(simulateClt(input), { name: 'CltError' });
  await assert.rejects(
    simulateClt({ law: { mean: 0, variance: 1, sample: () => NaN }, n: 2, repetitions: 10, seed: 1 }),
    { code: 'NONFINITE_DRAW' },
  );
  const highRate = exponentialLaw(1e160);
  assert.equal(highRate.mean, 1e-160);
  assert.ok(highRate.variance > 0 && Number.isFinite(highRate.variance));
  for (const rate of [Number.MIN_VALUE, 1e200]) assert.throws(() => exponentialLaw(rate), { name: 'CltError', code: 'INVALID_LAW' });
});

test('representable theory SD survives subnormal variance and non-finite z scores are rejected', async () => {
  const tinyVariance = await simulateClt({ law: { mean: 0, variance: Number.MIN_VALUE, sample: () => 0 }, n: 30, repetitions: 3, seed: 1 });
  assert.ok(tinyVariance.theory.standardDeviation > 0);

  await assert.rejects(
    simulateClt({ law: { mean: -1e308, variance: 1, sample: () => 1e308 }, n: 1, repetitions: 3, seed: 1, standardize: true }),
    { name: 'CltError', code: 'NONFINITE_STANDARDIZATION' },
  );
});

test('convex mean updates handle opposite finite extrema without overflowing the intermediate difference', async () => {
  const result = await simulateClt({
    law: { mean: 0, variance: 1, sample: (_seed, index) => index % 2 === 0 ? 1e308 : -1e308 },
    n: 2, repetitions: 3, seed: 4,
  });
  assert.deepEqual(result.means, new Float64Array([0, 0, 0]));
  assert.equal(result.statistics.mean, 0);
  assert.equal(result.statistics.standardDeviation, 0);
  assert.equal(result.statistics.skewness, null);
});

test('distinct tiny sample means reject variance that underflows to zero', async () => {
  const resultLaw = {
    mean: 0,
    variance: 1e-300,
    sample: (replicateSeed) => (replicateSeed & 1) ? -1e-200 : 1e-200,
  };
  await assert.rejects(
    simulateClt({ law: resultLaw, n: 1, repetitions: 4, seed: 1 }),
    { name: 'CltError', code: 'NUMERIC_UNDERFLOW' },
  );
});

test('positive tiny variance rejects a skewness denominator that underflows', async () => {
  const resultLaw = {
    mean: 0,
    variance: 1e-300,
    sample: (replicateSeed) => (replicateSeed & 1) ? -1e-160 : 1e-160,
  };
  await assert.rejects(
    simulateClt({ law: resultLaw, n: 1, repetitions: 4, seed: 1 }),
    { name: 'CltError', code: 'NUMERIC_UNDERFLOW' },
  );
});

test('constant one-third sample means retain their exact center and zero spread', async () => {
  const value = 1 / 3;
  const result = await simulateClt({
    law: { mean: value, variance: 1, sample: () => value },
    n: 1, repetitions: 1_000, seed: 0,
  });
  assert.equal(result.statistics.mean, value);
  assert.equal(result.statistics.standardDeviation, 0);
  assert.equal(result.statistics.skewness, null);
});

test('constant extreme sample means do not overflow center accumulation', async () => {
  const value = 1e308;
  const result = await simulateClt({
    law: { mean: value, variance: 1, sample: () => value },
    n: 1, repetitions: 1_000, seed: 0,
  });
  assert.equal(result.statistics.mean, value);
  assert.equal(result.statistics.standardDeviation, 0);
  assert.equal(result.statistics.skewness, null);
});
