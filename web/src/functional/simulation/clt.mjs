import { create } from '../statistics/distributions.mjs';
import { waitForResume } from './_wait-for-resume.mjs';

/** A bounded, deterministic CLT simulation over indexed samples from a finite-variance law. */
export const CLT_VERSION = 'clt-public-sampler-v1';
export const MAX_CLT_DRAWS = 2_000_000;
export const MAX_CLT_REPETITIONS = 100_000;
export const DEFAULT_CHUNK_SIZE = 1024;
const UINT32_MAX = 0xffff_ffff;
const REPLICATE_SEED_STRIDE = 0x9e3779b9;

export class CltError extends Error {
  constructor(code, message) { super(message); this.name = 'CltError'; this.code = code; }
}
const fail = (code, message) => { throw new CltError(code, message); };

/** Rate-parameterized exponential law backed by the public indexed sampler. */
export function exponentialLaw(rate = 1) {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) fail('INVALID_LAW', 'rate must be a finite number > 0');
  const publicLaw = create('exponential', { rate });
  const mean = publicLaw.mean;
  // Derive variance from mean: the public model's 1 / (rate * rate) can underflow
  // when rate * rate overflows even though the true variance is representable.
  const variance = mean * mean;
  if (!Number.isFinite(mean) || mean <= 0 || !Number.isFinite(variance) || variance <= 0) {
    fail('INVALID_LAW', 'rate must produce finite positive exponential mean and variance in Float64');
  }
  return Object.freeze({
    family: 'exponential',
    rate,
    mean,
    variance,
    sample: publicLaw.sample,
  });
}

function validateInput(input, options) {
  if (!input || typeof input !== 'object') fail('INVALID_INPUT', 'A CLT specification is required');
  const { law, n, repetitions, seed, standardize = false } = input;
  if (!law || typeof law !== 'object' || typeof law.sample !== 'function' ||
      typeof law.mean !== 'number' || !Number.isFinite(law.mean) ||
      typeof law.variance !== 'number' || !Number.isFinite(law.variance) || law.variance <= 0) {
    fail('INVALID_LAW', 'law must provide sample(seed, index), a finite mean, and a finite variance > 0');
  }
  if (!Number.isSafeInteger(n) || n < 1) fail('INVALID_INPUT', 'n must be a positive safe integer');
  if (!Number.isSafeInteger(repetitions) || repetitions < 3 || repetitions > MAX_CLT_REPETITIONS) {
    fail('INVALID_INPUT', `repetitions must be an integer in [3, ${MAX_CLT_REPETITIONS}]`);
  }
  if (n * repetitions > MAX_CLT_DRAWS) fail('RESOURCE_LIMIT', `n * repetitions must not exceed ${MAX_CLT_DRAWS}`);
  if (!Number.isInteger(seed) || seed < 0 || seed > UINT32_MAX) fail('INVALID_SEED', 'seed must be an integer in [0, 4294967295]');
  if (typeof standardize !== 'boolean') fail('INVALID_INPUT', 'standardize must be a boolean');
  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
  if (!Number.isSafeInteger(chunkSize) || chunkSize < 1 || chunkSize > 65_536) {
    fail('INVALID_INPUT', 'chunkSize must be an integer in [1, 65536]');
  }
  if (options.onProgress !== undefined && typeof options.onProgress !== 'function') fail('INVALID_INPUT', 'onProgress must be a function');
  if (options.shouldCancel !== undefined && typeof options.shouldCancel !== 'function') fail('INVALID_INPUT', 'shouldCancel must be a function');
  if (options.waitWhilePaused !== undefined && typeof options.waitWhilePaused !== 'function') fail('INVALID_INPUT', 'waitWhilePaused must be a function');
  if (options.signal !== undefined && (typeof options.signal?.aborted !== 'boolean' || typeof options.signal?.addEventListener !== 'function')) {
    fail('INVALID_INPUT', 'signal must be an AbortSignal');
  }
  return { law, n, repetitions, seed, standardize, chunkSize, total: n * repetitions };
}

function abortError(processed, completedMeans, means, total) {
  const error = new Error('CLT simulation aborted');
  error.name = 'AbortError';
  error.code = 'ABORTED';
  error.partial = { processed, total, completedMeans, means: means.slice(0, completedMeans) };
  return error;
}
function normalReference() {
  const x = new Float64Array(81), y = new Float64Array(81);
  for (let i = 0; i < x.length; i++) {
    x[i] = -4 + i / 10;
    y[i] = Math.exp(-0.5 * x[i] ** 2) / Math.sqrt(2 * Math.PI);
  }
  return { kind: 'pdf', distribution: 'N(0, 1)', approximation: true, x, y };
}

