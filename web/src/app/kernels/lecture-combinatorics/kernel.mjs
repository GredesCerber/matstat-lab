// L1 combinatorics kernel (#38): urn counts, the hypergeometric law (L1 ex. 8) and the number of empty boxes when
// n balls fall into m boxes (L1, n = 5), each exact next to a seeded simulation.
// The editable-urn work is ported from draft PR #227 (8ef4fbb); its legacy spike paths stay frozen.
// No DOM and no unseeded randomness: the same params and seed give the same bytes.
import { fixtureUint32 } from '../simulation-engine/engine.mjs';
import { countOf, enumerate } from '../lecture-outcome-space/kernel.mjs';

/** Predeclared Monte Carlo band: a simulated frequency must lie within BAND_Z standard errors of the exact P. */
export const BAND_Z = 4;
/** The band is drawn only when the expected spread R·P(1−P) is at least this (the normal approximation is poor below). */
export const MIN_SPREAD = 9;
/** Outcomes are listed one by one (with exact and simulated probability) only up to this many. */
export const LIST_UP_TO = 60;
const NAMESPACE = 0x0c38;
const u01 = (seed, stream, i) => (fixtureUint32(seed, stream, i, NAMESPACE) + 0.5) / 2 ** 32;
const r6 = (v) => (v == null || !Number.isFinite(v) ? null : Number(v.toPrecision(6)));
const band = (P, R) => (R * P * (1 - P) < MIN_SPREAD ? null : [r6(Math.max(0, P - BAND_Z * Math.sqrt((P * (1 - P)) / R))), r6(Math.min(1, P + BAND_Z * Math.sqrt((P * (1 - P)) / R)))]);

// ---------- exact integer arithmetic ----------
export const fact = (m) => { let r = 1n; for (let i = 2n; i <= BigInt(m); i++) r *= i; return r; };
export function binom(n, k) {
  if (k < 0 || n < 0 || k > n) return 0n;
  let r = 1n;
  for (let i = 1n; i <= BigInt(k); i++) r = (r * (BigInt(n) - BigInt(k) + i)) / i;
  return r;
}
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };
/** A reduced fraction p/q as a string "p/q" (or "0", "1"). */
export function fraction(p, q) {
  if (p === 0n) return '0';
  const g = gcd(p, q);
  return q / g === 1n ? `${p / g}` : `${p / g}/${q / g}`;
}
/** p/q as a double without overflow for huge BigInts. */
const ratio = (p, q) => {
  const shift = BigInt(Math.max(0, q.toString(2).length - 1000));
  return Number(p >> shift) / Number(q >> shift);
};

// ---------- view 1: the four urn schemes of L1 ----------
/** The schemes of L1 §Combinatorics, with the index of the same scheme in lecture-outcome-space (#130). */
export const URN_SCHEMES = [
  { key: 'Abar', title: 'ordered, with replacement: $\\bar{A}_n^{\\,k} = n^k$', ordered: true, repetition: true, outcomeSpace: 3 },
  { key: 'A', title: 'ordered, without replacement: $A_n^k = n!/(n-k)!$', ordered: true, repetition: false, outcomeSpace: 1 },
  { key: 'C', title: 'unordered, without replacement: $C_n^k$', ordered: false, repetition: false, outcomeSpace: 2 },
  { key: 'Cbar', title: 'unordered, with replacement: $\\bar{C}_n^{\\,k} = C_{n+k-1}^{\\,k}$', ordered: false, repetition: true, outcomeSpace: 4 },
];
/** The exact number of samples of size k from n numbered balls under a scheme (BigInt). */
export const urnCount = (scheme, n, k) => countOf(URN_SCHEMES[scheme].outcomeSpace, n, k);
/** Every sample, in lexicographic order; unordered samples are sorted ascending. */
export const urnOutcomes = (scheme, n, k) => enumerate(URN_SCHEMES[scheme].outcomeSpace, n, k);
/** The lecture's count in ex. 6: n identical balls placed into k boxes, C(n+k−1, k−1). A different problem. */
export const identicalBallsInBoxes = (n, k) => binom(n + k - 1, k - 1);

