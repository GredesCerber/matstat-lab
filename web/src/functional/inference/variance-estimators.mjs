import { create } from '../statistics/distributions.mjs';

/** Hard cap for total indexed Normal draws in one study or consistency series. */
export const MAX_INFERENCE_DRAWS = 10_000_000;
export const MAX_INFERENCE_REPLICATIONS = 100_000;
export const MAX_INFERENCE_SAMPLE_SIZE = 10_000;
export const MAX_INFERENCE_SERIES_LENGTH = 100;
/** Bounds fourth-moment/MCSE arithmetic as well as the simulated variance scale. */
export const MIN_NORMAL_VARIANCE = 1e-70;
export const MAX_NORMAL_VARIANCE = 1e70;

const UINT32_MAX = 0xffff_ffff;
const DIVISORS = Object.freeze([
  { divisor: 'n-1', denominator: (n) => n - 1 },
  { divisor: 'n', denominator: (n) => n },
  { divisor: 'n+1', denominator: (n) => n + 1 },
]);

export class InferenceStudyError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'InferenceStudyError';
    this.code = code;
  }
}

const fail = (code, message) => { throw new InferenceStudyError(code, message); };

function validateCommon({ R, seed, variance }) {
  if (!Number.isSafeInteger(R) || R < 4 || R > MAX_INFERENCE_REPLICATIONS) {
    fail('INVALID_REPLICATIONS', `R must be a safe integer in [4, ${MAX_INFERENCE_REPLICATIONS}]`);
  }
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > UINT32_MAX) {
    fail('INVALID_SEED', `seed must be an integer in [0, ${UINT32_MAX}]`);
  }
  if (typeof variance !== 'number' || !Number.isFinite(variance) || variance < MIN_NORMAL_VARIANCE || variance > MAX_NORMAL_VARIANCE) {
    fail('INVALID_VARIANCE', `variance must be finite and in [${MIN_NORMAL_VARIANCE}, ${MAX_NORMAL_VARIANCE}]`);
  }
}

function validateSampleSize(n) {
  if (!Number.isSafeInteger(n) || n < 2 || n > MAX_INFERENCE_SAMPLE_SIZE) {
    fail('INVALID_SAMPLE_SIZE', `n must be a safe integer in [2, ${MAX_INFERENCE_SAMPLE_SIZE}]`);
  }
}

function validateInputObject(input, name) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    fail('INVALID_INPUT', `${name} must be an object`);
  }
}

function validateWork(draws) {
  if (!Number.isSafeInteger(draws) || draws > MAX_INFERENCE_DRAWS) {
    fail('DRAW_BUDGET_EXCEEDED', `study requires ${draws} draws; the total draw budget is ${MAX_INFERENCE_DRAWS}`);
  }
}

function compensatedSum(values) {
  let sum = 0;
  let correction = 0;
  for (const value of values) {
    const adjusted = value - correction;
    const next = sum + adjusted;
    correction = (next - sum) - adjusted;
    sum = next;
    if (!Number.isFinite(sum)) fail('NUMERICAL_OVERFLOW', 'Monte Carlo accumulation exceeded the finite numeric range');
  }
  return sum;
}

function centeredMoments(values, center) {
  const squares = [];
  const fourthPowers = [];
  for (const value of values) {
    const deviation = value - center;
    const square = deviation * deviation;
    const fourth = square * square;
    if (!Number.isFinite(fourth)) fail('NUMERICAL_OVERFLOW', 'fourth central moment exceeded the finite numeric range');
    squares.push(square);
    fourthPowers.push(fourth);
  }
  return { sumSquares: compensatedSum(squares), sumFourthPowers: compensatedSum(fourthPowers) };
}

function sampleVarianceFromValues(values, mean) {
  const squares = values.map((value) => {
    const deviation = value - mean;
    const square = deviation * deviation;
    if (!Number.isFinite(square)) fail('NUMERICAL_OVERFLOW', 'sample variance exceeded the finite numeric range');
    return square;
  });
  return compensatedSum(squares) / (values.length - 1);
}

function theoreticalMoments(n, denominator, variance) {
  const degreesOfFreedom = n - 1;
  const bias = variance * (degreesOfFreedom / denominator - 1);
  const estimatorVariance = 2 * variance * variance * degreesOfFreedom / (denominator * denominator);
  const mse = estimatorVariance + bias * bias;
  if (![bias, estimatorVariance, mse].every(Number.isFinite)) {
    fail('NUMERICAL_OVERFLOW', 'theoretical moments exceeded the finite numeric range');
  }
  return { bias, variance: estimatorVariance, mse };
}

