// Lecture 9, step 1 (#397): the characteristic function as unit arrows. Every value x_j of a Bernoulli(p) sample is the
// unit arrow e^{itx_j}; their mean is the empirical φ̂(t), and it settles on the exact φ(t) = q + p·e^{it}.
// Pure module: no DOM. The values come from the simulation engine's fixture stream, so the figure is repeatable.
import { fixtureUint32 } from '../../kernels/simulation-engine/engine.mjs';

const STREAM = 7;
const uni = (seed, i) => (fixtureUint32(seed, STREAM, i) + 0.5) / 2 ** 32;

/** n values x_j in {0, 1}: x_j = 1 with probability p. */
export function bernoulliValues(p, n, seed) {
  const xs = new Uint8Array(n);
  for (let j = 0; j < n; j++) xs[j] = uni(seed, j) < p ? 1 : 0;
  return xs;
}

/** The arrows of the values xs at parameter t: their angles t·x_j, their mean φ̂(t) and the exact φ(t). */
export function arrowsFrom(xs, p, t) {
  const n = xs.length;
  const angles = new Float64Array(n);
  let re = 0, im = 0;
  for (let j = 0; j < n; j++) {
    const a = t * xs[j];
    angles[j] = a;
    re += Math.cos(a);
    im += Math.sin(a);
  }
  return { angles, mean: [re / n, im / n], exact: [1 - p + p * Math.cos(t), p * Math.sin(t)] };
}

/** The same, for a sample of n values drawn with seed. */
export function arrowsAt(p, t, n, seed) {
  return arrowsFrom(bernoulliValues(p, n, seed), p, t);
}
