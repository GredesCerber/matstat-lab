// Numbers behind the L6 figure "random pair": a function of one variable, the joint and the conditional law,
// covariance, correlation and regression. Everything comes from the kernel the stations use (lecture-random-vectors):
// the pairs are the points of the Scatter station, the map draws on the streams of the Transform station, so the same
// seed and parameters give the stations' own numbers. Pure module: no DOM.
import { fixtureUint32 } from '../../kernels/simulation-engine/engine.mjs';
import { makeTransform, PARABOLA, Phi, regressionAngle, RING, run, vectorStats } from '../../kernels/lecture-random-vectors/kernel.mjs';

export { regressionAngle, vectorStats };
/** The station shows at most this many points of a cloud; the figure draws exactly those. */
export const MAX_PAIRS = 1500;
/** Shift and standard deviation of the normal X of the Transform station that the figure keeps fixed. */
export const MAP_SHIFT = 1, MAP_SIGMA = 0.5;
const uni = (seed, stream, i) => (fixtureUint32(seed, stream, i) + 0.5) / 2 ** 32;
const gauss = (seed, stream, i) => Math.sqrt(-2 * Math.log(uni(seed, stream, i))) * Math.cos(2 * Math.PI * uni(seed, stream + 1, i));
const pdf0 = (z) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

/** The pairs of the Scatter station. mode: 0 normal pair, 1 disc, 3 parabola, 4 ring. */
export function pairs({ mode, rho, s1, s2, n }, seed) {
  const { series } = run({ mode, rho, sigma1: s1, sigma2: s2, n, players: 6, reps: 200 }, { seed, station: 'scatter' });
  const points = series.find((s) => s.id === 'points');
  return { xs: points.x, ys: points.y };
}

/** Exact means, standard deviations, covariance and correlation of the law behind the pairs. */
export function pairLaw({ mode, rho, s1, s2 }) {
  const { A, S } = PARABOLA;
  const [mx, my, sx, sy, r] = mode === 0 ? [0, 0, s1, s2, rho]
    : mode === 1 ? [0, 0, 0.5, 0.5, 0]
      : mode === 3 ? [0, (A * A) / 3, A / Math.sqrt(3), Math.sqrt((4 * A ** 4) / 45 + S * S), 0]
        : [0, 0, Math.sqrt((1 + RING.S ** 2) / 2), Math.sqrt((1 + RING.S ** 2) / 2), 0];
  const cov = r * sx * sy;
  return { mx, my, sx, sy, r, cov, sumVar: sx * sx + sy * sy + 2 * cov, slope: (r * sy) / sx, slopeXY: (r * sx) / sy, angle: regressionAngle(r, sx, sy) };
}

/** F(x, y) = P(X < x, Y < y) of a centred normal pair: the integral of φ(t)·P(Y < y | X = t) by Simpson's rule. */
export function jointCdf(x, y, { rho, s1, s2 }) {
  const a = x / s1, b = y / s2;
  if (rho === 1) return Phi(Math.min(a, b));
  if (rho === -1) return Math.max(0, Phi(a) + Phi(b) - 1);
  const c = Math.sqrt(1 - rho * rho), lo = Math.min(-8, a), N = 2000, h = (a - lo) / N;
  let s = 0;
  for (let i = 0; i <= N; i++) { const t = lo + i * h; s += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * pdf0(t) * Phi((b - rho * t) / c); }
  return (s * h) / 3;
}

/** Exact mean and standard deviation of Y given X = x; null where the figure has no closed form (the ring). */
export function conditional(x, { mode, rho, s1, s2 }) {
  if (mode === 0) return { mean: (rho * s2 * x) / s1, sd: s2 * Math.sqrt(1 - rho * rho) };
  if (mode === 1) return Math.abs(x) < 1 ? { mean: 0, sd: Math.sqrt((1 - x * x) / 3) } : null;
  if (mode === 3) return Math.abs(x) <= PARABOLA.A ? { mean: x * x, sd: PARABOLA.S } : null;
  return null;
}
/** Half-width of the strip around x whose points stand for "X = x". */
export const stripHalf = (sx) => 0.2 * sx;
/** The values of Y over the strip |X − x| < half among the first `count` pairs. */
export function strip(xs, ys, x, half, count = xs.length) {
  const out = [];
  for (let i = 0; i < count; i++) if (Math.abs(xs[i] - x) < half) out.push(ys[i]);
  return out;
}
export function meanSd(v) {
  if (v.length < 2) return { mean: v.length ? v[0] : null, sd: null };
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  return { mean, sd: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1)) };
}

/** Y = φ(X) of the Transform station. phi: 0 αx + 1, 1 eˣ, 2 e^(−βx), 3 x² for X ≥ 0. */
export function mapLaw({ phi, alpha, beta, lambda }) {
  const t = makeTransform({ phi, alpha, b: MAP_SHIFT, beta, lambda, sigma: MAP_SIGMA });
  const normal = t.source === 'normal';
  return {
    map: t.map, pdfY: t.pdf, cdfY: t.cdf, range: t.range, normal,
    pdfX: normal ? (x) => pdf0(x / MAP_SIGMA) / MAP_SIGMA : (x) => (x < 0 ? 0 : lambda * Math.exp(-lambda * x)),
    slope: (x) => Math.abs(phi === 0 ? alpha : phi === 1 ? Math.exp(x) : phi === 2 ? beta * Math.exp(-beta * x) : 2 * x),
    domain: normal ? [-1.6, 1.6] : [0, 5 / lambda],
    draw: normal ? (seed, i) => MAP_SIGMA * gauss(seed, 70, i) : (seed, i) => -Math.log(uni(seed, 72, i)) / lambda,
  };
}
/** The densities at x and at y = φ(x): f_Y(y) = f_X(x) / |φ′(x)|. Null outside the values of X. */
export function mapPoint(law, x) {
  const fx = law.pdfX(x), d = law.slope(x), inside = law.normal || x >= 0;
  return inside ? { y: law.map(x), fx, d, fy: d > 0 ? fx / d : null } : { y: null, fx: 0, d: null, fy: null };
}
export function mapDraws(law, seed, n) {
  const xs = Float64Array.from({ length: n }, (_, i) => law.draw(seed, i));
  return { xs, ys: xs.map(law.map) };
}