/** Exact probability of one sample (as numerator over denominator) when k balls are drawn one at a time, uniformly. */
export function urnOutcomeProbability(scheme, n, k, sample) {
  const { ordered, repetition } = URN_SCHEMES[scheme];
  if (!repetition || ordered) return { p: 1n, q: urnCount(scheme, n, k) };
  // A multiset with multiplicities m_i arises from k!/∏m_i! of the n^k equally likely ordered draws.
  const mult = new Map();
  for (const b of sample) mult.set(b, (mult.get(b) ?? 0) + 1);
  let den = 1n;
  for (const m of mult.values()) den *= fact(m);
  return { p: fact(k) / den, q: BigInt(n) ** BigInt(k) };
}

/** The balls of one sample in the order they leave the urn (stream 1, indices 64·i + t). */
function drawUrnOrder(scheme, n, k, seed, i) {
  const { repetition } = URN_SCHEMES[scheme];
  const u = (t) => u01(seed, 1, 64 * i + t);
  if (repetition) return Array.from({ length: k }, (_, t) => Math.min(n - 1, Math.floor(u(t) * n)));
  const a = Array.from({ length: n }, (_, j) => j);
  for (let t = 0; t < k; t++) { const r = t + Math.min(n - t - 1, Math.floor(u(t) * (n - t))); [a[t], a[r]] = [a[r], a[t]]; }
  return a.slice(0, k);
}
/** One sample drawn ball by ball from an urn, as the scheme counts it (sorted when order is ignored). */
function drawUrn(scheme, n, k, seed, i) {
  const s = drawUrnOrder(scheme, n, k, seed, i);
  return URN_SCHEMES[scheme].ordered ? s : s.sort((x, y) => x - y);
}

// ---------- view 2: the hypergeometric law (L1 ex. 8, formula 3) ----------
/** P(A_s) = C(k,s)·C(n−k,r−s)/C(n,r) for s = 0 … r, as exact BigInt numerators over one denominator. */
export function hypergeometric(n, k, r) {
  const q = binom(n, r);
  const p = Array.from({ length: r + 1 }, (_, s) => binom(k, s) * binom(n - k, r - s));
  return { p, q };
}
/** The r balls drawn without replacement from n, in draw order (stream 2, indices 64·i + t); balls 0 … k−1 are red. */
function drawRedBalls(n, r, seed, i) {
  const a = Array.from({ length: n }, (_, j) => j);
  for (let t = 0; t < r; t++) {
    const j = t + Math.min(n - t - 1, Math.floor(u01(seed, 2, 64 * i + t) * (n - t)));
    [a[t], a[j]] = [a[j], a[t]];
  }
  return a.slice(0, r);
}
/** Red balls in r draws without replacement from n balls, k of them red. */
const drawRed = (n, k, r, seed, i) => drawRedBalls(n, r, seed, i).filter((b) => b < k).length;

// ---------- view 3: n distinguishable balls into m distinguishable boxes ----------
/** Stirling numbers of the second kind S(n, j), j = 0 … n (BigInt). */
function stirling2(n) {
  let row = [1n];
  for (let i = 1; i <= n; i++) {
    const next = new Array(i + 1).fill(0n);
    for (let j = 1; j <= i; j++) next[j] = BigInt(j) * (row[j] ?? 0n) + row[j - 1];
    row = next;
  }
  return row;
}
/** Exactly e boxes stay empty: C(m, e)·S(n, m−e)·(m−e)! of the m^n placements, e = 0 … m−1. */
export function emptyBoxes(n, m) {
  const S = stirling2(n);
  const q = BigInt(m) ** BigInt(n);
  const p = Array.from({ length: m }, (_, e) => (m - e > n ? 0n : binom(m, e) * (S[m - e] ?? 0n) * fact(m - e)));
  return { p, q };
}
/** Count empty boxes over all m^n placements one by one (the check of AC4; only for small m^n). */
export function enumerateEmptyBoxes(n, m) {
  const counts = new Array(m).fill(0);
  const box = new Array(n).fill(0);
  const total = m ** n;
  for (let c = 0; c < total; c++) {
    let x = c;
    for (let b = 0; b < n; b++) { box[b] = x % m; x = Math.floor(x / m); }
    const used = new Set(box);
    counts[m - used.size]++;
  }
  return counts;
}
/** The polynomial coefficient n!/(r_1!…r_k!) of formula (4): placements with r_i balls in box i. */
export function polynomialCoefficient(rs) {
  let den = 1n;
  for (const r of rs) den *= fact(r);
  return fact(rs.reduce((a, b) => a + b, 0)) / den;
}
/** The box (0 … m−1) of each of the n balls in one random placement (stream 3, indices 64·i + b). */
function drawBoxes(n, m, seed, i) {
  return Array.from({ length: n }, (_, b) => Math.min(m - 1, Math.floor(u01(seed, 3, 64 * i + b) * m)));
}
/** Empty boxes after one random placement. */
const drawEmpty = (n, m, seed, i) => m - new Set(drawBoxes(n, m, seed, i)).size;


