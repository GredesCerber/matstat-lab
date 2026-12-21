/**
 * #290: scientific previews on the home destinations. A station's card shows a compact snapshot of one completed run:
 * the user's own last run of that station, or, without one, a clearly labelled demo run of the station's own seeded
 * kernel (seed 2048, the seed a station opens with). Pure functions, no DOM and no storage: the browser side is
 * preview-store.ts (localStorage) and preview-worker.ts (demo runs off the main thread); node --test covers this file.
 *
 * A snapshot is bounded by construction: at most `PREVIEW_LIMITS.points` values per mark series, a few series per
 * family, short labels, and a size cap on the stored JSON. The cache under `PREVIEW_STORAGE_KEY` keeps at most one
 * snapshot per station and at most `PREVIEW_LIMITS.stations` stations; it is written when a run completes, never per
 * frame, and every record is checked again when it is read (schema version, station, kernel version, sizes, numbers).
 */
import { mathToPlain } from '../math-text.mjs';

export const PREVIEW_STORAGE_KEY = 'statum-lab:previews:v1';
export const PREVIEW_SCHEMA = 1;
export const PREVIEW_LIMITS = Object.freeze({
  stations: 40,
  points: 64,
  lines: 3,
  levels: 3,
  rules: 4,
  bars: 24,
  intervals: 24,
  segments: 2,
  label: 160,
  short: 40,
  params: 40,
  texts: 4,
  text: 200,
  value: 80,
  recordBytes: 6144,
  totalBytes: 98304,
});
/** The seed a demo runs with: the seed a station opens with (app.tsx DEFAULT_SEED), so the demo is reproducible there. */
export const DEMO_SEED = 2048;
/** A demo caps the replicate counts R and reps at this value (and says so on the card), so it stays a small run. */
export const DEMO_REPLICATES = 500;
export const PREVIEW_FAMILIES = Object.freeze(['histogram', 'line', 'scatter', 'flow', 'intervals', 'regions']);

/**
 * The output version of every kernel a station uses (`meta.version`, 1 when absent; see kernel-version.mjs), known
 * without loading the kernel, so the home can reject a snapshot recorded by an older kernel. The convergence
 * laboratory (#258) has no kernel; its version is the shared CLT sampler's. tests/unit/preview-snapshot-290.test.mjs
 * fails when this list disagrees with the kernels.
 */
export const PREVIEW_KERNEL_VERSIONS = Object.freeze({
  'lecture-combinatorics': 1,
  'lecture-outcome-space': 1,
  'lecture-conditional-bayes': 1,
  'lecture-geometric-probability': 1,
  'lecture-bernoulli-approximations': 1,
  'lecture-distribution-explorer': 1,
  'lecture-random-vectors': 1,
  'lecture-limit-theorems': 1,
  'lecture-sampling-goodness-of-fit': 1,
  'lecture-estimation-intervals': 1,
  'lecture-hypothesis-tests': 1,
  'scene-module-host': 1,
  'lab:convergence': 1,
});

const sym = (en, ru = en) => ({ en, ru });
/**
 * Per station: the family of marks its card draws, and the readouts (in order of preference) whose value the card
 * leads with, each with a short symbol for the small card (the readout's own label is kept for the accessible name).
 * A readout key may be a pattern, for readouts whose key carries the chosen method. Without a match the card takes the
 * run's first numeric readout.
 */
export const STATION_PREVIEWS = Object.freeze({
  urn: { family: 'flow', keys: [['pmode', sym('P(mode)', 'P(моды)')], ['mean', sym('mean')]] },
  events: { family: 'line', keys: [['event', sym('m/n')]] },
  combinatorics: { family: 'flow', keys: [['count', sym('N')]] },
  conditional: { family: 'line', keys: [['pAgB', sym('P(A|B)')]] },
  'bayes-tree': { family: 'flow', keys: [['pA', sym('P(A)')]] },
  frequency: { family: 'line', keys: [['final', sym('m/n')]] },
  darts: { family: 'line', keys: [['radius', sym('long chords', 'длинные хорды')], [/^(hit|freq|share|pi)/, null]] },
  bayes: { family: 'flow', keys: [['pAgB', sym('P(A|B)')], ['pA', sym('P(A)')]] },
  bernoulli: { family: 'histogram', keys: [['pk', sym('Pₙ(k)')], ['range', sym('P(range)', 'P(отрезка)')]] },
  distribution: { family: 'histogram', keys: [['mean', sym('x̄')]] },
  cdf: { family: 'flow', keys: [['F', sym('F(x)')]] },
  moments: { family: 'histogram', keys: [['mean', sym('x̄')]] },
  balance: { family: 'flow', keys: [['mean', sym('Mξ')]] },
  transform: { family: 'histogram', keys: [['mean', sym('Mη')]] },
  scatter: { family: 'scatter', keys: [['r', sym('r')]] },
  convolution: { family: 'histogram', keys: [['mean', sym('mean of sum', 'среднее суммы')]] },
  lln: { family: 'line', keys: [['final', sym('x̄ₙ')]] },
  clt: { family: 'histogram', keys: [['within1', sym('P(|Z|≤1)')], ['ks', sym('Dₙ')]] },
  charfn: { family: 'line', keys: [['re', sym('Re φ̂(t)')]] },
  'convergence-lab': { family: 'histogram', keys: [['sd2', sym('SD of x̄', 'СКО x̄')]] },
  sample: { family: 'histogram', keys: [['mean', sym('x̄')]] },
  fit: { family: 'line', keys: [['dn', sym('Dₙ')]] },
  estimation: { family: 'histogram', keys: [['bias-n', sym('bias s²ₙ', 'смещение s²ₙ')], [/^bias/, null]] },
  // The demo opens the interval ladder (view 1): its rows are the intervals; view 0 plots coverage against n.
  confidence: { family: 'intervals', demo: { view: 1 }, keys: [['coverage-t-mean', sym('coverage', 'накрытие')], [/^coverage-/, sym('coverage', 'накрытие')]] },
  testing: { family: 'regions', keys: [['power', sym('1 − β')], ['type1', sym('α̂')]] },
  homogeneity: { family: 'regions', keys: [['rejection-rate', sym('α̂')]] },
  'contract-fixture': { family: 'line', keys: [['freq', sym('m/n')]] },
});

