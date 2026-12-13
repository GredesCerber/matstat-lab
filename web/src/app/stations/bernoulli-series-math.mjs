/**
 * #552: what the success/failure model of the Frequency and Bernoulli stations shows, rebuilt only from the kernel's
 * `bernoulliSeries` (and, for the field, its `surface`). Nothing here draws a random number.
 */

/** The steps of a path: trial i, its outcome, the successes k so far and the frequency k / i (the chart's value at n = i). */
export function pathSteps(data) {
  if (!data || data.kind !== 'path' || !Array.isArray(data.trials)) return [];
  let k = 0;
  return data.trials.map((success, j) => {
    if (success) k++;
    return { i: j + 1, success: Boolean(success), k, freq: k / (j + 1) };
  });
}

/** The same rule as the kernel's readout: a series is inside when |k/n − p| ≤ ε (with the kernel's 1e-12 slack). */
export const insideTolerance = (count, n, p, eps) => Math.abs(count / n - p) <= eps + 1e-12;

/** Series j of view 1: its count, share k/n, distance from p and verdict. */
export function seriesVerdict(data, j) {
  if (!data || data.kind !== 'series' || !Array.isArray(data.counts) || j < 0 || j >= data.counts.length) return null;
  const count = data.counts[j], share = count / data.n;
  return { index: j, count, share, gap: Math.abs(share - data.p), inside: insideTolerance(count, data.n, data.p, data.eps) };
}

/** The share of all R series inside the tolerance: the readout's observed value before rounding. */
export const insideShare = (data) => (data && data.kind === 'series' && data.R > 0 ? data.inside / data.R : null);

/** The (n, k) cell of the field: its exact P_n(k) from `surface.z` and the approximation from `surface.overlay`. */
export function fieldCell(surface, n, k) {
  if (!surface || !Array.isArray(surface.z) || !Array.isArray(surface.x) || !Array.isArray(surface.y)) return null;
  const row = surface.y.indexOf(n), col = surface.x.indexOf(k);
  if (row < 0 || col < 0) return null;
  const exact = surface.z[row]?.[col];
  if (!Number.isFinite(exact)) return null;
  const approx = surface.overlay?.[row]?.[col];
  return { n, k, exact, approx: Number.isFinite(approx) ? approx : null, row, col };
}

/** A cell moved to the nearest one the field has: n among `surface.y`, k among `surface.x`. */
export function clampCell(surface, n, k) {
  const ys = surface?.y ?? [], xs = surface?.x ?? [];
  if (!ys.length || !xs.length) return null;
  const near = (list, v) => list.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best), list[0]);
  return { n: near(ys, n), k: near(xs, k) };
}