// ---------- view 4: your own urn (#89), up to six colours, with or without replacement ----------
/** Colours an urn may hold. */
export const MAX_COLOURS = 6;
/** Samples returned ball by ball for the live drawing; the counts use all R. */
export const URN_SAMPLES = 8;
/** C(r,s)·m^s·(N−m)^(r−s) over N^r, s = 0 … r: the binomial law of a colour drawn with replacement (BigInt). */
export function binomialPmf(N, m, r) {
  const q = BigInt(N) ** BigInt(r);
  const p = Array.from({ length: r + 1 }, (_, s) => binom(r, s) * BigInt(m) ** BigInt(s) * BigInt(N - m) ** BigInt(r - s));
  return { p, q };
}
/** One sample of r balls from the urn (stream 4, indices 64·i + t): ball ids 0 … N−1, numbered colour by colour. */
function drawOwn(N, r, replace, seed, i) {
  const u = (t) => u01(seed, 4, 64 * i + t);
  if (replace) return Array.from({ length: r }, (_, t) => Math.min(N - 1, Math.floor(u(t) * N)));
  const a = Array.from({ length: N }, (_, j) => j);
  for (let t = 0; t < r; t++) { const j = t + Math.min(N - t - 1, Math.floor(u(t) * (N - t))); [a[t], a[j]] = [a[j], a[t]]; }
  return a.slice(0, r);
}