function monteCarloMoments(errors) {
  const R = errors.length;
  const bias = compensatedSum(errors) / R;
  const { sumSquares, sumFourthPowers } = centeredMoments(errors, bias);
  // MC variance is the unbiased sample variance of the R replication estimates (denominator R−1).
  const variance = sumSquares / (R - 1);
  const fourthCentralMoment = sumFourthPowers / R;

  const squaredErrors = errors.map((error) => error * error);
  if (squaredErrors.some((value) => !Number.isFinite(value))) {
    fail('NUMERICAL_OVERFLOW', 'squared Monte Carlo errors exceeded the finite numeric range');
  }
  // MC MSE is mean squared error under squared-error loss (denominator R).
  const mse = compensatedSum(squaredErrors) / R;
  // Consequently mse = ((R−1)/R) * variance + bias² for these finite-R definitions.
  const squaredErrorMean = mse;
  const squaredErrorVariance = sampleVarianceFromValues(squaredErrors, squaredErrorMean);

  // MCSEs for the replication mean, unbiased sample variance, and mean squared error.
  const mcseBias = Math.sqrt(variance / R);
  // Plug-in SE for s²: [μ4 - ((R−3)/(R−1))s⁴]/R; uncertainty is estimated, not known.
  const varianceOfVariance = (fourthCentralMoment - ((R - 3) / (R - 1)) * variance * variance) / R;
  const mcseVariance = Math.sqrt(Math.max(0, varianceOfVariance));
  const mcseMse = Math.sqrt(squaredErrorVariance / R);
  if (![bias, variance, mse, mcseBias, mcseVariance, mcseMse].every(Number.isFinite)) {
    fail('NUMERICAL_OVERFLOW', 'Monte Carlo moments or standard errors exceeded the finite numeric range');
  }
  return { bias, variance, mse, mcse: { bias: mcseBias, variance: mcseVariance, mse: mcseMse } };
}

/**
 * Compare n−1, n and n+1 variance estimators under an IID Normal sample.
 *
 * Replication r consumes sampler indices r*n through r*n+n−1. Thus replications
 * within a study use disjoint indexed draws, and the same seed/input returns the
 * same result without mutable RNG state. The stream is the immutable
 * `fixture-mix32-inverse-cdf-v1` protocol (`sample(seed, index)`, stream 1,
 * namespace 0x2570) from the statistics distributions module.
 * The sample mean is estimated from each sample, as for an unknown population
 * mean; zero is only the location-invariant simulation representative and is
 * not used to center estimates. MSE uses squared-error loss.
 */
export function studyNormalVarianceEstimators(input) {
  validateInputObject(input, 'study input');
  const { n, R, seed, variance } = input;
  validateSampleSize(n);
  validateCommon({ R, seed, variance });
  validateWork(n * R);

  const normal = create('normal', { mu: 0, sigma: Math.sqrt(variance) });
  const errorsByDivisor = DIVISORS.map(() => new Float64Array(R));
  for (let replication = 0; replication < R; replication++) {
    let sampleMean = 0;
    let sumSquaredDeviations = 0;
    const firstIndex = replication * n;
    for (let i = 0; i < n; i++) {
      const value = normal.sample(seed, firstIndex + i);
      if (!Number.isFinite(value)) fail('NUMERICAL_OVERFLOW', `sample value at replication ${replication}, offset ${i} is not finite`);
      const delta = value - sampleMean;
      sampleMean += delta / (i + 1);
      sumSquaredDeviations += delta * (value - sampleMean);
    }
    if (!Number.isFinite(sumSquaredDeviations) || sumSquaredDeviations < 0) {
      fail('NUMERICAL_OVERFLOW', `sample sum of squares at replication ${replication} is not finite`);
    }
    for (let i = 0; i < DIVISORS.length; i++) {
      const denominator = DIVISORS[i].denominator(n);
      const estimate = sumSquaredDeviations / denominator;
      const error = estimate - variance;
      if (!Number.isFinite(error) || !Number.isFinite(error * error)) {
        fail('NUMERICAL_OVERFLOW', `variance estimate at replication ${replication} is not finite`);
      }
      errorsByDivisor[i][replication] = error;
    }
  }

  const estimators = DIVISORS.map(({ divisor, denominator }, i) => {
    const d = denominator(n);
    return {
      divisor,
      denominator: d,
      theoretical: theoreticalMoments(n, d, variance),
      monteCarlo: monteCarloMoments(errorsByDivisor[i]),
    };
  });
  return { distribution: 'normal', mean: 0, variance, n, R, seed, estimators };
}

/**
 * Run indexed Monte Carlo studies over a strictly increasing n-grid. Replications
 * are disjoint within each point; points reuse a common indexed stream across n.
 * The returned label describes a finite simulation, not a mathematical proof.
 */
export function normalVarianceConsistencySeries(input) {
  validateInputObject(input, 'series input');
  const { sampleSizes, R, seed, variance } = input;
  if (!Array.isArray(sampleSizes) || sampleSizes.length === 0) {
    fail('INVALID_SAMPLE_SIZES', 'sampleSizes must be a non-empty array');
  }
  if (sampleSizes.length > MAX_INFERENCE_SERIES_LENGTH) {
    fail('INVALID_SAMPLE_SIZES', `sampleSizes may contain at most ${MAX_INFERENCE_SERIES_LENGTH} values`);
  }
  validateCommon({ R, seed, variance });
  let totalSampleSizes = 0;
  let previous = 1;
  for (const n of sampleSizes) {
    validateSampleSize(n);
    if (n <= previous) fail('INVALID_SAMPLE_SIZES', 'sampleSizes must be strictly increasing');
    previous = n;
    totalSampleSizes += n;
    if (totalSampleSizes > Math.floor(MAX_INFERENCE_DRAWS / R)) {
      fail('DRAW_BUDGET_EXCEEDED', `series exceeds the total draw budget of ${MAX_INFERENCE_DRAWS}`);
    }
  }
  const points = sampleSizes.map((n) => studyNormalVarianceEstimators({ n, R, seed, variance }));
  return {
    distribution: 'normal',
    mean: 0,
    variance,
    R,
    seed,
    sampleSizes: [...sampleSizes],
    interpretation: 'Illustration only; not a proof of consistency.',
    isProof: false,
    samplingNote: 'Replications are disjoint within each n; grid points reuse the same indexed stream and are correlated.',
    points,
  };
}