// ---------------------------------------------------------------- small helpers

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Four significant digits: a picture needs no more, and the stored record stays small. */
export const r4 = (v) => (v === 0 ? 0 : Number(v.toPrecision(4)));
const clip = (s, n) => (typeof s === 'string' ? (s.length > n ? s.slice(0, n - 1) + '…' : s) : null);
const plain = (s) => (typeof s === 'string' ? mathToPlain(s).replace(/\s+/g, ' ').trim() : '');
const seriesOk = (s) => s && Array.isArray(s.x) && Array.isArray(s.y) && s.x.length === s.y.length && s.x.length > 0;

/** Averages runs of neighbouring values so that at most `max` remain (a histogram keeps its shape and its scale). */
export function rebin(values, max = PREVIEW_LIMITS.points) {
  if (values.length <= max) return values.slice();
  const group = Math.ceil(values.length / max);
  const out = [];
  for (let i = 0; i < values.length; i += group) {
    const part = values.slice(i, i + group);
    out.push(part.reduce((a, b) => a + b, 0) / part.length);
  }
  return out;
}
/** Sums runs of neighbouring values so that at most `max` remain (probabilities keep their total). */
function rebinSum(values, max) {
  if (values.length <= max) return values.slice();
  const group = Math.ceil(values.length / max);
  const out = [];
  for (let i = 0; i < values.length; i += group) out.push(values.slice(i, i + group).reduce((a, b) => a + (finite(b) ? b : 0), 0));
  return out;
}
/** The series' value at x: linear between its points, a step for an empirical CDF, null outside its range. */
function valueAt(series, x) {
  const xs = series.x, ys = series.y;
  if (!(x >= Math.min(xs[0], xs[xs.length - 1]) - 1e-12 && x <= Math.max(xs[0], xs[xs.length - 1]) + 1e-12)) return null;
  let i = 0;
  while (i < xs.length - 2 && xs[i + 1] < x) i++;
  if (series.kind === 'ecdf') {
    let j = -1;
    for (let k = 0; k < xs.length && xs[k] <= x; k++) j = k;
    return j < 0 ? 0 : ys[j];
  }
  const x0 = xs[i], x1 = xs[Math.min(i + 1, xs.length - 1)];
  const y0 = ys[i], y1 = ys[Math.min(i + 1, xs.length - 1)];
  if (!finite(y0) || !finite(y1)) return finite(y0) ? y0 : finite(y1) ? y1 : null;
  return x1 === x0 ? y0 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}
const grid = (lo, hi, count) => Array.from({ length: count }, (_, i) => (count === 1 ? lo : lo + ((hi - lo) * i) / (count - 1)));
const rangeOf = (values) => {
  const v = values.filter(finite);
  return v.length ? [Math.min(...v), Math.max(...v)] : null;
};
const isLevel = (s) => s.x.length === 2 && finite(s.y[0]) && s.y[0] === s.y[1];

// ---------------------------------------------------------------- marks per family

/** The bins of the first histogram (or probability bars), with the reference curve sampled at the bin centres. */
function histogramMarks(result) {
  const hist = result.series.find((s) => s.kind === 'hist' && seriesOk(s) && s.x.length >= 2)
    ?? result.series.find((s) => (s.kind === 'pmf' || s.kind === 'bar') && seriesOk(s) && s.x.length >= 2);
  if (!hist || !hist.y.every(finite)) return null;
  const bins = rebin(hist.y);
  const centres = rebin(hist.x);
  const [x0, x1] = [hist.x[0], hist.x[hist.x.length - 1]];
  const ref = result.series.find((s) => s !== hist && s.tone === 'signal' && (s.kind === 'pdf' || s.kind === 'pmf' || s.kind === 'line') && seriesOk(s) && s.x.length > 2)
    ?? result.series.find((s) => s !== hist && (s.kind === 'pdf' || s.kind === 'pmf') && seriesOk(s) && s.x.length > 2);
  const out = { lo: r4(x0), hi: r4(x1), bins: bins.map(r4) };
  if (ref) out.ref = centres.map((x) => { const v = valueAt(ref, x); return finite(v) ? r4(Math.max(0, v)) : 0; });
  const rules = result.series
    .filter((s) => s.kind === 'rule' && (s.tone === 'signal' || s.tone === 'accent') && Array.isArray(s.x))
    .flatMap((s) => s.x)
    .filter(finite)
    .slice(0, PREVIEW_LIMITS.rules);
  if (rules.length) out.rules = rules.map(r4);
  return out;
}

/** Up to three observed paths sampled on one grid, with the reference levels (or a reference curve). */
function lineMarks(result) {
  const observed = result.series
    .filter((s) => (s.kind === 'line' || s.kind === 'ecdf') && s.tone !== 'signal' && seriesOk(s) && s.x.length >= 3 && s.y.some(finite))
    .sort((a, b) => (b.tone === 'accent') - (a.tone === 'accent'))
    .slice(0, PREVIEW_LIMITS.lines);
  if (!observed.length) return null;
  const range = rangeOf(observed.flatMap((s) => [s.x[0], s.x[s.x.length - 1]]));
  if (!range || range[0] === range[1]) return null;
  const xs = grid(range[0], range[1], Math.min(PREVIEW_LIMITS.points, Math.max(...observed.map((s) => s.x.length))));
  const lines = observed.map((s) => xs.map((x) => { const v = valueAt(s, x); return finite(v) ? r4(v) : null; }));
  const out = { lo: r4(range[0]), hi: r4(range[1]), lines };
  // A log₁₀ axis: flagged by the chart, or named in its title (the frequency and LLN charts plot lg n).
  if (result.axes?.log?.x || /\\(lg|log)\b/.test(result.axes?.x ?? '')) out.log = 1;
  const signal = result.series.filter((s) => s.tone === 'signal' && seriesOk(s));
  const levels = signal.filter((s) => s.kind === 'line' && isLevel(s)).map((s) => s.y[0]);
  if (!levels.length) levels.push(...result.series.filter((s) => s.kind === 'line' && s.tone === 'muted' && seriesOk(s) && isLevel(s)).map((s) => s.y[0]));
  if (levels.length) out.levels = levels.slice(0, PREVIEW_LIMITS.levels).map(r4);
  const curve = signal.find((s) => (s.kind === 'line' || s.kind === 'cdf' || s.kind === 'pdf') && s.x.length > 2);
  if (curve) out.ref = xs.map((x) => { const v = valueAt(curve, x); return finite(v) ? r4(v) : null; });
  return out;
}

