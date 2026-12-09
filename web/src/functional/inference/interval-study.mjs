import { betaI, create, standardNormalPpf } from '../statistics/distributions.mjs';

export const INTERVAL_STUDY_VERSION = 'interval-study-v1';
export const INTERVAL_LEVELS = Object.freeze([0.9, 0.95, 0.99]);
export const MAX_INTERVAL_DRAWS = 2_000_000;
export const MAX_INTERVAL_REPETITIONS = 100_000;
export const FIRST_INTERVALS = 100;
const COVERAGE_BAND_CONFIDENCE = 0.95;
const MAX_UINT32 = 0xffff_ffff;

export class IntervalStudyError extends Error {
  constructor(code, message) { super(message); this.name = 'IntervalStudyError'; this.code = code; }
}
const fail = (code, message) => { throw new IntervalStudyError(code, message); };

const METHODS = Object.freeze([
  { id: 'z-known-sigma', sigma: 'known', critical: 'z' },
  { id: 'z-estimated-sigma', sigma: 'estimated', critical: 'z' },
  { id: 'student-t', sigma: 'estimated', critical: 't' },
  { id: 'chebyshev', sigma: 'known', critical: 'chebyshev' },
]);

function validateInput(input) {
  if (!input || typeof input !== 'object') fail('INVALID_INPUT', 'An interval-study specification is required');
  const { distribution, n, repetitions, seed } = input;
  if (!distribution || typeof distribution !== 'object' || !distribution.params || typeof distribution.params !== 'object') {
    fail('INVALID_DISTRIBUTION', 'distribution must specify a supported family and parameters');
  }
  if (!['normal', 'exponential'].includes(distribution.family)) {
    fail('INVALID_DISTRIBUTION', 'family must be normal or exponential');
  }
  if (!Number.isSafeInteger(n) || n < 2) fail('INVALID_INPUT', 'n must be an integer >= 2');
  if (!Number.isSafeInteger(repetitions) || repetitions < FIRST_INTERVALS || repetitions > MAX_INTERVAL_REPETITIONS) {
    fail('INVALID_INPUT', `repetitions must be an integer in [${FIRST_INTERVALS}, ${MAX_INTERVAL_REPETITIONS}]`);
  }
  if (n * repetitions > MAX_INTERVAL_DRAWS) {
    fail('RESOURCE_LIMIT', `n * repetitions must not exceed ${MAX_INTERVAL_DRAWS}`);
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_UINT32) {
    fail('INVALID_SEED', `seed must be an integer in [0, ${MAX_UINT32}]`);
  }

  let model;
  try {
    model = create(distribution.family, distribution.params);
  } catch (error) {
    fail('INVALID_DISTRIBUTION', error instanceof Error ? error.message : 'distribution parameters are invalid');
  }
  if (!Number.isFinite(model.mean) || !Number.isFinite(model.variance) || model.variance <= 0) {
    fail('INVALID_DISTRIBUTION', 'distribution must have finite mean and finite positive variance');
  }
  return { model, distribution, family: distribution.family, n, repetitions, seed };
}

function studentTCdf(x, degreesOfFreedom) {
  if (x === 0) return 0.5;
  const square = x * x;
  const denominator = degreesOfFreedom + square;
  const betaX = degreesOfFreedom / denominator;
  const betaY = square / denominator;
  const tail = 0.5 * betaI(degreesOfFreedom / 2, 0.5, betaX, betaY);
  return x > 0 ? 1 - tail : tail;
}

function studentTCriticalValue(degreesOfFreedom, level) {
  const target = (1 + level) / 2;
  let lower = 0;
  let upper = 1;
  while (studentTCdf(upper, degreesOfFreedom) < target) {
    upper *= 2;
    if (!Number.isFinite(upper)) fail('NUMERIC_FAILURE', 'could not bracket Student t critical value');
  }
  for (let i = 0; i < 100; i++) {
    const middle = lower + (upper - lower) / 2;
    if (studentTCdf(middle, degreesOfFreedom) < target) lower = middle;
    else upper = middle;
  }
  return lower + (upper - lower) / 2;
}

