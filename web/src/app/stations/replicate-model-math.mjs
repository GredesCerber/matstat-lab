// #559: one replicate behind the Estimation, Confidence and Homogeneity stations. Everything the replicate model shows is
// reconstructed here from the kernel's `replicate` payload alone, with the method's own formula, so a test can check it
// against the kernel's readouts and chart. Nothing here draws a random number.

/** Estimation: the shared squared deviations of one sample and both variance estimates built from them. */
export function estimationTrace(rep) {
  const n = rep.sample.length;
  const mean = rep.sample.reduce((s, v) => s + v, 0) / n;
  const squares = rep.sample.map((v) => (v - mean) ** 2);
  const sum = squares.reduce((s, v) => s + v, 0);
  return { n, mean, squares, sum, varN: sum / n, varN1: sum / (n - 1), truth: rep.truth };
}

/**
 * Confidence: one traced interval from its estimate and the critical value to its endpoints. For a mean the half-width
 * is critical × standard error, SE = √(s²/n); for the normal approximation of a variance SE = √(2/(n − 1))·s²; the χ²
 * interval of a variance is ((n − 1)s²/χ²_upper, (n − 1)s²/χ²_lower).
 */
export function intervalTrace(rep, trace) {
  const { n, critical, truth } = rep;
  let lower, upper, se = null, half = null;
  if (rep.method === 'chi2-variance') {
    lower = (n - 1) * trace.s2 / critical[1];
    upper = (n - 1) * trace.s2 / critical[0];
  } else {
    // In the kernel's own order of operations, so the endpoints agree to the last digit.
    se = rep.target === 'variance' ? Math.sqrt(2 / (n - 1)) * trace.s2 : Math.sqrt(trace.s2 / n);
    half = rep.target === 'variance' ? critical[0] * Math.sqrt(2 / (n - 1)) * trace.s2 : critical[0] * se;
    lower = trace.estimate - half;
    upper = trace.estimate + half;
  }
  return { index: trace.index, estimate: trace.estimate, se, half, lower, upper, covers: lower <= truth && truth <= upper, truth };
}

/** Homogeneity: the first trial's proportions, pooled proportion and standardized difference against the cutoff. */
export function homogeneityTrace(rep) {
  const { m1, n1, m2, n2, critical } = rep;
  const p1 = m1 / n1, p2 = m2 / n2, pooled = (m1 + m2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  const z = se > 0 ? (p1 - p2) / se : null;
  return { p1, p2, pooled, se, z, reject: z === null ? null : Math.abs(z) > critical, critical, rate: rep.valid ? rep.rejected / rep.valid : null };
}

/** The stages the model reveals, one at a time while the station plays: the last one is the full outcome. */
export const stagesOf = (rep) => (rep.kind === 'estimation' ? 3 : 4);

/**
 * The marks the station adds to its chart for this replicate (labels in the current language come from the caller):
 * the two estimates of the spread view as dots above the histograms, the traced intervals' endpoints on the ladder, or
 * the method's observed coverage at the chosen n. The other views get none.
 */
export function replicateSeries(rep, series, labels) {
  if (!rep) return [];
  if (rep.kind === 'estimation' && rep.view === 0) {
    const tr = estimationTrace(rep);
    const top = Math.max(0, ...series.filter((s) => s.kind === 'hist').flatMap((s) => s.y.filter(Number.isFinite)));
    const h = (top || 1) * 1.08;
    return [
      { id: 'replicate-n1', kind: 'points', tone: 'divisor-n1', marker: 'dot', label: labels.varN1, x: [tr.varN1], y: [h] },
      { id: 'replicate-n', kind: 'points', tone: 'divisor-n', marker: 'dot', label: labels.varN, x: [tr.varN], y: [h] },
    ];
  }
  if (rep.kind === 'interval' && rep.view === 1) {
    const ends = rep.traces.flatMap((tr) => { const c = intervalTrace(rep, tr); return [[c.lower, tr.index], [c.upper, tr.index]]; });
    return [{ id: 'replicate-trace', kind: 'points', tone: 'signal', marker: 'open', label: labels.trace, x: ends.map((e) => e[0]), y: ends.map((e) => e[1]) }];
  }
  if (rep.kind === 'interval' && rep.view === 0) {
    return [{ id: 'replicate-coverage', kind: 'points', tone: 'signal', marker: 'open', label: labels.coverage, x: [rep.n], y: [rep.hits / rep.total] }];
  }
  return [];
}