/** The first points of the cloud (the draws are independent, so the first ones are a fair subsample), its frame and the lines through it. */
function scatterMarks(result) {
  const clouds = result.series.filter((s) => s.kind === 'points' && seriesOk(s) && s.x.length >= 8).slice(0, 4);
  if (!clouds.length) return null;
  const total = clouds.reduce((a, s) => a + s.x.length, 0);
  const xr = rangeOf(clouds.flatMap((s) => s.x)), yr = rangeOf(clouds.flatMap((s) => s.y));
  if (!xr || !yr) return null;
  const pts = [];
  clouds.forEach((s, c) => {
    const take = Math.max(1, Math.round((PREVIEW_LIMITS.points * s.x.length) / total));
    for (let i = 0; i < s.x.length && i < take && pts.length < PREVIEW_LIMITS.points * 3; i++) {
      if (finite(s.x[i]) && finite(s.y[i])) pts.push(r4(s.x[i]), r4(s.y[i]), c);
    }
  });
  const out = { x: [r4(xr[0]), r4(xr[1])], y: [r4(yr[0]), r4(yr[1])], pts: pts.slice(0, PREVIEW_LIMITS.points * 3), total };
  const segments = result.series
    .filter((s) => s.kind === 'line' && s.x.length === 2 && (s.tone === 'signal' || s.tone === 'accent') && seriesOk(s) && s.x.every(finite) && s.y.every(finite))
    .slice(0, PREVIEW_LIMITS.segments)
    .map((s) => [s.x[0], s.y[0], s.x[1], s.y[1]].map(r4));
  if (segments.length) out.segments = segments;
  return out;
}

/** Probability bars: the exact law, the observed shares over it, and the bars an accent series picks out. */
function flowMarks(result) {
  const series = result.series.filter((s) => seriesOk(s) && s.x.length >= 2 && s.y.every((v) => v == null || finite(v)));
  const exact = series.find((s) => s.tone === 'signal' && (s.kind === 'pmf' || s.kind === 'bar' || s.kind === 'points'))
    ?? series.find((s) => s.kind === 'pmf' && (s.tone === undefined || s.tone === 'default'))
    ?? series.find((s) => s.kind === 'pmf' && s.tone === 'accent')
    ?? series.find((s) => (s.kind === 'pmf' || s.kind === 'bar'));
  if (exact) {
    const same = (s) => s !== exact && s.x.length === exact.x.length && s.x.every((x, i) => Math.abs(x - exact.x[i]) < 1e-9);
    const observed = series.find((s) => same(s) && (s.kind === 'points' || s.kind === 'hist' || s.kind === 'pmf') && s.tone !== 'accent')
      ?? series.find((s) => same(s) && s.kind === 'points');
    const pick = series.find((s) => same(s) && s !== observed && s.kind === 'pmf' && s.tone === 'accent');
    const out = { bars: rebinSum(exact.y.map((v) => (finite(v) ? v : 0)), PREVIEW_LIMITS.bars).map(r4), at: rebin(exact.x, PREVIEW_LIMITS.bars).map(r4) };
    if (observed) out.observed = rebinSum(observed.y.map((v) => (finite(v) ? v : 0)), PREVIEW_LIMITS.bars).map(r4);
    if (pick) out.picked = rebinSum(pick.y.map((v) => (finite(v) && v > 0 ? 1 : 0)), PREVIEW_LIMITS.bars).map((v) => (v > 0 ? 1 : 0));
    return out;
  }
  // No law on the chart (the Bayes station's outcome square): the run's probabilities, exact against simulated.
  const probs = result.readouts
    .filter((r) => finite(r.theory) && finite(r.observed) && r.theory >= 0 && r.theory <= 1 && r.observed >= 0 && r.observed <= 1)
    .slice(0, 8);
  if (probs.length < 2) return null;
  return { bars: probs.map((r) => r4(r.theory)), observed: probs.map((r) => r4(r.observed)), names: probs.map((r) => (typeof r.label === 'string' && r.label.length <= 80 ? r.label : String(r.key).slice(0, 80))) };
}

/** Confidence intervals around the truth, each marked as covering it or not: the ladder's rows, else the traced ones. */
function intervalMarks(result) {
  const rep = result.replicate && result.replicate.kind === 'interval' ? result.replicate : null;
  const count = rep && finite(rep.hits) && finite(rep.total) ? { hits: rep.hits, total: rep.total } : { hits: null, total: null };
  const rows = [];
  for (const s of result.series.filter((x) => x.kind === 'segment' && seriesOk(x) && Array.isArray(x.x2))) {
    for (let i = 0; i < s.x.length; i++) {
      if (finite(s.x[i]) && finite(s.x2[i])) rows.push({ row: finite(s.y[i]) ? s.y[i] : i, item: [r4(Math.min(s.x[i], s.x2[i])), r4(Math.max(s.x[i], s.x2[i])), s.tone === 'accent' ? 0 : 1] });
    }
  }
  const truthRule = result.series.find((s) => s.kind === 'rule' && s.tone === 'signal' && finite(s.x?.[0]))?.x[0];
  const truth = rep && finite(rep.truth) ? rep.truth : truthRule;
  if (rows.length && finite(truth)) {
    rows.sort((a, b) => a.row - b.row);
    return { truth: r4(truth), items: rows.slice(0, PREVIEW_LIMITS.intervals).map((r) => r.item), ...count };
  }
  if (rep && Array.isArray(rep.traces) && finite(rep.truth)) {
    const items = rep.traces.filter((t) => finite(t.lower) && finite(t.upper)).slice(0, PREVIEW_LIMITS.intervals)
      .map((t) => [r4(t.lower), r4(t.upper), t.covers ? 1 : 0]);
    if (items.length) return { truth: r4(rep.truth), items, ...count };
  }
  return null;
}