function runOwn(v, seed) {
  const counts = Array.from({ length: MAX_COLOURS }, (_, i) => v[`c${i + 1}`]);
  const N = counts.reduce((a, b) => a + b, 0);
  if (N === 0) throw new Error('The urn is empty: put at least one ball in.');
  const replace = v.replace === 1, f = v.focus - 1, m = counts[f], R = v.R;
  const r = replace ? v.draws : Math.min(v.draws, N);
  const colourOf = [];
  counts.forEach((c, i) => { for (let j = 0; j < c; j++) colourOf.push(i); });
  const { p, q } = replace ? binomialPmf(N, m, r) : hypergeometric(N, m, r);
  const freq = new Array(r + 1).fill(0), totals = new Array(MAX_COLOURS).fill(0), samples = [];
  for (let i = 0; i < R; i++) {
    const balls = drawOwn(N, r, replace, seed, i);
    let hits = 0;
    for (const b of balls) { totals[colourOf[b]]++; if (colourOf[b] === f) hits++; }
    freq[hits]++;
    if (i < URN_SAMPLES) samples.push({ balls, colours: balls.map((b) => colourOf[b]) });
  }
  const P = p.map((x) => ratio(x, q));
  const xs = P.map((_, s) => s);
  const bands = P.map((x) => band(x, R));
  const mean = (r * m) / N;
  const variance = replace ? r * (m / N) * (1 - m / N) : N > 1 ? (r * (m / N) * (1 - m / N) * (N - r)) / (N - 1) : 0;
  const law = replace ? 'binomial' : 'hypergeometric';
  const mode = P.indexOf(Math.max(...P));
  const readouts = [
    { key: 'pmode', label: `$P(X = ${mode})$, the most likely count of colour ${f + 1}`, theory: r6(P[mode]), exact: fraction(p[mode], q), observed: r6(freq[mode] / R), band: bands[mode], convention: `exact, ${law} law` },
    { key: 'mean', label: `Mean count of colour ${f + 1}, $MX = r\\,m/N$`, theory: r6(mean), observed: r6(freq.reduce((a, c, s) => a + c * s, 0) / R), convention: 'exact' },
    { key: 'variance', label: replace ? 'Variance $DX = r\\,\\frac{m}{N}\\left(1-\\frac{m}{N}\\right)$' : 'Variance $DX = r\\,\\frac{m}{N}\\left(1-\\frac{m}{N}\\right)\\frac{N-r}{N-1}$', theory: r6(variance), convention: 'exact' },
    ...counts.flatMap((c, i) => (c > 0 ? [{ key: `mean${i + 1}`, label: `Balls of colour ${i + 1} per sample, $r\\,m_{${i + 1}}/N$`, theory: r6((r * c) / N), observed: r6(totals[i] / R), convention: 'exact' }] : [])),
  ];
  const series = [
    { id: 'pmf', kind: 'pmf', tone: 'accent', label: `exact ${law} law $P(X = s)$`, x: xs, y: P.map(r6) },
    { id: 'freq', kind: 'points', tone: 'muted', label: 'simulated frequency', x: xs, y: freq.map((c) => r6(c / R)) },
  ];
  const bx = xs.filter((s) => bands[s]);
  if (bx.length) series.push({ id: 'band', kind: 'band', tone: 'muted', label: `$\\pm${BAND_Z}$ s.e.`, x: bx, y: bx.map((s) => bands[s][0]), y2: bx.map((s) => bands[s][1]) });
  const formula = replace
    ? [`P(X = s) = C_{${r}}^{s} \\left(\\tfrac{${m}}{${N}}\\right)^{s} \\left(1 - \\tfrac{${m}}{${N}}\\right)^{${r} - s}`,
       `P(X = ${mode}) = C_{${r}}^{${mode}} \\left(\\tfrac{${m}}{${N}}\\right)^{${mode}} \\left(\\tfrac{${N - m}}{${N}}\\right)^{${r - mode}} = ${r6(P[mode])}`]
    : [`P(X = s) = \\dfrac{C_{${m}}^{s}\\, C_{${N - m}}^{${r} - s}}{C_{${N}}^{${r}}}`,
       `P(X = ${mode}) = \\dfrac{C_{${m}}^{${mode}}\\, C_{${N - m}}^{${r - mode}}}{C_{${N}}^{${r}}} = \\dfrac{${(binom(m, mode) * binom(N - m, r - mode)).toString()}}{${q.toString()}} = ${r6(P[mode])}`];
  formula.push(`MX = r\\,\\dfrac{m}{N} = ${r} \\cdot \\dfrac{${m}}{${N}} = ${r6(mean)}`);
  const notes = [
    `The urn holds $N = ${N}$ balls; $X$ counts the balls of colour ${f + 1} ($m = ${m}$) among the $r = ${r}$ drawn.`,
    replace
      ? 'With replacement every draw sees the same urn, so the draws are independent trials with $p = m/N$: $X$ is binomial.'
      : 'Without replacement the urn changes after every draw: $X$ is hypergeometric (L1, formula 3). Its variance is smaller by the factor $\\frac{N-r}{N-1}$.',
    simNote(R),
  ];
  // The recorded trial (#356) for view 4: repetition 0, the sample urn.samples[0]; X counts colour f + 1 in it.
  const first = samples[0] ?? { balls: [], colours: [] };
  const hits0 = first.colours.filter((c) => c === f).length;
  const trial = trialOf(4, { balls: first.balls, colours: first.colours, hits: hits0 }, { colour: f + 1 }, hits0 > 0,
    `${hits0} of ${r} drawn ${hits0 === 1 ? 'is' : 'are'} colour ${f + 1}; target: at least one ball of colour ${f + 1}`);
  if (!replace && v.draws > N) notes.unshift(`Without replacement the urn has only ${N} balls, so $r$ is ${N}, not ${v.draws}.`);
  return {
    axes: { x: `balls of colour ${f + 1} in the sample $s$`, y: 'probability' },
    readouts, series, notes, formula,
    urn: { counts, replace, r, focus: f, samples, law: p.map((x) => fraction(x, q)) },
    trial,
  };
}

/** The lecture's printed answers for n = 5 (L1 §Classical method, the example after formula (4)). */
export const LECTURE_N5 = ['24/625', '48/125', '12/25', '12/125', '1/625'];