function nominalBinomialBand(repetitions, level, applicable) {
  const binomial = create('binomial', { n: repetitions, p: level });
  return {
    confidenceLevel: COVERAGE_BAND_CONFIDENCE,
    referenceProbability: level,
    lowerHits: binomial.ppf((1 - COVERAGE_BAND_CONFIDENCE) / 2),
    upperHits: binomial.ppf(1 - (1 - COVERAGE_BAND_CONFIDENCE) / 2),
    interpretation: 'Central binomial reference range if true interval coverage equals the nominal level.',
    appliesUnderMethodAssumptions: applicable,
  };
}

function wilsonScoreInterval(successes, trials, methodId, nominalLevel) {
  const confidenceLevel = COVERAGE_BAND_CONFIDENCE;
  const z = standardNormalPpf((1 + confidenceLevel) / 2);
  const z2 = z * z;
  const p = successes / trials;
  const denominator = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denominator;
  const radius = z * Math.sqrt(p * (1 - p) / trials + z2 / (4 * trials * trials)) / denominator;
  return {
    method: 'wilson-score', methodId, nominalLevel, confidenceLevel,
    successes, trials, lower: Math.max(0, center - radius), upper: Math.min(1, center + radius),
  };
}

function methodAssumptions(methodId, family) {
  const normality = family === 'normal' ? 'satisfied-by-specified-model' : 'violated-by-specified-model';
  let coverageGuarantee;
  if (methodId === 'chebyshev') coverageGuarantee = 'at-least-nominal-under-iid-finite-variance';
  else if (family === 'normal' && (methodId === 'z-known-sigma' || methodId === 'student-t')) {
    coverageGuarantee = 'exact-under-specified-normal-model';
  } else if (family === 'normal' && methodId === 'z-estimated-sigma') {
    coverageGuarantee = 'approximate-not-guaranteed';
  } else coverageGuarantee = 'not-guaranteed';

  return {
    normality: methodId === 'chebyshev' ? 'not-required' : normality,
    sampling: 'iid-from-specified-distribution-model',
    sigma: methodId === 'z-estimated-sigma' || methodId === 'student-t' ? 'estimated-from-each-sample' : 'known-from-specified-model',
    coverageGuarantee,
  };
}

function criticalValue(method, level, degreesOfFreedom) {
  if (method.critical === 'z') return standardNormalPpf((1 + level) / 2);
  if (method.critical === 't') return studentTCriticalValue(degreesOfFreedom, level);
  return 1 / Math.sqrt(1 - level);
}

function intervalFor(method, critical, sampleMean, sampleStandardDeviation, sigma, n, level) {
  let halfWidth;
  if (method.id === 'chebyshev') halfWidth = sigma / Math.sqrt(n * (1 - level));
  else {
    const intervalSigma = method.sigma === 'known' ? sigma : sampleStandardDeviation;
    halfWidth = critical * (intervalSigma / Math.sqrt(n));
  }
  const lower = sampleMean - halfWidth;
  const upper = sampleMean + halfWidth;
  if (halfWidth > 0 && (lower === sampleMean || upper === sampleMean)) {
    fail('NUMERIC_RESOLUTION', `positive half-width for ${method.id} is below Float64 resolution at the sample mean`);
  }
  const width = upper - lower;
  if (![lower, upper, width].every(Number.isFinite) || width < 0) {
    fail('NUMERIC_OVERFLOW', `interval for ${method.id} exceeded finite Float64 range`);
  }
  return { lower, upper, width };
}

/**
 * Compare confidence-interval coverage by repeated indexed samples. The explicit distribution
 * descriptor determines which normality claims apply; no normality test is inferred from draws.
 * Observation j of repetition r uses the public sampler at index r*n+j. The binomial band is
 * a separate 95% reference range under exact nominal Bernoulli coverage, not a CI for observed
 * coverage; Chebyshev guarantees at least the requested level, not exactly that hit probability.
 */