/** The statistic's law with its critical region shaded, the simulated statistics over it and the observed value. */
function regionMarks(result) {
  const curve = result.series.find((s) => s.tone === 'signal' && (s.kind === 'pdf' || s.kind === 'line') && seriesOk(s) && s.x.length > 2);
  const hist = result.series.find((s) => s.kind === 'hist' && seriesOk(s) && s.x.length >= 2);
  const base = hist ?? curve;
  if (!base) return null;
  const lo = hist ? hist.x[0] : curve.x[0], hi = hist ? hist.x[hist.x.length - 1] : curve.x[curve.x.length - 1];
  if (!(finite(lo) && finite(hi) && hi > lo)) return null;
  const xs = hist ? rebin(hist.x) : grid(lo, hi, PREVIEW_LIMITS.points);
  const bands = result.series.filter((s) => s.kind === 'band' && s.tone === 'accent' && seriesOk(s) && Array.isArray(s.y2)
    && s.y2.some((v, i) => finite(v) && finite(s.y[i]) && v - s.y[i] > 1e-12));
  const cuts = result.series.filter((s) => s.kind === 'rule' && s.tone === 'accent').flatMap((s) => s.x ?? []).filter(finite).sort((a, b) => a - b);
  let inRegion;
  if (bands.length) {
    inRegion = (x) => bands.some((b) => x >= Math.min(...b.x) && x <= Math.max(...b.x));
  } else if (cuts.length >= 2) {
    inRegion = (x) => x <= cuts[0] || x >= cuts[cuts.length - 1];
  } else if (cuts.length === 1) {
    inRegion = (x) => x >= cuts[0];
  } else return null;
  const out = { lo: r4(lo), hi: r4(hi), region: xs.map((x) => (inRegion(x) ? 1 : 0)) };
  if (hist) out.bins = rebin(hist.y.map((v) => (finite(v) ? v : 0))).map(r4);
  if (curve) out.ref = xs.map((x) => { const v = valueAt(curve, x); return finite(v) ? r4(Math.max(0, v)) : 0; });
  const boundaries = bands.length
    ? bands.flatMap((b) => [Math.min(...b.x), Math.max(...b.x)]).filter((x) => x > lo + 1e-9 && x < hi - 1e-9)
    : cuts;
  if (boundaries.length) out.cuts = boundaries.slice(0, PREVIEW_LIMITS.rules).map(r4);
  const marker = result.series.find((s) => s.kind === 'rule' && (s.tone === 'default' || s.tone === 'muted' || s.tone === undefined) && finite(s.x?.[0]));
  if (marker) out.marker = r4(marker.x[0]);
  const d = result.decisions;
  if (d && Array.isArray(d.reject)) out.rejected = [d.reject.filter(Boolean).length, d.reject.length];
  return out;
}

const extractors = { histogram: histogramMarks, line: lineMarks, scatter: scatterMarks, flow: flowMarks, intervals: intervalMarks, regions: regionMarks };

/** The marks of a result for a family, falling back to the next family that the result can show; null when none can. */
export function previewMarks(result, family) {
  if (!result || !Array.isArray(result.series) || !Array.isArray(result.readouts)) return null;
  for (const f of [family, 'histogram', 'line', 'flow', 'scatter', 'regions', 'intervals']) {
    const fn = extractors[f];
    if (!fn) continue;
    try {
      const marks = fn(result);
      if (marks) return { family: f, marks };
    } catch {
      /* a result this family cannot read: try the next */
    }
  }
  return null;
}

/** The readout the card leads with: the station's preferred one, else the first numeric readout. */
export function previewValue(stationId, readouts) {
  const usable = (r) => r && (finite(r.observed) || (typeof r.observed === 'string' && !/\$/.test(r.observed) && r.observed.length <= PREVIEW_LIMITS.value));
  for (const [key, short] of STATION_PREVIEWS[stationId]?.keys ?? []) {
    const r = readouts.find((x) => (key instanceof RegExp ? key.test(x.key) : x.key === key) && usable(x));
    if (r) return valueOf(r, short);
  }
  const r = readouts.find((x) => finite(x.observed));
  return r ? valueOf(r, null) : null;
}
const valueOf = (r, short) => ({
  key: String(r.key).slice(0, PREVIEW_LIMITS.short),
  label: clip(r.label, PREVIEW_LIMITS.label) ?? '',
  ...(short ? { short } : {}),
  observed: finite(r.observed) ? r.observed : clip(r.observed, PREVIEW_LIMITS.value),
  theory: finite(r.theory) ? r.theory : null,
});

/** The model a run compares with: its reference series (signal tone) as the kernel labels it. */
export function previewModel(result) {
  const named = result.series.filter((x) => x.tone === 'signal' && typeof x.label === 'string' && x.label.trim() && x.label.length <= PREVIEW_LIMITS.label);
  const s = named.find((x) => x.kind !== 'band' && x.kind !== 'rule') ?? named[0];
  return s ? s.label : null;
}

// ---------------------------------------------------------------- parameters and sizes

/** Whether a declared parameter applies under the current parameters (kernel-contract.ts `applies`). */
export function applies(when, params) {
  if (!when) return true;
  if (Array.isArray(when)) return when.some((w) => applies(w, params));
  return Object.entries(when).every(([k, vs]) => vs.includes(params[k]));
}
/** The sizes a card names: the sample size (n or N) and the replicate count (R or reps), those the run uses. */
export function previewSizes(declared, params) {
  const live = declared.filter((p) => applies(p.when, params) && finite(params[p.key]));
  const out = [];
  const sample = live.find((p) => p.key === 'n') ?? live.find((p) => p.key === 'N');
  if (sample) out.push({ key: sample.key, value: params[sample.key] });
  const reps = live.find((p) => p.key === 'R') ?? live.find((p) => p.key === 'reps');
  if (reps) out.push({ key: reps.key, value: params[reps.key] });
  return out;
}
/**
 * A demo's parameters: the station's defaults, with the replicate counts capped at `DEMO_REPLICATES` and the station's
 * own demo choices (`STATION_PREVIEWS[id].demo`, kept inside each parameter's range).
 */
export function demoParams(declared, stationId) {
  const out = {};
  const pick = STATION_PREVIEWS[stationId]?.demo ?? {};
  for (const p of declared) {
    const lo = Math.min(p.min, p.max), hi = Math.max(p.min, p.max);
    let v = p.default;
    if ((p.key === 'R' || p.key === 'reps') && v > DEMO_REPLICATES) v = Math.max(lo, DEMO_REPLICATES);
    if (finite(pick[p.key]) && pick[p.key] >= lo && pick[p.key] <= hi) v = pick[p.key];
    out[p.key] = v;
  }
  return out;
}