// ---------- parameters, stations ----------
const params = [
  { key: 'view', label: 'Show (1 urn counts · 2 hypergeometric law, L1 ex. 8 · 3 balls in boxes, empty boxes · 4 your own urn)', min: 1, max: 4, step: 1, default: 4 },
  { key: 'scheme', label: 'Scheme (0 ordered with replacement · 1 ordered without · 2 unordered without · 3 unordered with replacement)', min: 0, max: 3, step: 1, default: 3, when: { view: [1] } },
  { key: 'n', label: 'Balls in the urn $n$', min: 1, max: 12, step: 1, default: 3, when: { view: [1] } },
  { key: 'k', label: 'Sample size $k$', min: 0, max: 8, step: 1, default: 2, when: { view: [1] } },
  { key: 'N', label: 'Balls in the urn $n$', min: 2, max: 60, step: 1, default: 10, when: { view: [2] } },
  { key: 'K', label: 'Red balls $k$', min: 0, max: 60, step: 1, default: 4, when: { view: [2] } },
  { key: 'r', label: 'Drawn without replacement $r$', min: 1, max: 60, step: 1, default: 4, when: { view: [2] } },
  { key: 's', label: 'Red in the sample $s$', min: 0, max: 60, step: 1, default: 2, when: { view: [2] } },
  { key: 'balls', label: 'Balls $n$', min: 1, max: 12, step: 1, default: 5, when: { view: [3] } },
  { key: 'boxes', label: 'Boxes $m$', min: 1, max: 12, step: 1, default: 5, when: { view: [3] } },
  ...[5, 3, 2, 0, 0, 0].map((d, i) => ({ key: `c${i + 1}`, label: `Balls of colour ${i + 1} $m_${i + 1}$`, min: 0, max: 30, step: 1, default: d, when: { view: [4] } })),
  { key: 'replace', label: 'Drawing (0 without replacement · 1 with replacement)', min: 0, max: 1, step: 1, default: 0, when: { view: [4] } },
  { key: 'draws', label: 'Balls drawn $r$', min: 1, max: 30, step: 1, default: 5, when: { view: [4] } },
  { key: 'focus', label: 'Colour counted (1 first · 2 second · 3 third · 4 fourth · 5 fifth · 6 sixth)', min: 1, max: 6, step: 1, default: 1, when: { view: [4] } },
  { key: 'R', label: 'Simulated repetitions $R$', min: 100, max: 20000, step: 100, default: 2000 },
];
export const meta = { id: 'lecture-combinatorics', lectures: ['L1'], title: 'Urn schemes, the hypergeometric law, balls in boxes and your own urn', params };
export const stations = { urn: { params } };

const clampInt = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
function normalize(q) {
  const out = {};
  for (const p of params) out[p.key] = clampInt(q[p.key], p.min, p.max, p.default);
  out.K = Math.min(out.K, out.N);
  out.r = Math.min(out.r, out.N);
  out.s = Math.min(out.s, out.r);
  return out;
}

// ---------- the recorded trial (#356) ----------
// One extra, optional result field `trial: { view, sample, target, matched, label }` so the UI can show the outcome of a
// single draw without drawing randomness of its own. It is repetition i = 0 of the same seeded stream the counters use
// (drawUrn / drawRed / drawBoxes with i = 0), and `matched` is exactly whether repetition 0 counted as a hit of the event
// that view's counters measure:
//   view 1 (numbered balls): sample = the drawn numbers (sorted when unordered); target = "all k numbers equal", the event of
//     the readout `same` (counter allEqual: k > 0 and every ball equals the first). With k = 0 nothing can match; when the
//     scheme admits no sample (N = 0, e.g. k > n without replacement) nothing is drawn and sample is null.
//   view 2 (red/white balls): sample = the number of red balls among the r drawn; target = s, the event A_s of the readout
//     `ps` (counter freq[s]); matched = (red count === s).
//   view 3 (balls in boxes): sample = { boxes: box of each ball, empty: number of empty boxes }; target = 0 empty boxes
//     ("no box stays empty", the readout `empty0`, counter freq[0]); matched = (empty === 0). The view counts every e at
//     once, so its first listed event is the one the trial is compared with.
//   view 4 (your own urn, #89): sample = { balls, colours, hits } of repetition 0 (= urn.samples[0]); target = { colour: the
//     focus colour }; hits = X, the count of that colour, the variable whose law the view shows; matched = (hits > 0).
const trialOf = (view, sample, target, matched, label) => ({ view, sample, target, matched, label });
// #551: views 1–3 also return `urnTrial`, the same repetition 0 as the station draws it (contract type `UrnTrial`):
//   view 1 { kind: 'numbers', n, replace, ordered, order: the balls in draw order, bar: index of its sample in
//     `urnSamples` (null when the samples are not listed) }; view 2 { kind: 'red', n, red, order: ball ids in draw order
//     (ids below `red` are red), bar: red count }; view 3 { kind: 'boxes', m, placed: box of each ball, bar: empty boxes }.
//   It reads the very draw the counters made (no extra randomness), so readouts and series are unchanged.

