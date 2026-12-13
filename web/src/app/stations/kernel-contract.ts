/**
 * The shared lecture-kernel contract (docs/research/lecture-module-map.md).
 * A kernel is a plain ES module `spikes/<id>/kernel.mjs`; it never touches the DOM.
 */
/**
 * `when`: show the parameter only while other parameters take one of the listed values, e.g. `{ view: [3] }`.
 * A list of conditions shows it when any one of them holds (#88: a custom law used by two views).
 */
export type ParamCondition = Record<string, number[]>;
export type When = ParamCondition | ParamCondition[];
export type KernelParam = { key: string; label: string; min: number; max: number; step: number; default: number; when?: When };
/**
 * A typed text parameter (#90), such as a region `y < x^2`. The host validates it with the kernel's `checkText`
 * before every run, so the kernel only ever receives a valid text; `presets` are offered as chips.
 */
export type TextParam = { key: string; label: string; default: string; presets?: string[]; when?: When; hint?: string };
/** A text the kernel rejected: the English `message`, and its `template` with `[[n]]` holes for `values` (for translation). */
export type TextCheck = { message: string; template: string; values: string[] } | null;
/**
 * `version` (#268): the kernel's output version, 1 when absent. Raise it whenever the same parameters and seed give other
 * readouts, so a run saved or exported before is marked as recorded on another version instead of passing for a replay
 * (tests/unit/kernel-version-268.test.mjs fails until it is raised).
 */
export type KernelMeta = { id: string; lectures: string[]; title: string; params: KernelParam[]; version?: number };
export type Readout = { key: string; label: string; observed?: number | string | null; theory?: number | string | null; unit?: string; convention?: string };
/** `bar` (#260): one bar per x, from y to y2 (from 0 to y without y2); two bar series on the same x stack into one bar. */
/** `segment` (#262): one line per i, from (x[i], y[i]) to (x2[i], y2[i]); without y2 it is level at y[i]. */
export type SeriesKind = 'pmf' | 'pdf' | 'cdf' | 'hist' | 'ecdf' | 'line' | 'points' | 'band' | 'rule' | 'bar' | 'segment';
/** `tone`: default (observed), signal (theory / reference), muted (context), accent (critical region, highlight), divisor-n1 and divisor-n (the two variance estimators of the Estimation station, #424: each has its own hue, and its legend swatch matches); ghost-a…d are drawn by the station for snapshots (#114), never by a kernel. */
/** `thin` (lines only): a faint hairline, for bundles of many paths (#116). */
/** `marker` (points only): a larger filled `dot` or an `open` circle, as for the ends of the steps of a right-continuous CDF. */
export type Series = { id: string; kind: SeriesKind; x: number[]; y: number[]; y2?: number[]; x2?: number[]; unit?: string; label?: string; tone?: 'default' | 'signal' | 'muted' | 'accent' | 'divisor-n1' | 'divisor-n' | `ghost-${'a' | 'b' | 'c' | 'd'}`; marker?: 'dot' | 'open'; thin?: boolean };
/**
 * A 3D surface over a regular grid (up to ~41x41). `z[j][i]` is the theoretical density at (x[i], y[j]);
 * `zSample[j][i]` is the sample's 2D-histogram density on the same grid (cell centred at the grid node).
 */
export type Surface = {
  x: number[];
  y: number[];
  z: number[][];
  zSample?: number[][];
  labels: { x: string; y: string; z: string };
  title?: string;
  /** Legend text for the `zSample` stems; defaults to the 2D-histogram wording. */
  sampleLabel?: string;
  /** #84: draw `z` as a field of boxes, one per node, instead of a surface. */
  bars?: boolean;
  /** #84: a translucent surface on the same grid over the main one (an approximation), with its legend text. */
  overlay?: number[][];
  overlayLabel?: string;
  /** #86: a reference curve z(x) drawn on the far wall. */
  wall?: { x: number[]; z: number[]; label: string };
  /** #86: the height scale stops here; taller values are cut (the point readout still gives them). */
  zCeil?: number;
  /** #86: legend text for the main surface, instead of "Theory …". */
  keyLabel?: string;
  /** #86: a TeX note per row (per y), appended to the point readout, e.g. that slice's Kolmogorov distance. */
  rowNotes?: string[];
};
/**
 * Single experiments with a test decision (#137): `statistic[i]` and whether it was rejected, under the
 * `truth` that generated them (0: $H_0$, 1: $H_1$), with the exact rates to compare the shares against.
 */