// ---------------------------------------------------------------- the snapshot

/**
 * A compact snapshot of one completed run, or null when the run gives no picture. `provenance` is 'run' for the user's
 * own run and 'demo' for the seeded demo; `version` is the kernel's output version (meta.version, 1 when absent).
 */
export function buildSnapshot({ station, kernel, version, seed, params, texts = {}, declared = [], result, provenance, at = Date.now() }) {
  if (!Object.hasOwn(STATION_PREVIEWS, station)) return null;
  const family = STATION_PREVIEWS[station]?.family ?? 'histogram';
  const picture = previewMarks(result, family);
  if (!picture) return null;
  const numeric = Object.entries(params ?? {}).filter(([, v]) => finite(v)).slice(0, PREVIEW_LIMITS.params);
  const typed = Object.entries(texts ?? {}).filter(([, v]) => typeof v === 'string' && v.length <= PREVIEW_LIMITS.text).slice(0, PREVIEW_LIMITS.texts);
  const snap = {
    v: PREVIEW_SCHEMA,
    station,
    kernel,
    kv: Number.isInteger(version) && version > 0 ? version : 1,
    provenance,
    seed: seed >>> 0,
    params: Object.fromEntries(numeric),
    ...(typed.length ? { texts: Object.fromEntries(typed) } : {}),
    sizes: previewSizes(declared, params ?? {}),
    model: previewModel(result),
    value: previewValue(station, result.readouts),
    family: picture.family,
    marks: picture.marks,
    at: Math.round(at),
  };
  return checkSnapshot(snap) ? snap : null;
}

/** The convergence laboratory's snapshot (#258): the R sample means at n₂ against N(μ, σ/√n₂), and their spread. */
export function labSnapshot({ seed, params, means, mu, sigma, n, provenance, at = Date.now() }) {
  const values = Array.from(means ?? []).filter(finite);
  if (values.length < 2 || !(sigma > 0) || !(n >= 1)) return null;
  const sd = sigma / Math.sqrt(n);
  const lo = mu - 4 * sd, hi = mu + 4 * sd, k = 24, w = (hi - lo) / k;
  const counts = new Array(k).fill(0);
  for (const v of values) { const b = Math.floor((v - lo) / w); if (b >= 0 && b < k) counts[b]++; }
  const centres = counts.map((_, i) => lo + (i + 0.5) * w);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sdObserved = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1));
  const density = (x) => Math.exp(-(((x - mu) / sd) ** 2) / 2) / (sd * Math.sqrt(2 * Math.PI));
  const snap = {
    v: PREVIEW_SCHEMA,
    station: 'convergence-lab',
    kernel: 'lab:convergence',
    kv: PREVIEW_KERNEL_VERSIONS['lab:convergence'],
    provenance,
    seed: seed >>> 0,
    params: Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => finite(v)).slice(0, PREVIEW_LIMITS.params)),
    sizes: [{ key: 'n', value: n }, { key: 'R', value: values.length }],
    model: `$N(\\mu,\\, \\sigma/\\sqrt{n})$, $n = ${n}$`,
    value: { key: 'sd2', label: `SD of the ${values.length} sample means at $n = ${n}$`, short: sym('SD of x̄', 'СКО x̄'), observed: sdObserved, theory: sd },
    family: 'histogram',
    marks: { lo: r4(lo + w / 2), hi: r4(hi - w / 2), bins: counts.map((c) => r4(c / (values.length * w))), ref: centres.map((x) => r4(density(x))) },
    at: Math.round(at),
  };
  return checkSnapshot(snap) ? snap : null;
}

// ---------------------------------------------------------------- checking what is read back

const numbers = (a, max, { nulls = false } = {}) => Array.isArray(a) && a.length <= max && a.every((v) => finite(v) || (nulls && v === null));
const flags = (a, max) => Array.isArray(a) && a.length <= max && a.every((v) => v === 0 || v === 1);
const short = (s) => s == null || (isObject(s) && typeof s.en === 'string' && typeof s.ru === 'string' && s.en.length <= PREVIEW_LIMITS.short && s.ru.length <= PREVIEW_LIMITS.short);

function marksOk(family, m) {
  if (!isObject(m)) return false;
  const P = PREVIEW_LIMITS.points;
  switch (family) {
    case 'histogram':
      return finite(m.lo) && finite(m.hi) && numbers(m.bins, P) && m.bins.length >= 2
        && (m.ref === undefined || (numbers(m.ref, P) && m.ref.length === m.bins.length))
        && (m.rules === undefined || numbers(m.rules, PREVIEW_LIMITS.rules));
    case 'line':
      return finite(m.lo) && finite(m.hi) && Array.isArray(m.lines) && m.lines.length >= 1 && m.lines.length <= PREVIEW_LIMITS.lines
        && m.lines.every((l) => numbers(l, P, { nulls: true }) && l.length >= 2 && l.length === m.lines[0].length)
        && (m.levels === undefined || numbers(m.levels, PREVIEW_LIMITS.levels))
        && (m.ref === undefined || (numbers(m.ref, P, { nulls: true }) && m.ref.length === m.lines[0].length))
        && (m.log === undefined || m.log === 1);
    case 'scatter':
      return numbers(m.x, 2) && m.x.length === 2 && numbers(m.y, 2) && m.y.length === 2 && numbers(m.pts, P * 3) && m.pts.length % 3 === 0 && m.pts.length >= 3
        && finite(m.total)
        && (m.segments === undefined || (Array.isArray(m.segments) && m.segments.length <= PREVIEW_LIMITS.segments && m.segments.every((s) => numbers(s, 4) && s.length === 4)));
    case 'flow':
      return numbers(m.bars, PREVIEW_LIMITS.bars) && m.bars.length >= 2
        && (m.at === undefined || (numbers(m.at, PREVIEW_LIMITS.bars) && m.at.length === m.bars.length))
        && (m.observed === undefined || (numbers(m.observed, PREVIEW_LIMITS.bars) && m.observed.length === m.bars.length))
        && (m.picked === undefined || (flags(m.picked, PREVIEW_LIMITS.bars) && m.picked.length === m.bars.length))
        && (m.names === undefined || (Array.isArray(m.names) && m.names.length === m.bars.length && m.names.every((s) => typeof s === 'string' && s.length <= 80)));
    case 'intervals':
      return finite(m.truth) && Array.isArray(m.items) && m.items.length >= 1 && m.items.length <= PREVIEW_LIMITS.intervals
        && m.items.every((it) => Array.isArray(it) && it.length === 3 && finite(it[0]) && finite(it[1]) && (it[2] === 0 || it[2] === 1))
        && (m.hits === null || finite(m.hits)) && (m.total === null || finite(m.total));
    case 'regions':
      return finite(m.lo) && finite(m.hi) && flags(m.region, P) && m.region.length >= 2
        && (m.bins === undefined || (numbers(m.bins, P) && m.bins.length === m.region.length))
        && (m.ref === undefined || (numbers(m.ref, P) && m.ref.length === m.region.length))
        && (m.cuts === undefined || numbers(m.cuts, PREVIEW_LIMITS.rules))
        && (m.marker === undefined || finite(m.marker))
        && (m.rejected === undefined || (numbers(m.rejected, 2) && m.rejected.length === 2));
    default:
      return false;
  }
}