const simNote = (R) => `Simulated frequencies come from ${R} seeded repetitions; bands are $\\pm${BAND_Z}$ standard errors, omitted when $R\\,P(1-P) < ${MIN_SPREAD}$.`;

function runUrn({ scheme, n, k, R }, seed) {
  const N = urnCount(scheme, n, k);
  const listed = N <= BigInt(LIST_UP_TO) && N > 0n;
  const outcomes = listed ? urnOutcomes(scheme, n, k) : [];
  const keyOf = (s) => s.join(',');
  const index = new Map(outcomes.map((s, j) => [keyOf(s), j]));
  const hits = new Array(outcomes.length).fill(0);
  let allEqual = 0;
  if (N > 0n) {
    for (let i = 0; i < R; i++) {
      const s = drawUrn(scheme, n, k, seed, i);
      if (listed) hits[index.get(keyOf(s))]++;
      if (k > 0 && s.every((b) => b === s[0])) allEqual++;
    }
  }
  const order = N > 0n ? drawUrnOrder(scheme, n, k, seed, 0) : null;
  const first = order && (URN_SCHEMES[scheme].ordered ? [...order] : [...order].sort((x, y) => x - y));
  const sameNumber = first != null && k > 0 && first.every((b) => b === first[0]);
  const trial = trialOf(1, first, { event: 'all-equal', text: 'all k numbers equal' }, sameNumber,
    first == null ? 'no sample exists for these parameters' : `drawn ${first.length ? `(${first.join(', ')})` : 'nothing (k = 0)'}; target: all k numbers equal`);
  const exact = outcomes.map((s) => urnOutcomeProbability(scheme, n, k, s));
  const { ordered, repetition } = URN_SCHEMES[scheme];
  const unorderedWithReplacement = !ordered && repetition;
  const unequalWeights = unorderedWithReplacement && n > 1 && k > 1;
  // "All k balls show the same number": n of the n^k ordered draws, whatever scheme lists the outcome.
  const pSame = k === 0 ? null : repetition ? ratio(BigInt(n), BigInt(n) ** BigInt(k)) : k === 1 ? 1 : 0;
  const lectureBoxes = identicalBallsInBoxes(n, k);
  const readouts = [
    { key: 'count', label: `Number of samples, ${URN_SCHEMES[scheme].title}`, observed: listed ? outcomes.length : null, theory: N.toString(), unit: 'samples', convention: listed ? 'observed: every sample enumerated and counted' : `more than ${LIST_UP_TO} or none: exact count only` },
    { key: 'cbar', label: 'Combinations with repetition $\\bar{C}_n^{\\,k} = C_{n+k-1}^{\\,k}$ ($k$ balls from $n$, order ignored)', theory: binom(n + k - 1, k).toString(), unit: 'samples', convention: 'formula' },
    { key: 'lectureBoxes', label: 'Lecture ex. 6: $C_{n+k-1}^{\\,k-1}$ counts $n$ identical balls in $k$ boxes', theory: k === 0 ? null : lectureBoxes.toString(), unit: 'placements', convention: 'a different problem: equals $\\bar{C}_n^{\\,k}$ only when $n = k$' },
    { key: 'same', label: 'Probability that all $k$ balls carry the same number, drawn one at a time', theory: r6(pSame), observed: N > 0n && k > 0 ? r6(allEqual / R) : null, band: pSame == null ? null : band(pSame, R), convention: 'exact, sequential draws' },
  ];
  if (unequalWeights) {
    readouts.push({ key: 'sameNaive', label: 'The same event if all $\\bar{C}_n^{\\,k}$ samples were equally likely', theory: r6(Number(n) / Number(binom(n + k - 1, k))), convention: 'wrong model: multisets are not equally likely' });
  }
  const series = listed
    ? [
        { id: 'exact', kind: 'pmf', tone: 'accent', label: 'exact probability of each sample', x: outcomes.map((_, j) => j), y: exact.map(({ p, q }) => r6(ratio(p, q))) },
        { id: 'freq', kind: 'points', tone: 'muted', label: 'simulated frequency', x: outcomes.map((_, j) => j), y: hits.map((h) => r6(h / R)) },
        ...(exact.every(({ p, q }) => band(ratio(p, q), R))
          ? [{ id: 'band', kind: 'band', tone: 'muted', label: `$\\pm${BAND_Z}$ s.e.`, x: outcomes.map((_, j) => j), y: exact.map(({ p, q }) => band(ratio(p, q), R)[0]), y2: exact.map(({ p, q }) => band(ratio(p, q), R)[1]) }]
          : []),
      ]
    : [];
  const notes = [
    ordered ? 'Order matters: (1, 2) and (2, 1) are different samples.' : 'Order is ignored: a sample is the sorted set (or multiset) of numbers.',
    repetition ? 'With replacement: the ball goes back before the next draw.' : 'Without replacement: a ball leaves the urn once drawn.',
    simNote(R),
  ];
  if (unorderedWithReplacement) {
    notes.push(unequalWeights
      ? 'Drawn one at a time, a multiset with multiplicities $m_i$ has probability $k!/(m_1!\\cdots m_n!\\,n^k)$: the $\\bar{C}_n^{\\,k}$ samples are counted, not equally likely.'
      : 'With zero draws there is one empty sample. With zero or one draw, or only one ball in the urn, all possible multisets are equally likely.');
  }
  return {
    axes: { x: 'sample, in lexicographic order', y: 'probability' },
    readouts, series, notes,
    urnSamples: outcomes.map((s, j) => ({ sample: s, exact: fraction(exact[j].p, exact[j].q), observed: hits[j] })),
    trial,
    ...(order ? { urnTrial: { kind: 'numbers', n, replace: repetition, ordered, order, bar: listed ? index.get(keyOf(first)) : null } } : {}),
  };
}