export type Decisions = {
  truth: 0 | 1;
  statistic: number[];
  reject: boolean[];
  theory: { alpha: number; beta: number | null; power: number | null };
};
/**
 * A discrete law drawn as masses on a beam (#132): `p[i]` at `x[i]`, the fulcrum at `mean` = Σ x_i p_i and the
 * sample's centre of mass at `sampleMean`. `keys[i]` names the parameter that holds `x[i]`, so a dragged weight
 * changes it; `step` is that parameter's grid.
 */
export type Beam = { x: number[]; p: number[]; mean: number; sampleMean: number; range: [number, number]; keys: string[]; step: number };
/**
 * The outcome space of two dice mapped by X (#131): `values[i]` is X(ω) for the i-th of 36 outcomes (row ω₁, column
 * ω₂); `picks` are the outcome indices of the first experiments of this draw; `counts[k]` how many of the `n`
 * experiments gave `support[k]`, whose exact probability is `pmf[k]`; `x` is the bound of the event {X ≤ x}.
 */
export type Outcomes = { values: number[]; picks: number[]; support: number[]; pmf: number[]; counts: number[]; n: number; x: number };
/** A second chart under the main one, sharing its x axis (for example $F(x)$ under $f(x)$). */
/**
 * Chart axes (#260): their titles; `log` when the kernel plots log₁₀ values on an axis (its ticks then read as 10^v);
 * `xTicks` to name the ticks of a categorical x axis; `caption` a sentence under the chart's legend.
 */
export type ChartAxes = { x?: string; y?: string; log?: { x?: boolean; y?: boolean }; xTicks?: { at: number; label: string }[]; caption?: string };
export type LinkedChart = { series: Series[]; axes?: ChartAxes; domain?: { x?: [number, number]; y?: [number, number] } };
/**
 * The outcome space of L1 (#129): `parts[i]` describes outcome i (two dice: [ω₁, ω₂]; three coins: 1 heads, 0 tails;
 * cards: [rank 6…14, suit 1…4]); its membership in A, B and the event shown (`event`, TeX); `flashes` are the
 * outcomes hit by the first trials of this draw; the event holds `m` of the `n` outcomes.
 */
export type Space = { kind: 'dice' | 'coins' | 'cards'; cols: number; parts: number[][]; inA: boolean[]; inB: boolean[]; inE: boolean[]; flashes: number[]; event: string; m: number; n: number };
/**
 * Combinatorial constructions (#130): `items` are constructions of `size` object indices out of `n` (every one when
 * `all`, else a sample); `count` is the exact number as a decimal string (it can exceed 2^53).
 */
export type Constructions = { n: number; size: number; ordered: boolean; repetition: boolean; items: number[][]; all: boolean; count: string };
/**
 * A board of live throws (#90): Buffon's needles over lines `d` apart (`needles[i]` = [x, y, θ] of the centre and
 * angle, `hits[i]` whether it crosses a line), or darts in the unit square over a typed region drawn as `runs` of
 * grid cells [x0, y0, width, height].
 */
/**
 * #128: one quantity three ways: its exact value, an approximation (a limit theorem, a formula) and the simulated
 * estimate. Each part is optional; `series` names the chart series that shows it, lit while the value is hovered.
 */
export type MeetValue = { value: number; label: string; series?: string };
export type Meet = { label: string; exact?: MeetValue; approx?: MeetValue; sim?: MeetValue };
export type Board =
  | { kind: 'needles'; d: number; l: number; strips: number; width: number; needles: number[][]; hits: boolean[] }
  | { kind: 'region'; runs: number[][]; darts: number[][]; hits: boolean[] }
  /** #119: a region of [0, 1] as `intervals` [x0, width]; `darts[i]` = [x, spread], the spread only for drawing. */
  | { kind: 'segment'; intervals: number[][]; darts: number[][]; hits: boolean[] }
  /** #119: points [x, y, z] in the unit cube, `hits[i]` whether each is in the region. */
  | { kind: 'cube'; darts: number[][]; hits: boolean[] }
  /** #553: the first darts of a Darts preset, `sine` ([x, y] as on its chart) or `disc` (unit square); `m` hits of all `n` throws. */
  | { kind: 'preset'; preset: 'sine' | 'disc'; darts: number[][]; hits: boolean[]; m: number; n: number }
  /** #124: Bertrand's three circles; `chords[i]` = [x1, y1, x2, y2] on the unit circle, `long[i]` longer than √3. */
  | { kind: 'chords'; circles: { id: string; label: string; exact: number; share: number; chords: number[][]; long: boolean[] }[] };