/**
 * Generate R independent sample means cooperatively. Replication seeds are
 * `(seed + Math.imul(replicationIndex, 0x9e3779b9)) >>> 0`; the odd stride
 * gives distinct uint32 seeds. Every law receives indices starting from zero.
 * Variance is the sample variance with
 * divisor R−1; skewness is the adjusted Fisher–Pearson coefficient. Progress is in raw draws.
 * Cancellation returns an AbortError with the completed deterministic prefix in `error.partial`.
 */
export async function simulateClt(input, options = {}) {
  if (!options || typeof options !== 'object') fail('INVALID_INPUT', 'options must be an object');
  const { law, n, repetitions, seed, standardize, chunkSize, total } = validateInput(input, options);
  const workChunk = Math.min(chunkSize, Math.max(1, Math.floor(total / 10)));
  const means = new Float64Array(repetitions);
  let processed = 0, completedMeans = 0, withinMean = 0, mean = 0;
  const cancelled = () => Boolean(options.signal?.aborted || options.shouldCancel?.());
  const progress = () => ({ processed, total, completedMeans, repetitions, fraction: processed / total });

  while (processed < total) {
    if (cancelled()) throw abortError(processed, completedMeans, means, total);
    const boundary = Math.min(total, processed + workChunk);
    while (processed < boundary) {
      let value;
      const replicateSeed = (seed + Math.imul(completedMeans, REPLICATE_SEED_STRIDE)) >>> 0;
      value = law.sample(replicateSeed, withinMean);
      if (typeof value !== 'number' || !Number.isFinite(value)) fail('NONFINITE_DRAW', `law.sample returned a non-finite value at index ${processed}`);
      withinMean++;
      mean = mean * ((withinMean - 1) / withinMean) + value / withinMean;
      if (!Number.isFinite(mean)) fail('NONFINITE_MEAN', `sample mean became non-finite at draw ${processed}`);
      processed++;
      if (withinMean === n) {
        means[completedMeans++] = mean;
        withinMean = 0;
        mean = 0;
      }
    }
    options.onProgress?.(progress());
    if (cancelled()) throw abortError(processed, completedMeans, means, total);
    // Yield a real macrotask even after the final chunk so timer-driven cancellation is observable.
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (cancelled()) throw abortError(processed, completedMeans, means, total);
    if (processed < total && options.waitWhilePaused) {
      await waitForResume(options.waitWhilePaused(progress()), options.signal);
      if (cancelled()) throw abortError(processed, completedMeans, means, total);
    }
  }

  const constantMeans = means.every((value) => value === means[0]);
  let overallMean = constantMeans ? means[0] : 0;
  if (!constantMeans) {
    let index = 0;
    for (const value of means) {
      index++;
      overallMean = overallMean * ((index - 1) / index) + value / index;
    }
  }
  // Two-pass central moments avoid relying on an accumulating raw-moment subtraction.
  let m2 = 0, m3 = 0;
  if (!constantMeans) {
    for (const value of means) {
      const delta = value - overallMean;
      m2 += delta * delta;
      m3 += delta * delta * delta;
    }
  }
  const populationM2 = m2 / repetitions;
  const observedVariance = m2 / (repetitions - 1);
  const nonconstantMeans = !constantMeans;
  if (nonconstantMeans && (m2 === 0 || populationM2 === 0 || observedVariance === 0)) {
    fail('NUMERIC_UNDERFLOW', 'nonconstant sample means produced an unrepresentable zero variance');
  }
  const skewnessDenominator = populationM2 ** 1.5;
  if (nonconstantMeans && populationM2 > 0 && skewnessDenominator === 0) {
    fail('NUMERIC_UNDERFLOW', 'skewness denominator underflowed for nonconstant sample means');
  }
  const g1 = populationM2 > 0 ? (m3 / repetitions) / skewnessDenominator : null;
  const skewness = g1 === null ? null : Math.sqrt(repetitions * (repetitions - 1)) / (repetitions - 2) * g1;
  const theoreticalSd = Math.sqrt(law.variance) / Math.sqrt(n);
  if (!Number.isFinite(overallMean) || !Number.isFinite(observedVariance) || !Number.isFinite(theoreticalSd) ||
      (skewness !== null && !Number.isFinite(skewness))) fail('NONFINITE_STATISTIC', 'sample statistics exceeded finite Float64 range');
  const standardizedMeans = standardize ? Float64Array.from(means, (value) => (value - law.mean) / theoreticalSd) : null;
  if (standardizedMeans) for (const value of standardizedMeans) {
    if (!Number.isFinite(value)) fail('NONFINITE_STANDARDIZATION', 'standardized sample means exceeded finite Float64 range');
  }
  return {
    version: CLT_VERSION,
    seed,
    n,
    repetitions,
    means,
    theory: { mean: law.mean, standardDeviation: theoreticalSd },
    statistics: { mean: overallMean, standardDeviation: Math.sqrt(observedVariance), variance: observedVariance, skewness },
    standardizedMeans,
    referenceCurve: standardize ? normalReference() : null,
    progress: { processed, total, completedMeans, repetitions, fraction: 1 },
  };
}
