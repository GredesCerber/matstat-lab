// #557: the arithmetic the terms model shows, reconstructed from the kernel's `terms` payload alone (no random draws).

/** At most this many term chips: beyond it, the first ten, a gap (null) and the last term. */
export const SHOWN_TERMS = 12;
export function shownTerms(values) {
  return values.length <= SHOWN_TERMS ? values.slice() : [...values.slice(0, SHOWN_TERMS - 2), null, values[values.length - 1]];
}
/** The sum of the terms, added left to right as the kernel adds them. */
export const foldSum = (values) => values.reduce((acc, v) => acc + v, 0);
/** (mean − mu)·√n/sigma: the standardized mean of a replicate. */
export const standardize = (mean, mu, sigma, n) => ((mean - mu) * Math.sqrt(n)) / sigma;
/** The running-mean update ((n − 1)·prev + x)/n; at n = 1 the mean is the observation. */
export const stepMean = ({ n, x, prev }) => (prev == null ? x : ((n - 1) * prev + x) / n);
/** Whether a value lies in the bar [lo, hi). */
export const inBar = (value, edges) => Array.isArray(edges) && value >= edges[0] && value < edges[1];
/** Whether the reveal should animate: only while the experiment plays and motion is allowed. */
export const shouldReveal = ({ playing, reduced }) => Boolean(playing && !reduced);