/**
 * Two events in the unit square (#117): A = `A` and B = `B` as [x0, x1, y0, y1], their exact probabilities, whether
 * |P(AB) − P(A)P(B)| is within the kernel's tolerance, the first `points` of the draw with their class `cls`
 * (bit 1: in A, bit 2: in B), and the parameters `keys` that set the edges (a, s, b, h) on a grid of `step`.
 */
export type EventSquare = {
  A: number[]; B: number[]; P: { A: number; B: number; AB: number; AgB: number | null }; independent: boolean; gap: number;
  points: number[][]; cls: number[]; keys: { a: number; s: number; b: number; h: number }; step: number;
};
/**
 * The Bayes tree (#118): normalised `priors` P(H_i), likelihoods `lik` P(A | H_i), `joint` P(H_i)P(A | H_i), the
 * total P(A) and the posteriors (null when P(A) = 0); particle counts per hypothesis `H` and per hypothesis with A
 * `HA` out of `n`, `A` in all; `particles[i]` = [i of H, 1 if A] for the first particles of the draw.
 */
export type BayesTree = {
  priors: number[]; lik: number[]; joint: number[]; pA: number; post: number[] | null;
  H: number[]; HA: number[]; A: number; n: number; particles: number[][]; keys: string[];
  symbol?: 'H' | 'B';
  observe?: { truth: number; seq: number[]; beliefs: (number[] | null)[] };
};
export type Urn = { counts: number[]; replace: boolean; r: number; focus: number; samples: { balls: number[]; colours: number[] }[]; law: string[] };
/**
 * One seeded urn trial (#551), repetition 0 of the very draw the counters use: the numbered balls of urn view 1, the
 * red and white balls of view 2 or the placement of view 3, with the x of the chart bar it lands on.
 */
export type UrnTrial =
  | { kind: 'numbers'; n: number; replace: boolean; ordered: boolean; order: number[]; bar: number | null }
  | { kind: 'red'; n: number; red: number; order: number[]; bar: number }
  | { kind: 'boxes'; m: number; placed: number[]; bar: number };
/**
 * The characteristic function on the complex plane (#121): the sample `xs`, how many vectors to draw (`shown`), the
 * t range [-T, T], the typed `t`, whether t sweeps by itself (`motion`), and the exact φ on the grid `ts` as [re, im].
 */
export type Phasor = {
  xs: number[]; shown: number; T: number; t: number; motion: boolean; ts: number[]; exact: [number, number][]; symmetric: boolean;
  /** #122: the factors of a product φ_X φ_Y (then `exact` is the product and `xs` are the sums x_j + y_j). */
  parts?: { key: string; exact: [number, number][] }[];
};
/**
 * The independent-trials machine (#115): the first series of n trials with success probability p, each as its count k
 * and its trials folded into `cells` (share of successes per cell); the k `window` drawn and the exact law on it.
 */
export type TrialsMachine = { n: number; p: number; rows: { k: number; cells: number[] }[]; window: [number, number]; exact: (number | null)[] };
/**
 * #552: the success/failure series behind a frequency. `path`: the first `trials` (true = success) of the first plotted
 * path; `series`: the first `counts` of the R series, `inside` of all R within ε; `cell`: the (n, k) cell lit first.
 */
export type BernoulliSeries =
  | { kind: 'path'; p: number; N: number; trials: boolean[] }
  | { kind: 'series'; p: number; eps: number; n: number; R: number; inside: number; counts: number[] }
  | { kind: 'cell'; n: number; k: number; approx: 0 | 1 };
/**
 * #554: the last trial of the batch behind the Bayes station's aggregate views (events, product-only Ω, guessing).
 */
export type BayesOutcome = { trial: number; total: number } & (
  | { kind: 'point'; x: number; y: number; inA: boolean; inB: boolean; inC: boolean; rects: { A: number[]; B: number[]; C: number[] } }
  | { kind: 'element'; element: number; sets: string[][] }
  | { kind: 'answer'; knows: boolean; correct: boolean; option: number | null; m: number }
);
/**
 * #555: the first draws of the sample (`values`, in draw order, out of `n`) and where each feeds a readout: a histogram
 * bin from `lo` of `width` with the sample's `counts` (`bins`, density), a support cell `cells[k]` with its count and
 * exact probability `probs[k]` (`cells`), the bound `x` with `below` draws of all n under it and the exact F(x) `theory`
 * (`cutoff`), or the sample mean with Σ (xᵢ − x̄)² over all n (`sumSq`) and the readout's `divisor` (`deviations`).
 */