/** Whether a record is a well-formed snapshot of this schema, within every size limit. */
export function checkSnapshot(s) {
  if (!isObject(s) || s.v !== PREVIEW_SCHEMA) return false;
  if (typeof s.station !== 'string' || !Object.hasOwn(STATION_PREVIEWS, s.station)) return false;
  if (typeof s.kernel !== 'string' || !Object.hasOwn(PREVIEW_KERNEL_VERSIONS, s.kernel)) return false;
  if (!Number.isInteger(s.kv) || s.kv < 1) return false;
  if (s.provenance !== 'run' && s.provenance !== 'demo') return false;
  if (!Number.isInteger(s.seed) || s.seed < 0 || s.seed > 0xffffffff) return false;
  if (!isObject(s.params) || Object.keys(s.params).length > PREVIEW_LIMITS.params || !Object.values(s.params).every(finite)) return false;
  if (s.texts !== undefined && (!isObject(s.texts) || Object.keys(s.texts).length > PREVIEW_LIMITS.texts
    || !Object.values(s.texts).every((v) => typeof v === 'string' && v.length <= PREVIEW_LIMITS.text))) return false;
  if (!Array.isArray(s.sizes) || s.sizes.length > 2 || !s.sizes.every((z) => isObject(z) && typeof z.key === 'string' && z.key.length <= 8 && finite(z.value))) return false;
  if (s.model !== null && (typeof s.model !== 'string' || s.model.length > PREVIEW_LIMITS.label)) return false;
  const v = s.value;
  if (v !== null && !(isObject(v) && typeof v.key === 'string' && typeof v.label === 'string' && v.label.length <= PREVIEW_LIMITS.label && short(v.short)
    && (finite(v.observed) || (typeof v.observed === 'string' && v.observed.length <= PREVIEW_LIMITS.value)) && (v.theory === null || finite(v.theory)))) return false;
  if (!PREVIEW_FAMILIES.includes(s.family) || !marksOk(s.family, s.marks)) return false;
  if (!finite(s.at)) return false;
  return JSON.stringify(s).length <= PREVIEW_LIMITS.recordBytes;
}

/**
 * The snapshots of the stored cache that may be shown: well formed, of this schema, recorded by the current kernel
 * version, one per station. A corrupt, oversized or unknown-version cache reads as empty; a bad record is dropped alone.
 */
export function parsePreviewCache(text, versions = PREVIEW_KERNEL_VERSIONS) {
  const out = {};
  if (typeof text !== 'string' || !text || text.length > PREVIEW_LIMITS.totalBytes) return out;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return out;
  }
  if (!isObject(data) || data.v !== PREVIEW_SCHEMA || !isObject(data.stations)) return out;
  const entries = Object.entries(data.stations).slice(0, PREVIEW_LIMITS.stations);
  for (const [id, snap] of entries) {
    if (!checkSnapshot(snap) || snap.station !== id) continue;
    if (versions[snap.kernel] !== snap.kv) continue; // stale: recorded by another kernel version
    out[id] = snap;
  }
  return out;
}

/**
 * The cache with `snap` stored for its station. A demo never replaces the user's own run; the oldest stations drop out
 * past the station cap, and the oldest demos first when the text would exceed its size cap.
 */
export function storeSnapshot(cache, snap) {
  if (!checkSnapshot(snap)) return cache;
  const current = cache[snap.station];
  if (snap.provenance === 'demo' && current?.provenance === 'run') return cache;
  const next = { ...cache, [snap.station]: snap };
  const order = Object.values(next).sort((a, b) => (a.provenance === b.provenance ? 0 : a.provenance === 'demo' ? -1 : 1) || a.at - b.at);
  while (order.length > PREVIEW_LIMITS.stations || serializePreviewCache(Object.fromEntries(order.map((s) => [s.station, s]))).length > PREVIEW_LIMITS.totalBytes) {
    const drop = order.findIndex((s) => s.station !== snap.station);
    if (drop < 0) break;
    order.splice(drop, 1);
  }
  return Object.fromEntries(order.map((s) => [s.station, s]));
}

export const serializePreviewCache = (cache) => JSON.stringify({ v: PREVIEW_SCHEMA, stations: cache });

// ---------------------------------------------------------------- writing at completion, not per frame

/**
 * Collects completed runs and writes the latest one `delay` ms after the first of them, and never twice within
 * `minGap` ms; `flush` writes what is pending at once (the station closes, the page hides). Autoplay finishes a run
 * every few hundred milliseconds: this turns that stream into an occasional write of the latest run, and only one
 * snapshot per station is ever kept, so no history of draws builds up. A run may be
 * offered as a function, so the snapshot is built only for the run that is written, never for every run.
 */
