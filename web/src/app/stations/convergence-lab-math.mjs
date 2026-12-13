// #258: the Convergence Laboratory. One model (a law, two sample sizes n₁ and n₂, R repetitions, M paths and a seed)
// drives two panels: the LLN panel follows M running means of one growing sample each ("where does one mean go"),
// the CLT panel shows the R sample means at n₁ and at n₂ ("what shape do many means have").
// Pure functions only, so node --test covers them; the screen is convergence-lab.tsx.
//
// One seed for everything: path i of the LLN panel and repetition i of each CLT run draw the same indexed stream
// ((seed + imul(i, 0x9e3779b9)) >>> 0 at indices 0, 1, …), so the CLT run at n₂ extends the run at n₁ with more data
// of the same samples, and the first M means of each run are exactly where the M paths stand at k = n₁ and k = n₂.
import { create } from '../../functional/statistics/distributions.mjs';
import { stepOnScale } from './hotkeys-math.mjs';

/** The laws of the lab, numbered like the app's other law choices (0 normal, 1 uniform, 2 exponential). */
export const LAB_LAWS = Object.freeze([
  Object.freeze({ id: 'normal', tex: 'N(0,\\,1)', law: create('normal', { mu: 0, sigma: 1 }), support: [-Infinity, Infinity] }),
  Object.freeze({ id: 'uniform', tex: 'U(0,\\,1)', law: create('uniform', { a: 0, b: 1 }), support: [0, 1] }),
  Object.freeze({ id: 'exponential', tex: '\\mathrm{Exp}(1)', law: create('exponential', { rate: 1 }), support: [0, Infinity] }),
  Object.freeze({ id: 'bernoulli', tex: '\\mathrm{Bern}(0.2)', law: create('bernoulli', { p: 0.2 }), support: [0, 1] }),
]);

/** Bounds of the model. n · R stays within the CLT module's 2 000 000 draws (400 · 5000). */
export const LAB_LIMITS = Object.freeze({ n: [1, 400], R: [200, 5000], RStep: 100, M: [1, 20] });
export const LAB_DEFAULTS = Object.freeze({ law: 2, n1: 4, n2: 36, R: 2000, M: 12 });

const clampInt = (v, [lo, hi], fallback) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback);

/** The model from address parameters (`law`, `n1`, `n2`, `R`, `M`): unknown keys are ignored, values clamped to the bounds. */
export function labParams(raw = {}) {
  const law = Number.isInteger(raw.law) && raw.law >= 0 && raw.law < LAB_LAWS.length ? raw.law : LAB_DEFAULTS.law;
  const R = clampInt(raw.R, LAB_LIMITS.R, LAB_DEFAULTS.R);
  return {
    law,
    n1: clampInt(raw.n1, LAB_LIMITS.n, LAB_DEFAULTS.n1),
    n2: clampInt(raw.n2, LAB_LIMITS.n, LAB_DEFAULTS.n2),
    R: Math.round(R / LAB_LIMITS.RStep) * LAB_LIMITS.RStep,
    M: clampInt(raw.M, LAB_LIMITS.M, LAB_DEFAULTS.M),
  };
}

/** The sample sizes as a parameter of the projector keys' 1-2-5 scale (#271): 1, 2, 5, 10, 20, 50, 100, 200, 400. */
export const N_SCALE = Object.freeze({ min: LAB_LIMITS.n[0], max: LAB_LIMITS.n[1], step: 1 });

/**
 * ↑ and ↓ in the lab (#271) move n₂, the larger sample of the comparison, one step on the 1-2-5 scale; n₁ stays the
 * reference, so the class sees the ratio √(n₂/n₁) and the length of the LLN paths change together. Returns the model
 * itself when n₂ is already at that end of the scale.
 */
export function stepSampleSize(model, dir) {
  const n2 = stepOnScale(N_SCALE, model.n2, dir > 0 ? 1 : -1);
  return n2 === model.n2 ? model : labParams({ ...model, n2 });
}

/** σ/√n: the theoretical standard deviation of one sample mean. */
export function theoreticalSpread(variance, n) {
  if (!(variance >= 0) || !(n >= 1)) throw new RangeError('variance must be ≥ 0 and n ≥ 1');
  return Math.sqrt(variance / n);
}

/** SD(x̄ at n₁) / SD(x̄ at n₂) in theory: √(n₂/n₁), whatever the law. Four times more data halves the spread. */
export function theoreticalSpreadRatio(n1, n2) {
  if (!(n1 >= 1) || !(n2 >= 1)) throw new RangeError('n1 and n2 must be ≥ 1');
  return Math.sqrt(n2 / n1);
}

/** The observed ratio of two spreads; null when either is missing or the second is not positive. */
export function observedSpreadRatio(sd1, sd2) {
  if (!Number.isFinite(sd1) || !Number.isFinite(sd2) || sd2 <= 0 || sd1 < 0) return null;
  return sd1 / sd2;
}

/** Sample standard deviation (divisor R − 1) of the first `count` values; null for fewer than two. */
export function spreadOf(values, count = values.length) {
  const m = Math.min(count, values.length);
  if (m < 2) return null;
  let mean = 0;
  for (let i = 0; i < m; i++) mean += (values[i] - mean) / (i + 1);
  let ss = 0;
  for (let i = 0; i < m; i++) ss += (values[i] - mean) ** 2;
  return Math.sqrt(ss / (m - 1));
}