export type SampleDraws =
  | { kind: 'bins'; values: number[]; n: number; lo: number; width: number; counts: number[] }
  | { kind: 'cells'; values: number[]; n: number; cells: number[]; counts: number[]; probs: number[] }
  | { kind: 'cutoff'; values: number[]; n: number; x: number; below: number; theory: number }
  | { kind: 'deviations'; values: number[]; n: number; mean: number; sumSq: number; divisor: number; variance: number };
/**
 * #556: paired values on their way into the readouts. `map`: the first inputs `xs` of the Transform station and their
 * outputs `ys` = φ(x) for φ chosen by `phi` (`alpha`, `b`, `beta`), with the histogram of all `n` outputs on [`lo`, `hi`]
 * in `counts`; `atom`: slope 0, every output is `b`; `pairs`: the first points of a scatter cloud with the cloud's
 * sample means `mx`, `my` and covariance `cov`; `matching`: lottery draw `trial` as `perm` (the card at each place) with
 * the count of the `reps` draws per number of matches `ks`.
 */
export type PairedValues =
  | { kind: 'map'; phi: number; alpha: number; b: number; beta: number; xs: number[]; ys: number[]; n: number; lo: number; hi: number; counts: number[] }
  | { kind: 'atom'; b: number; xs: number[]; ys: number[]; n: number }
  | { kind: 'pairs'; xs: number[]; ys: number[]; n: number; mx: number; my: number; cov: number }
  | { kind: 'matching'; perm: number[]; trial: number; reps: number; ks: number[]; counts: number[] };
/**
 * #557: one existing replicate traced from its terms to what a limit-theorem chart collects (see contracts/kernel.md).
 * `sum`: the `values` of replicate `replicate` of `total` add up to `value`, in bin `bin` ([`edges`]) of series `series`.
 * `standardized`: the same with the sample `mean` of `n` terms standardized as (mean − `mu`)·√n/`sigma` into `value`.
 * `mean`: running-mean `steps` of path `path` (and, in the corridor view, the `corridor` link to the outside share).
 * `distance`: the Kolmogorov `distance` at the chosen `n`.
 */
export type TermsTrace =
  | { kind: 'sum'; series: string; replicate: number; total: number; values: number[]; value: number; bin: number | null; edges: [number, number] | null }
  | { kind: 'standardized'; series: string; replicate: number; total: number; values: number[]; n: number; mean: number; mu: number; sigma: number; value: number; bin: number | null; edges: [number, number] | null }
  | { kind: 'mean'; series: string; path: number; steps: TermsStep[]; mu: number | null; corridor?: TermsCorridor }
  | { kind: 'distance'; series: string; n: number; distance: number; onGrid: boolean };
export type TermsStep = { n: number; x: number; prev: number | null; mean: number };
export type TermsCorridor = {
  centre: number; eps: number; outside: number; paths: number; share: number;
  leaver: { path: number; lgn: number[]; means: number[]; final: number; leftAt: number | null } | null;
};
/**
 * #558: the single observations behind the Sample and Fit stations, taken from the very result the readouts describe.
 * `hist`/`ecdf`: the first values drawn, with the interval or the step of Fₙ each one makes; `biased`: the first members
 * of the random and of the biased sample and whether the region includes them; `gap`: the two ends of Kolmogorov's
 * largest gap; `pearson`: the tested (merged) cells with their terms.
 */
export type SampleFitModel =
  | { kind: 'hist'; n: number; mean: number; edges: number[]; counts: number[]; picks: { i: number; x: number; bin: number }[] }
  | { kind: 'ecdf'; n: number; mean: number; picks: { i: number; x: number; rank: number; below: number; at: number }[] }
  | {
    kind: 'biased'; n: number; lo: number; hi: number; a: number; meanRandom: number; meanBiased: number; inRegion: number;
    random: { i: number; x: number; included: boolean }[]; biased: { i: number; x: number }[];
  }
  | { kind: 'gap'; n: number; at: number; model: number; ecdf: number; d: number; critical: number; reject: boolean }
  | {
    kind: 'pearson'; n: number; chi2: number; df: number; valid: boolean; worst: number;
    cells: { from: number | null; to: number | null; observed: number; expected: number; term: number; parts: number; first: number; values?: number[]; other?: boolean }[];
  };