export function createPreviewWriter(write, { delay = 700, minGap = 4000, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let pending = null;
  let timer = null;
  let last = -Infinity;
  const emit = () => {
    const next = pending;
    pending = null;
    const snap = typeof next === 'function' ? next() : next;
    if (!snap) return;
    last = now();
    write(snap);
  };
  const fire = () => {
    timer = null;
    if (!pending) return;
    const wait = last + minGap - now();
    if (wait > 0) {
      timer = setTimer(fire, wait);
      return;
    }
    emit();
  };
  return {
    offer(snap) {
      if (!snap) return;
      pending = snap;
      if (timer == null) timer = setTimer(fire, delay);
    },
    flush() {
      if (timer != null) clearTimer(timer);
      timer = null;
      if (pending) emit();
    },
    cancel() {
      if (timer != null) clearTimer(timer);
      timer = null;
      pending = null;
    },
  };
}

// ---------------------------------------------------------------- the picture

/** The preview's drawing box (the card's chart strip): width, height and the baseline. */
export const PREVIEW_BOX = Object.freeze({ width: 120, height: 36, base: 33, top: 4 });
const { width: W, base: B, top: T } = PREVIEW_BOX;
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
const scale = (lo, hi, a, b) => (v) => (hi === lo ? (a + b) / 2 : a + ((v - lo) / (hi - lo)) * (b - a));
const dot = (x, y) => `M${f1(x)},${f1(y)}h.01`;

/**
 * The marks of a snapshot as SVG path data in `PREVIEW_BOX`: `tone` default (observed), quiet (context) or signal
 * (model, reference, critical); `fill` for areas. Only the stored values are drawn: nothing is added for looks.
 */
export function previewPaths(snap) {
  const m = snap.marks;
  const marks = [];
  const add = (d, tone = 'default', fill = false) => { if (d) marks.push({ d, tone, fill }); };
  switch (snap.family) {
    case 'histogram': {
      const top = Math.max(...m.bins, ...(m.ref ?? []), 1e-12);
      const k = m.bins.length, w = W / k;
      const y = scale(0, top, B, T);
      add(m.bins.map((h, i) => `M${f1(i * w + 0.4)},${B}V${f1(y(h))}H${f1((i + 1) * w - 0.4)}V${B}`).join(''), 'quiet', true);
      if (m.ref) add('M' + m.ref.map((h, i) => `${f1((i + 0.5) * w)},${f1(y(h))}`).join('L'), 'signal');
      const x = scale(m.lo, m.hi, w / 2, W - w / 2);
      if (m.rules) add(m.rules.filter((r) => r >= m.lo && r <= m.hi).map((r) => `M${f1(x(r))},${B}V${T - 2}`).join(''), 'signal');
      break;
    }
    case 'line': {
      const all = [...m.lines.flat(), ...(m.levels ?? []), ...(m.ref ?? [])].filter(finite);
      const y = scale(Math.min(...all), Math.max(...all), B - 1, T);
      const n = m.lines[0].length;
      const x = (i) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
      const path = (vals) => {
        let d = '', pen = false;
        vals.forEach((v, i) => { if (finite(v)) { d += `${pen ? 'L' : 'M'}${f1(x(i))},${f1(y(v))}`; pen = true; } else pen = false; });
        return d;
      };
      for (const level of m.levels ?? []) add(`M0,${f1(y(level))}H${W}`, 'signal');
      if (m.ref) add(path(m.ref), 'signal');
      m.lines.slice(1).forEach((l) => add(path(l), 'quiet'));
      add(path(m.lines[0]), 'default');
      break;
    }
    case 'scatter': {
      const x = scale(m.x[0], m.x[1], 3, W - 3), y = scale(m.y[0], m.y[1], B - 1, T);
      const groups = new Map();
      for (let i = 0; i < m.pts.length; i += 3) {
        const c = m.pts[i + 2];
        groups.set(c, (groups.get(c) ?? '') + dot(x(m.pts[i]), y(m.pts[i + 1])));
      }
      for (const [c, d] of groups) add(d, c === 0 || groups.size === 1 ? 'default' : 'quiet');
      for (const [x1, y1, x2, y2] of m.segments ?? []) add(`M${f1(x(x1))},${f1(y(y1))}L${f1(x(x2))},${f1(y(y2))}`, 'signal');
      break;
    }
    case 'flow': {
      const top = Math.max(...m.bars, ...(m.observed ?? []), 1e-12);
      const k = m.bars.length, w = W / k, gap = Math.min(2, w * 0.25);
      const y = scale(0, top, B, T);
      const bar = (h, i) => `M${f1(i * w + gap)},${B}V${f1(y(h))}H${f1((i + 1) * w - gap)}V${B}`;
      add(m.bars.map((h, i) => (m.picked?.[i] ? '' : bar(h, i))).join(''), 'quiet', true);
      if (m.picked?.some(Boolean)) add(m.bars.map((h, i) => (m.picked[i] ? bar(h, i) : '')).join(''), 'signal', true);
      if (m.observed) add(m.observed.map((h, i) => `M${f1(i * w + gap)},${f1(y(h))}H${f1((i + 1) * w - gap)}`).join(''), 'default');
      break;
    }
    case 'intervals': {
      const ends = m.items.flatMap((it) => [it[0], it[1]]).concat(m.truth);
      const x = scale(Math.min(...ends), Math.max(...ends), 3, W - 3);
      const k = m.items.length, step = k > 1 ? (B - T) / (k - 1) : 0;
      const row = (i) => (k > 1 ? T + i * step : (B + T) / 2);
      add(`M${f1(x(m.truth))},${T - 3}V${B + 1}`, 'quiet');
      add(m.items.map((it, i) => (it[2] ? `M${f1(x(it[0]))},${f1(row(i))}H${f1(x(it[1]))}` : '')).join(''), 'default');
      add(m.items.map((it, i) => (it[2] ? '' : `M${f1(x(it[0]))},${f1(row(i))}H${f1(x(it[1]))}`)).join(''), 'signal');
      break;
    }
    case 'regions': {
      const k = m.region.length, w = W / k;
      const top = Math.max(...(m.bins ?? []), ...(m.ref ?? []), 1e-12);
      const y = scale(0, top, B, T);
      const heights = m.ref ?? m.bins;
      add(m.region.map((r, i) => (r ? `M${f1(i * w)},${B}V${f1(y(heights[i]))}H${f1((i + 1) * w)}V${B}` : '')).join(''), 'signal', true);
      if (m.bins) add(m.bins.map((h, i) => `M${f1(i * w + 0.4)},${B}V${f1(y(h))}H${f1((i + 1) * w - 0.4)}V${B}`).join(''), 'quiet', true);
      if (m.ref) add('M' + m.ref.map((h, i) => `${f1((i + 0.5) * w)},${f1(y(h))}`).join('L'), 'default');
      const x = scale(m.lo, m.hi, w / 2, W - w / 2);
      if (m.cuts) add(m.cuts.filter((c) => c >= m.lo && c <= m.hi).map((c) => `M${f1(x(c))},${B}V${T - 2}`).join(''), 'signal');
      if (finite(m.marker) && m.marker >= m.lo && m.marker <= m.hi) add(`M${f1(x(m.marker))},${B + 2}V${T + 6}`, 'default');
      break;
    }
  }
  return marks;
}

// ---------------------------------------------------------------- the text a screen reader hears

const fmt = (v, lang) => {
  if (!finite(v)) return '—';
  const s = String(Number(v.toPrecision(3)));
  return (lang === 'ru' ? s.replace('.', ',') : s).replace('-', '−');
};
const argmax = (a) => a.reduce((best, v, i) => (finite(v) && v > a[best] ? i : best), 0);
/** On a log₁₀ axis the stored ends are exponents: name the values themselves. */
const axisEnd = (v, log, lang) => fmt(log ? Number((10 ** v).toPrecision(3)) : v, lang);

/**
 * One sentence that says what the preview's marks show, in `lang` ('en' or 'ru'). `text` turns a kernel label (the
 * model, a readout name) into the reader's language; formulas are read as plain text.
 */
export function describePreview(snap, lang = 'en', text = (s) => s) {
  const m = snap.marks;
  const ru = lang === 'ru';
  // `text` returns null for a text it cannot give in the reader's language: the description then leaves it out.
  const say = (s) => { const r = text(s); return r == null ? null : plain(r); };
  const model = snap.model ? say(snap.model) : null;
  const f = (v) => fmt(v, lang);
  switch (snap.family) {
    case 'histogram': {
      const k = m.bins.length, top = argmax(m.bins);
      const at = f(m.lo + ((m.hi - m.lo) * top) / Math.max(1, k - 1));
      return ru
        ? `Гистограмма из ${k} интервалов от ${f(m.lo)} до ${f(m.hi)}, выше всего около ${at}${m.ref ? `, на фоне: ${model ?? 'кривая модели'}` : ''}.`
        : `Histogram of ${k} bins from ${f(m.lo)} to ${f(m.hi)}, highest near ${at}${m.ref ? `, against ${model ?? 'the model curve'}` : ''}.`;
    }
    case 'line': {
      const n = m.lines.length;
      const end = m.lines[0].filter(finite).at(-1);
      const lv = m.levels?.length ? m.levels : null;
      const lo = axisEnd(m.lo, m.log, lang), hi = axisEnd(m.hi, m.log, lang);
      return ru
        ? `${n === 1 ? 'Одна траектория' : `Траекторий: ${n}`} от ${lo} до ${hi}${m.log ? ' (логарифмическая шкала)' : ''}; первая заканчивается на ${f(end)}${lv ? `, эталонный уровень ${lv.map(f).join('; ')}` : m.ref ? `, на фоне: ${model ?? 'кривая модели'}` : ''}.`
        : `${n === 1 ? 'One path' : `${n} paths`} from ${lo} to ${hi}${m.log ? ' (log scale)' : ''}; the first ends at ${f(end)}${lv ? `, reference level ${lv.map(f).join(', ')}` : m.ref ? `, against ${model ?? 'the model curve'}` : ''}.`;
    }
    case 'scatter': {
      const shown = m.pts.length / 3;
      return ru
        ? `Облако: первые ${shown} из ${m.total} точек, x от ${f(m.x[0])} до ${f(m.x[1])}, y от ${f(m.y[0])} до ${f(m.y[1])}${m.segments ? ', с линиями регрессии' : ''}.`
        : `Scatter of the first ${shown} of ${m.total} points, x from ${f(m.x[0])} to ${f(m.x[1])}, y from ${f(m.y[0])} to ${f(m.y[1])}${m.segments ? ', with the regression lines' : ''}.`;
    }
    case 'flow': {
      const top = argmax(m.bars);
      const total = m.bars.reduce((a, b) => a + b, 0);
      const law = m.bars.every((b) => b >= 0 && b <= 1) && (m.names || total <= 1.0001);
      const name = (m.names ? say(m.names[top]) : null) ?? (m.at ? `x = ${f(m.at[top])}` : `#${top + 1}`);
      return ru
        ? `${law ? 'Столбцы вероятностей' : 'Столбцы'}: ${m.bars.length}${m.observed ? ', поверх них — смоделированные доли' : ''}; наибольший, ${f(m.bars[top])}, — ${name}.`
        : `${m.bars.length} ${law ? 'probability bars' : 'bars'}${m.observed ? ' with the simulated shares over them' : ''}; the largest, ${f(m.bars[top])}, at ${name}.`;
    }
    case 'intervals': {
      const hits = m.items.filter((it) => it[2] === 1).length;
      const run = finite(m.total) && finite(m.hits);
      return ru
        ? `Доверительных интервалов: ${m.items.length} вокруг истинного значения ${f(m.truth)}; накрывают его ${hits}${run ? `; во всём прогоне — ${m.hits} из ${m.total}` : ''}.`
        : `${m.items.length} confidence intervals around the true value ${f(m.truth)}; ${hits} of them cover it${run ? `; ${m.hits} of all ${m.total} in the run do` : ''}.`;
    }
    case 'regions': {
      const cut = m.cuts?.length ? m.cuts : null;
      const rej = m.rejected;
      return ru
        ? `Закон статистики критерия от ${f(m.lo)} до ${f(m.hi)}, критическая область закрашена${cut ? ` за ${cut.map(f).join(' и ')}` : ''}${finite(m.marker) ? `; наблюдаемая статистика ${f(m.marker)}` : ''}${rej ? `; отвергают ${rej[0]} из ${rej[1]} показанных проверок` : ''}.`
        : `Law of the test statistic from ${f(m.lo)} to ${f(m.hi)} with the critical region shaded${cut ? ` beyond ${cut.map(f).join(' and ')}` : ''}${finite(m.marker) ? `; observed statistic ${f(m.marker)}` : ''}${rej ? `; ${rej[0]} of ${rej[1]} shown tests reject` : ''}.`;
    }
    default:
      return '';
  }
}