/**
 * The comparison the screen reads out: each run's observed and theoretical spread, and the two ratios.
 * `ended` is true only when both runs have all their means; until then the observed ratio is null.
 */
export function spreadComparison({ n1, n2, variance, sd1, sd2, ended = true }) {
  return {
    theorySd: [theoreticalSpread(variance, n1), theoreticalSpread(variance, n2)],
    observedSd: [sd1 ?? null, sd2 ?? null],
    theoryRatio: theoreticalSpreadRatio(n1, n2),
    observedRatio: ended ? observedSpreadRatio(sd1, sd2) : null,
  };
}

/** A ratio as the screen writes it: a whole number stays whole ("2"), otherwise three decimals. */
export function formatRatio(r) {
  if (r == null || !Number.isFinite(r)) return '…';
  const whole = Math.round(r);
  return Math.abs(r - whole) < 1e-9 ? String(whole) : r.toFixed(3);
}

/** The grid index reached when a fraction `reveal` (0…1) of an LLN run is on screen; at least the first point. */
export function revealedIndex(gridLength, reveal) {
  if (gridLength < 1) return -1;
  const r = Math.min(1, Math.max(0, Number.isFinite(reveal) ? reveal : 1));
  return Math.max(0, Math.ceil(r * (gridLength - 1)));
}

/**
 * One line per LLN path for its readout: where the path stands at the last revealed grid point (its final mean once
 * the run is on screen in full) and how far that is from μ.
 */
export function pathSummaries(lln, mu, reveal = 1) {
  const at = revealedIndex(lln.grid.length, reveal);
  const k = lln.grid[at];
  return lln.series.map((s) => {
    const mean = s.means[at];
    return { path: s.path, label: s.path + 1, k, mean, error: Math.abs(mean - mu), final: at === lln.grid.length - 1 };
  });
}

/** The spread of the M path means at the last grid point (sample SD), for the LLN panel's own spread. */
export function pathSpread(lln) {
  return spreadOf(lln.series.map((s) => s.means.at(-1)));
}

/** Histogram as a density over [lo, hi] with `bins` equal bins, from the first `count` values. */
export function meanHistogram(values, lo, hi, bins, count = values.length) {
  if (!(hi > lo) || !Number.isInteger(bins) || bins < 1) throw new RangeError('need hi > lo and a positive integer number of bins');
  const m = Math.min(count, values.length);
  const width = (hi - lo) / bins;
  const counts = new Array(bins).fill(0);
  for (let i = 0; i < m; i++) {
    const v = values[i];
    if (v < lo || v > hi) continue;
    counts[Math.min(bins - 1, Math.floor((v - lo) / width))]++;
  }
  return { edges: counts.map((_, i) => lo + i * width), width, counts, density: counts.map((c) => (m ? c / (m * width) : 0)) };
}

/** The normal approximation N(μ, sd²) as a density polyline over [lo, hi]. */
export function normalCurve(mu, sd, lo, hi, points = 121) {
  const x = [], y = [];
  for (let i = 0; i < points; i++) {
    const v = lo + ((hi - lo) * i) / (points - 1);
    x.push(v);
    y.push(Math.exp(-0.5 * ((v - mu) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI)));
  }
  return { x, y };
}

/** One x range for both runs' means: μ ± 4 of the wider theoretical spread, cut to the law's support. */
export function meansDomain(mu, sds, support = [-Infinity, Infinity]) {
  const wide = Math.max(...sds);
  return [Math.max(support[0], mu - 4 * wide), Math.min(support[1], mu + 4 * wide)];
}

/** Preset scenarios of the lab. Each sets the whole model; the texts come in English and Russian. */
export const CONVERGENCE_PRESETS = Object.freeze([
  Object.freeze({
    id: 'four-times-more-data',
    law: 1, n1: 25, n2: 100, R: 2000, M: 12, seed: 258,
    title: { en: 'Four times more data', ru: 'В четыре раза больше данных' },
    question: {
      en: 'Uniform(0, 1): take n = 100 observations instead of n = 25. How many times narrower does the spread of the sample means get?',
      ru: 'Равномерный закон на [0, 1]: возьмём n = 100 наблюдений вместо n = 25. Во сколько раз уже станет разброс выборочных средних?',
    },
    after: {
      en: 'Four times more data halves the spread: the standard deviation of a mean is σ/√n, so the ratio is √(100/25) = 2, not 4.',
      ru: 'В четыре раза больше данных — разброс вдвое меньше: стандартное отклонение среднего равно σ/√n, поэтому отношение равно √(100/25) = 2, а не 4.',
    },
  }),
  Object.freeze({
    id: 'skewed-law-small-n',
    law: 2, n1: 2, n2: 50, R: 3000, M: 12, seed: 7,
    title: { en: 'A skewed law, small and large n', ru: 'Скошенный закон, малое и большое n' },
    question: {
      en: 'Exponential law: are the means of n = 2 observations already bell-shaped? And the means of n = 50?',
      ru: 'Показательный закон: похожи ли на колокол средние по n = 2 наблюдениям? А по n = 50?',
    },
    after: {
      en: 'At n = 2 the means keep the skew of the exponential law; at n = 50 they are close to the normal approximation.',
      ru: 'При n = 2 средние сохраняют скошенность показательного закона; при n = 50 они близки к нормальному приближению.',
    },
  }),
]);

/** The preset with this id, or null. */
export const findPreset = (id) => (id ? CONVERGENCE_PRESETS.find((p) => p.id === id) ?? null : null);