function runHyper({ N, K, r, s, R }, seed) {
  const { p, q } = hypergeometric(N, K, r);
  const freq = new Array(r + 1).fill(0);
  for (let i = 0; i < R; i++) freq[drawRed(N, K, r, seed, i)]++;
  const P = p.map((v) => ratio(v, q));
  const sum = p.reduce((a, b) => a + b, 0n);
  const mean = (r * K) / N;
  const variance = N > 1 ? (r * (K / N) * (1 - K / N) * (N - r)) / (N - 1) : 0;
  const xs = p.map((_, j) => j);
  const bands = P.map((v) => band(v, R));
  const balls0 = drawRedBalls(N, r, seed, 0);
  const red0 = balls0.filter((b) => b < K).length;
  const trial = trialOf(2, red0, s, red0 === s, `${red0} red among ${r} drawn; target: A_${s} (exactly ${s} red)`);
  const readouts = [
    { key: 'ps', label: `$P(A_{${s}}) = C_{${K}}^{${s}}\\,C_{${N - K}}^{${r - s}} / C_{${N}}^{${r}}$`, theory: r6(P[s]), exact: fraction(p[s], q), observed: r6(freq[s] / R), band: bands[s], convention: 'exact, formula (3)' },
    { key: 'sum', label: '$\\sum_s P(A_s)$', theory: fraction(sum, q), observed: r6(freq.reduce((a, b) => a + b, 0) / R), convention: 'exact: Vandermonde, $\\sum_s C_k^s C_{n-k}^{r-s} = C_n^r$' },
    { key: 'mean', label: 'Mean red count $rk/n$', theory: r6(mean), observed: r6(freq.reduce((a, c, j) => a + c * j, 0) / R), convention: 'exact' },
    { key: 'variance', label: 'Variance $r\\frac{k}{n}(1-\\frac{k}{n})\\frac{n-r}{n-1}$', theory: r6(variance), convention: 'exact' },
  ];
  const series = [
    { id: 'pmf', kind: 'pmf', tone: 'accent', label: 'exact $P(A_s)$', x: xs, y: P.map(r6) },
    { id: 'freq', kind: 'points', tone: 'muted', label: 'simulated frequency', x: xs, y: freq.map((f) => r6(f / R)) },
  ];
  const bx = xs.filter((j) => bands[j]);
  if (bx.length) series.push({ id: 'band', kind: 'band', tone: 'muted', label: `$\\pm${BAND_Z}$ s.e.`, x: bx, y: bx.map((j) => bands[j][0]), y2: bx.map((j) => bands[j][1]) });
  return {
    axes: { x: 'red balls in the sample $s$', y: 'probability' },
    readouts, series,
    notes: [
      `Urn of $n = ${N}$ balls, $k = ${K}$ red; $r = ${r}$ drawn without replacement. $P(A_s) = 0$ outside $\\max(0, r-n+k) \\le s \\le \\min(r, k)$.`,
      simNote(R),
    ],
    pmf: p.map((v) => fraction(v, q)),
    trial,
    urnTrial: { kind: 'red', n: N, red: K, order: balls0, bar: red0 },
  };
}

