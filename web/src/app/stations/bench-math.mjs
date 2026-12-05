/**
 * The lab bench: tangible experiments beside a station's charts (needles, darts, urns, coins, dice, a Galton board).
 * Everything here is pure and seeded, so a bench replays the same throws from the same seed and the tests can check
 * every count against its exact law. lab-bench.tsx only animates and draws what these functions return.
 */

/** Seeded uniform numbers in [0, 1) (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Binomial coefficient C(n, k) as a float (exact for the sizes a bench uses). */
export function choose(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return c;
}

/** P(X = k) for k = 0…n, X ~ Bin(n, p). */
export function binomialPmf(n, p) {
  return Array.from({ length: n + 1 }, (_, k) => choose(n, k) * p ** k * (1 - p) ** (n - k));
}

/** P(X = j) for j = 0…k: j marked balls among k drawn without replacement from N balls, M of them marked. */
export function hypergeometricPmf(N, M, k) {
  const all = choose(N, k);
  return Array.from({ length: k + 1 }, (_, j) => (choose(M, j) * choose(N - M, k - j)) / all);
}

/**
 * Buffon's needle: a needle of length `l` falls on a floor ruled every `d` (l ≤ d). The centre lands uniformly on
 * the board (width × height in floor units), the angle uniformly in [0, π). It crosses a line when the distance from
 * its centre to the nearest line is at most (l/2)·sin θ.
 */
export function throwNeedle(r, l, d, width, height) {
  const x = r() * width, y = r() * height, theta = r() * Math.PI;
  const half = (l / 2) * Math.sin(theta);
  const below = y - Math.floor(y / d) * d;
  const dist = Math.min(below, d - below);
  return { x, y, theta, cross: dist <= half };
}
/** The probability that a needle crosses a line, 2l/(πd). */
export const buffonP = (l, d) => (2 * l) / (Math.PI * d);
/** Buffon's estimate of π from n throws with m crossings, 2ln/(dm) (null before the first crossing). */
export const buffonPi = (l, d, n, m) => (m > 0 ? (2 * l * n) / (d * m) : null);

/** A dart lands uniformly in the unit square; it scores when it falls in the quarter disc x² + y² ≤ 1. */
export function throwDart(r) {
  const x = r(), y = r();
  return { x, y, hit: x * x + y * y <= 1 };
}

/**
 * One draw of k balls from an urn of `white` white and `yellow` yellow balls, with or without replacement.
 * Returns the colours in order (1 = yellow) and the indices of the balls that left the urn.
 */
export function drawFromUrn(r, white, yellow, k, replace) {
  const N = white + yellow;
  const left = Array.from({ length: N }, (_, i) => i);
  const picks = [];
  for (let i = 0; i < k; i++) {
    const at = Math.floor(r() * left.length);
    picks.push(left[at]);
    if (!replace) left.splice(at, 1);
  }
  // balls 0…yellow−1 are yellow, the rest white
  return { picks, colours: picks.map((b) => (b < yellow ? 1 : 0)), yellow: picks.filter((b) => b < yellow).length };
}
/** The exact law of the number of yellow balls in one draw. */
export const urnLaw = (white, yellow, k, replace) =>
  replace ? binomialPmf(k, yellow / (white + yellow)) : hypergeometricPmf(white + yellow, yellow, k);

/** A coin (2 faces) or a die (6 faces): the face that comes up, 1…faces. */
export const roll = (r, faces) => 1 + Math.floor(r() * faces);

/** Events on two dice, each with its exact count m of the 36 outcomes. */
export const DICE_EVENTS = {
  sum: { test: (a, b, s) => a + b === s },
  double: { test: (a, b) => a === b },
  atLeast: { test: (a, b, s) => a + b >= s },
  firstBigger: { test: (a, b) => a > b },
};
/** The outcomes (a, b) of Ω = {1…6}² in event `id` with parameter s, and so m. */
export function diceEvent(id, s) {
  const out = [];
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (DICE_EVENTS[id].test(a, b, s)) out.push([a, b]);
  return out;
}

/**
 * A Galton board of n rows: at each peg the ball goes right with probability p. Returns the path (0 left, 1 right)
 * and the bin k it lands in, the number of right turns.
 */
export function galton(r, n, p) {
  const path = Array.from({ length: n }, () => (r() < p ? 1 : 0));
  return { path, k: path.reduce((s, v) => s + v, 0) };
}
/** de Moivre–Laplace: the normal density with the binomial's mean np and variance npq, at x. */
export const laplaceDensity = (n, p, x) => {
  const v = n * p * (1 - p);
  return Math.exp(-((x - n * p) ** 2) / (2 * v)) / Math.sqrt(2 * Math.PI * v);
};

/**
 * Bayes with urns: urns of several kinds, `count[i]` urns of kind i, each holding `yellow[i]` yellow balls of
 * `size`. A trial picks an urn uniformly from all of them, then a ball from that urn. Returns the kind and the colour.
 */
export function bayesTrial(r, count, yellow, size) {
  const total = count.reduce((s, c) => s + c, 0);
  let u = r() * total, kind = 0;
  while (kind < count.length - 1 && u >= count[kind]) u -= count[kind++];
  const ball = Math.floor(r() * size);
  return { kind, ball, yellow: ball < yellow[kind] };
}
/** Priors P(H_i), likelihoods P(A | H_i), P(A) by total probability, and posteriors P(H_i | A). */
export function bayesLaw(count, yellow, size) {
  const total = count.reduce((s, c) => s + c, 0);
  const prior = count.map((c) => c / total);
  const like = yellow.map((y) => y / size);
  const pa = prior.reduce((s, p, i) => s + p * like[i], 0);
  return { prior, like, pa, post: prior.map((p, i) => (pa > 0 ? (p * like[i]) / pa : 0)) };
}

/** Parse a typed throw count: digits with optional spaces, 1…limit; null when it is not one. */
export function parseCount(text, limit = 100000) {
  const s = String(text).replace(/[\s  ]/g, '');
  if (!/^\d{1,7}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= limit ? n : null;
}