export function runIntervalStudy(specification) {
  const { model, distribution, family, n, repetitions, seed } = validateInput(specification);
  const sigma = Math.sqrt(model.variance);
  if (!Number.isFinite(sigma) || sigma <= 0) fail('INVALID_DISTRIBUTION', 'distribution standard deviation must be finite and positive');

  const results = METHODS.map((method) => ({
    id: method.id,
    assumptions: methodAssumptions(method.id, family),
    levels: INTERVAL_LEVELS.map((level) => {
      const exactReferenceApplies = family === 'normal' &&
        (method.id === 'z-known-sigma' || method.id === 'student-t');
      const band = nominalBinomialBand(repetitions, level, exactReferenceApplies);
      return {
        level,
        criticalValue: criticalValue(method, level, n - 1),
        hitCount: 0,
        runningCoverage: new Array(repetitions),
        meanWidth: 0,
        firstIntervals: [],
        nominalBinomialBand: band,
        withinNominalBinomialBand: false,
      };
    }),
  }));
  for (let repetition = 0; repetition < repetitions; repetition++) {
    let mean = 0;
    let m2 = 0;
    let firstValue;
    let hasNonconstantDraws = false;
    for (let observation = 0; observation < n; observation++) {
      const value = model.sample(seed, repetition * n + observation);
      if (!Number.isFinite(value)) fail('NONFINITE_DRAW', `distribution sampler returned a non-finite draw at index ${repetition * n + observation}`);
      if (observation === 0) firstValue = value;
      else if (value !== firstValue) hasNonconstantDraws = true;
      const count = observation + 1;
      const delta = value - mean;
      mean += delta / count;
      const delta2 = value - mean;
      m2 += delta * delta2;
      if (hasNonconstantDraws && m2 === 0) fail('NUMERIC_RESOLUTION', `sample variance underflowed at repetition ${repetition}`);
      if (!Number.isFinite(mean) || !Number.isFinite(m2)) fail('NUMERIC_OVERFLOW', `sample moments overflowed at repetition ${repetition}`);
    }
    const sampleVariance = Math.max(0, m2 / (n - 1));
    if (hasNonconstantDraws && sampleVariance === 0) {
      fail('NUMERIC_RESOLUTION', `sample variance underflowed after degrees-of-freedom scaling at repetition ${repetition}`);
    }
    const sampleStandardDeviation = Math.sqrt(sampleVariance);
    if (!Number.isFinite(sampleStandardDeviation)) fail('NUMERIC_OVERFLOW', `sample standard deviation overflowed at repetition ${repetition}`);
    for (let methodIndex = 0; methodIndex < METHODS.length; methodIndex++) {
      const method = METHODS[methodIndex];
      const methodResult = results[methodIndex];
      for (let levelIndex = 0; levelIndex < INTERVAL_LEVELS.length; levelIndex++) {
        const levelResult = methodResult.levels[levelIndex];
        const { lower, upper, width } = intervalFor(
          method,
          levelResult.criticalValue,
          mean,
          sampleStandardDeviation,
          sigma,
          n,
          levelResult.level,
        );
        const coversMean = lower <= model.mean && model.mean <= upper;
        if (coversMean) levelResult.hitCount++;
        const count = repetition + 1;
        levelResult.runningCoverage[repetition] = levelResult.hitCount / count;
        levelResult.meanWidth = levelResult.meanWidth * ((count - 1) / count) + width / count;
        if (!Number.isFinite(levelResult.meanWidth)) fail('NUMERIC_OVERFLOW', `mean interval width overflowed for ${method.id}`);
        if (repetition < FIRST_INTERVALS) levelResult.firstIntervals.push({ repetition, lower, upper, coversMean });
      }
    }
  }

  for (const method of results) {
    for (const levelResult of method.levels) {
      levelResult.observedCoverage = levelResult.hitCount / repetitions;
      levelResult.observedCoverageWilsonInterval = wilsonScoreInterval(
        levelResult.hitCount, repetitions, method.id, levelResult.level,
      );
      const { lowerHits, upperHits } = levelResult.nominalBinomialBand;
      levelResult.withinNominalBinomialBand = levelResult.hitCount >= lowerHits && levelResult.hitCount <= upperHits;
    }
  }

  return {
    version: INTERVAL_STUDY_VERSION,
    distribution: { family, params: { ...distribution.params } },
    n,
    repetitions,
    seed,
    levels: [...INTERVAL_LEVELS],
    methods: results,
  };
}