/** #559: one traced confidence interval: its 1-based replicate `index`, the sample's mean and corrected variance, the estimate, the endpoints, and whether it covers the truth. */
export type IntervalTrace = { index: number; mean: number; s2: number; estimate: number; lower: number; upper: number; covers: boolean };
/**
 * #559: one replicate behind an inference station, from the same seeded draws as its readouts: the Estimation station's
 * first sample and both variance estimates, the Confidence station's traced intervals with the method's critical
 * values, or the Homogeneity station's first trial with the batch's rejection count kept apart.
 */
export type Replicate =
  | { kind: 'estimation'; index: number; total: number; view: number; sample: number[]; varN: number; varN1: number; truth: number }
  | { kind: 'interval'; total: number; view: number; target: 'mean' | 'variance'; method: string; n: number; gamma: number; critical: number[]; df: number | null; truth: number; hits: number; traces: IntervalTrace[] }
  | { kind: 'homogeneity'; index: number; total: number; m1: number; n1: number; m2: number; n2: number; alpha: number; critical: number; z: number | null; pValue: number | null; reject: boolean | null; rejected: number; valid: number };
export type KernelResult = {
  readouts: Readout[];
  series: Series[];
  notes: string[];
  axes?: ChartAxes;
  surface?: Surface;
  /** A live formula above the chart: display-style TeX lines that carry the current numbers (#136). */
  formula?: string[];
  decisions?: Decisions;
  beam?: Beam;
  /** Fixed axis ranges of the main chart. */
  domain?: { x?: [number, number]; y?: [number, number] };
  linked?: LinkedChart;
  outcomes?: Outcomes;
  space?: Space;
  constructions?: Constructions;
  board?: Board;
  meet?: Meet;
  square?: EventSquare;
  tree?: BayesTree;
  urn?: Urn;
  urnTrial?: UrnTrial;
  tetrahedron?: { face: 'A' | 'B' | 'C' | 'ABC'; trial: number; total: number };
  bayesOutcome?: BayesOutcome;
  terms?: TermsTrace;
  sampleFit?: SampleFitModel;
  phasor?: Phasor;
  machine?: TrialsMachine;
  bernoulliSeries?: BernoulliSeries;
  sampleDraws?: SampleDraws;
  pairedValues?: PairedValues;
  replicate?: Replicate;
};
export type Kernel = {
  meta: KernelMeta;
  run: (params: Record<string, number | string>, options: { seed: number; station?: string }) => KernelResult;
  /** Optional: one kernel may serve several stations (e.g. Moments, Transform, Scatter). */
  /** `live`: the host re-runs the kernel on every slider move (draft parameters) and morphs the output. */
  stations?: Record<string, { params?: KernelParam[]; live?: boolean; texts?: TextParam[] }>;
  /** Validates a text parameter: null when it can run, otherwise what is wrong. */
  checkText?: (station: string, key: string, value: string) => TextCheck;
};

/** Whether a parameter applies under the current numeric parameters (no `when`: always). */
export const applies = (when: When | undefined, params: Record<string, number>): boolean =>
  !when || (Array.isArray(when) ? when.some((w) => applies(w, params)) : Object.entries(when).every(([k, vs]) => vs.includes(params[k])));

/** Text parameters: defaults, then each override the kernel accepts. */
export function resolveTexts(kernel: Pick<Kernel, 'checkText'>, station: string, texts: TextParam[], overrides: Record<string, string> = {}) {
  const out: Record<string, string> = {};
  for (const p of texts) {
    const raw = overrides[p.key];
    out[p.key] = typeof raw === 'string' && raw.trim() && !kernel.checkText?.(station, p.key, raw) ? raw : p.default;
  }
  return out;
}

/** Defaults for every declared parameter, then any valid override clamped to its range and step grid. */
export function resolveParams(params: KernelParam[], overrides: Record<string, number> = {}) {
  const out: Record<string, number> = {};
  for (const p of params) {
    const lo = Math.min(p.min, p.max), hi = Math.max(p.min, p.max);
    const raw = overrides[p.key];
    if (!Number.isFinite(raw)) {
      out[p.key] = p.default;
      continue;
    }
    const value = Math.min(hi, Math.max(lo, raw));
    // Snap to the step grid from min; the ends of the range always stay reachable.
    const snapped = p.step > 0 && value !== hi && value !== lo ? lo + Math.round((value - lo) / p.step) * p.step : value;
    out[p.key] = Number(Math.min(hi, Math.max(lo, snapped)).toPrecision(12));
  }
  return out;
}

export function isKernel(value: unknown): value is Kernel {
  const k = value as Kernel;
  return Boolean(k && typeof k.run === 'function' && k.meta && Array.isArray(k.meta.params));
}
