import { create } from '../distributions.mjs';

const EMPTY_REASON = 'sample is empty';

function emptyResult() {
  return Object.freeze({
    status: 'empty',
    n: 0,
    d: null,
    at: null,
    side: null,
    limit: null,
    dPlus: null,
    dMinus: null,
    undefinedReasons: Object.freeze({ d: EMPTY_REASON, at: EMPTY_REASON, side: EMPTY_REASON, limit: EMPTY_REASON, dPlus: EMPTY_REASON, dMinus: EMPTY_REASON }),
  });
}

/**
 * Kolmogorov distance D = sup_x |Fn(x) - F(x)| between the ECDF of a sample and a theoretical CDF.
 *
 * Both functions are right-continuous step/continuous functions, so the supremum is attained at a
 * breakpoint, either at its value or at its left limit. Breakpoints are the distinct sample values
 * (the jumps of Fn) and, for a discrete law (measure 'pmf'), the integer support points between the
 * sample extremes (the jumps of F). Between breakpoints both functions are constant, so the result is exact.
 * Each breakpoint is checked on both sides: the left limit and the value. Ties keep the earliest point.
 *
 * `side` says which function is larger at the maximum ('above': Fn > F, 'below': Fn < F) and `limit`
 * says whether it is reached at the left limit or at the value of the breakpoint `at`.
 *
 * @param {readonly number[]} sample
 * @param {import('../distributions.mjs').Distribution} distribution
 */
export function kolmogorovDistance(sample, distribution) {
  if (!Array.isArray(sample)) throw new TypeError('sample must be an array of finite numbers');
  if (!distribution || typeof distribution.cdf !== 'function') throw new TypeError('distribution must provide cdf');
  for (let i = 0; i < sample.length; i++) {
    if (typeof sample[i] !== 'number' || !Number.isFinite(sample[i])) throw new RangeError(`sample value at index ${i} must be finite`);
  }
  const n = sample.length;
  if (n === 0) return emptyResult();

  const sorted = Float64Array.from(sample).sort();
  const discrete = distribution.measure === 'pmf';
  const cdfLeft = discrete ? (x) => distribution.cdf(Math.ceil(x) - 1) : (x) => distribution.cdf(x);

  let best = { d: -1, at: NaN, side: 'above', limit: 'left' };
  let dPlus = { d: -Infinity, at: NaN, limit: 'left' };
  let dMinus = { d: -Infinity, at: NaN, limit: 'left' };
  const consider = (x, limit, fn, f) => {
    const diff = fn - f;
    if (diff > dPlus.d) dPlus = { d: diff, at: x, limit };
    if (-diff > dMinus.d) dMinus = { d: -diff, at: x, limit };
  };

  let cursor = 0; // number of sample values strictly below the current breakpoint
  const visit = (x) => {
    while (cursor < n && sorted[cursor] < x) cursor++;
    let upper = cursor;
    while (upper < n && sorted[upper] === x) upper++;
    consider(x, 'left', cursor / n, cdfLeft(x));
    consider(x, 'right', upper / n, distribution.cdf(x));
  };

  // Walk the merged, ascending breakpoints without materializing the integer grid.
  let nextInteger = Infinity;
  let lastInteger = -Infinity;
  if (discrete) {
    const support = distribution.support;
    nextInteger = Math.max(support.lower, Math.floor(sorted[0]));
    lastInteger = Math.min(support.upper, Math.ceil(sorted[n - 1]));
  }
  let i = 0;
  while (i < n || nextInteger <= lastInteger) {
    const sampleX = i < n ? sorted[i] : Infinity;
    const integerX = nextInteger <= lastInteger ? nextInteger : Infinity;
    const x = Math.min(sampleX, integerX);
    visit(x);
    if (sampleX === x) while (i < n && sorted[i] === x) i++;
    if (integerX === x) nextInteger++;
  }

  const up = dPlus.d >= dMinus.d;
  best = up
    ? { d: dPlus.d, at: dPlus.at, side: 'above', limit: dPlus.limit }
    : { d: dMinus.d, at: dMinus.at, side: 'below', limit: dMinus.limit };
  return Object.freeze({
    status: 'ok',
    n,
    d: Math.max(0, best.d),
    at: best.at,
    side: best.side,
    limit: best.limit,
    dPlus: Math.max(0, dPlus.d),
    dMinus: Math.max(0, dMinus.d),
    undefinedReasons: Object.freeze({}),
  });
}

/**
 * Reproducible run summary: draw one seeded sample per size from the named distribution
 * (the first n indexed draws of the seed) and store D and its location for every size.
 *
 * @param {{ family: string, params: Record<string, number>, seed: number, sizes: readonly number[] }} options
 */
export function kolmogorovRun({ family, params, seed, sizes }) {
  if (!Array.isArray(sizes) || sizes.length === 0) throw new RangeError('sizes must be a non-empty array');
  const distribution = create(family, params);
  const runs = sizes.map((size) => {
    const result = kolmogorovDistance(Array.from(distribution.sampleMany(seed, size)), distribution);
    return Object.freeze({ n: size, d: result.d, at: result.at, side: result.side, limit: result.limit, status: result.status });
  });
  return Object.freeze({ family, params: Object.freeze({ ...params }), seed, runs: Object.freeze(runs) });
}
