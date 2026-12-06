const VALUE_FIELDS = Object.freeze([
  'mean', 'varianceN', 'varianceNMinus1', 'standardDeviationN', 'standardDeviationNMinus1',
  'median', 'q1', 'q3', 'min', 'max',
]);

function emptySummary() {
  return {
    status: 'empty',
    n: 0,
    mean: null,
    varianceN: null,
    varianceNMinus1: null,
    standardDeviationN: null,
    standardDeviationNMinus1: null,
    median: null,
    q1: null,
    q3: null,
    min: null,
    max: null,
    undefinedReasons: Object.fromEntries(VALUE_FIELDS.map((field) => [field, 'sample is empty'])),
  };
}

/** Hyndman-Fan R-7 linear quantile for a sorted sample. */
function quantile(sorted, probability) {
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  const fraction = position - lower;
  const a = sorted[lower];
  const b = sorted[Math.ceil(position)];
  // A convex combination avoids overflowing the intermediate difference b - a.
  return a * (1 - fraction) + b * fraction;
}

/**
 * Summarize a finite numeric sample without changing its order or contents.
 * Quartiles use R-7 linear interpolation (h = (n - 1)p), common in R and Excel.
 * VarianceN uses divisor n; VarianceNMinus1 is unbiased for i.i.d. draws with finite variance.
 *
 * @param {readonly number[]} sample
 */
export function summarize(sample) {
  if (!Array.isArray(sample)) throw new TypeError('sample must be an array of finite numbers');
  for (let i = 0; i < sample.length; i++) {
    if (typeof sample[i] !== 'number' || !Number.isFinite(sample[i])) {
      throw new RangeError(`sample value at index ${i} must be finite`);
    }
  }
  if (sample.length === 0) return emptySummary();

  // Center at the first value before Welford's update. This preserves small
  // differences in samples with a large common offset.
  const origin = sample[0];
  let centeredMean = 0;
  let sumSquaredDeviations = 0;
  for (let i = 0; i < sample.length; i++) {
    const count = i + 1;
    const centeredValue = sample[i] - origin;
    if (!Number.isFinite(centeredValue)) throw new RangeError(`sample range overflows at index ${i}`);
    const delta = centeredValue - centeredMean;
    centeredMean += delta / count;
    const centeredDelta = centeredValue - centeredMean;
    sumSquaredDeviations += delta * centeredDelta;
    if (!Number.isFinite(sumSquaredDeviations)) throw new RangeError(`sample moments overflow at index ${i}`);
  }

  const n = sample.length;
  const mean = origin + centeredMean;
  if (!Number.isFinite(mean)) throw new RangeError('sample mean exceeds the finite number range');
  const varianceN = Math.max(0, sumSquaredDeviations / n);
  const varianceNMinus1 = n >= 2 ? Math.max(0, sumSquaredDeviations / (n - 1)) : null;
  const sorted = [...sample].sort((a, b) => a - b);
  const undefinedReasons = n >= 2 ? {} : {
    varianceNMinus1: 'requires at least two observations',
    standardDeviationNMinus1: 'requires at least two observations',
  };

  return {
    status: 'ok',
    n,
    mean,
    varianceN,
    varianceNMinus1,
    standardDeviationN: Math.sqrt(varianceN),
    standardDeviationNMinus1: varianceNMinus1 === null ? null : Math.sqrt(varianceNMinus1),
    median: quantile(sorted, 0.5),
    q1: quantile(sorted, 0.25),
    q3: quantile(sorted, 0.75),
    min: sorted[0],
    max: sorted[n - 1],
    undefinedReasons,
  };
}