function runBoxes({ balls, boxes, R }, seed) {
  const { p, q } = emptyBoxes(balls, boxes);
  const freq = new Array(boxes).fill(0);
  for (let i = 0; i < R; i++) freq[drawEmpty(balls, boxes, seed, i)]++;
  const P = p.map((v) => ratio(v, q));
  const xs = p.map((_, e) => e);
  const bands = P.map((v) => band(v, R));
  const placed = drawBoxes(balls, boxes, seed, 0);
  const empty0 = boxes - new Set(placed).size;
  const trial = trialOf(3, { boxes: placed, empty: empty0 }, 0, empty0 === 0, `${empty0} empty box${empty0 === 1 ? '' : 'es'}; target: no empty box (e = 0)`);
  const readouts = xs.map((e) => ({
    key: `empty${e}`, label: `$P(e = ${e})$, $e$ the number of empty boxes`, theory: r6(P[e]), exact: fraction(p[e], q), observed: r6(freq[e] / R), band: bands[e],
    convention: 'exact: $C_m^e\\,S(n, m-e)\\,(m-e)!/m^n$',
    ...(balls === 5 && boxes === 5 ? { lecture: LECTURE_N5[e] } : {}),
  }));
  readouts.push({ key: 'total', label: 'Placements $m^n$', theory: q.toString(), unit: 'placements', convention: 'each ball picks its box independently' });
  const series = [
    { id: 'pmf', kind: 'pmf', tone: 'accent', label: 'exact $P(e)$', x: xs, y: P.map(r6) },
    { id: 'freq', kind: 'points', tone: 'muted', label: 'simulated frequency', x: xs, y: freq.map((f) => r6(f / R)) },
  ];
  const bx = xs.filter((e) => bands[e]);
  if (bx.length) series.push({ id: 'band', kind: 'band', tone: 'muted', label: `$\\pm${BAND_Z}$ s.e.`, x: bx, y: bx.map((e) => bands[e][0]), y2: bx.map((e) => bands[e][1]) });
  const notes = [
    'Balls and boxes are distinguishable, so all $m^n$ placements are equally likely (L1: a simple random choice).',
    'A placement with $r_i$ balls in box $i$ can happen in $n!/(r_1!\\cdots r_m!)$ ways, the polynomial coefficient of formula (4).',
    simNote(R),
  ];
  if (balls === 5 && boxes === 5) notes.push('The lecture answers for $n = 5$: 24/625, 48/125, 12/25, 12/125, 1/625; all five agree with the exact values.');
  return { axes: { x: 'empty boxes $e$', y: 'probability' }, readouts, series, notes, pmf: p.map((v) => fraction(v, q)), trial,
    urnTrial: { kind: 'boxes', m: boxes, placed, bar: empty0 } };
}

export function run(q = {}, { seed = 1 } = {}) {
  const v = normalize(q);
  const s = seed >>> 0;
  if (v.view === 2) return runHyper(v, s);
  if (v.view === 3) return runBoxes(v, s);
  if (v.view === 4) return runOwn(v, s);
  return runUrn(v, s);
}
