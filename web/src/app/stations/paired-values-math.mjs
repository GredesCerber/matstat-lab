/**
 * #556: what the paired-values models show, rebuilt from the kernel's `pairedValues` record alone: each input carried
 * through φ into its output bin, a pair's signed contribution to the covariance, and a permutation's fixed points.
 * Nothing here draws a random number.
 */

/** φ of the Transform station, chosen as the kernel chooses it. */
export function transformMap({ phi, alpha, b, beta }) {
  if (phi === 0) return (x) => alpha * x + b;
  if (phi === 1) return Math.exp;
  if (phi === 2) return (x) => Math.exp(-beta * x);
  return (x) => x * x;
}

/** The histogram bin of y on [lo, hi] with `bins` equal bins, as the kernel counts it; null outside the range. */
export function outputBin(y, lo, hi, bins) {
  const k = Math.floor((y - lo) / ((hi - lo) / bins));
  if (k >= 0 && k < bins) return k;
  if (y === hi) return bins - 1;
  return null;
}

/** One row per shown pair. */
export function placePairs(model) {
  switch (model.kind) {
    case 'map': {
      const bins = model.counts.length, w = (model.hi - model.lo) / bins;
      return model.xs.map((x, i) => {
        const y = model.ys[i], bin = outputBin(y, model.lo, model.hi, bins);
        return { pair: i + 1, x, y, bin, from: bin == null ? null : model.lo + bin * w, to: bin == null ? null : model.lo + (bin + 1) * w, count: bin == null ? null : model.counts[bin] };
      });
    }
    case 'atom':
      return model.xs.map((x, i) => ({ pair: i + 1, x, y: model.ys[i] }));
    case 'pairs':
      return model.xs.map((x, i) => {
        const y = model.ys[i], dx = x - model.mx, dy = y - model.my;
        return { pair: i + 1, x, y, dx, dy, product: dx * dy };
      });
    default:
      return [];
  }
}

/** The sign of a contribution: +1, −1 or 0. */
export const signOf = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

/** The places of a permutation whose own card came back (zero-based). */
export function fixedPoints(perm) {
  return perm.flatMap((v, i) => (v === i ? [i] : []));
}

/** The matching draw: its fixed points, their count and the count bar it belongs to. */
export function matchingOutcome(model) {
  const fixed = fixedPoints(model.perm), bar = model.ks.indexOf(fixed.length);
  return { fixed, count: fixed.length, bar, draws: bar < 0 ? 0 : model.counts[bar] };
}
