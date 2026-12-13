/**
 * #555: where each shown draw of a sample lands, rebuilt from the kernel's `sampleDraws` record alone: the bin or
 * support cell whose bar it adds to, its side of the bound x, or its distance from the sample mean. The station adds
 * no draw of its own.
 */

/** The histogram bin of v: bins start at lo and are `width` wide; the right end of the last bin belongs to it. */
export function binIndex(v, lo, width, bins) {
  return Math.max(0, Math.min(bins - 1, Math.floor((v - lo) / width)));
}

/** One row per shown draw (draw = 1, 2, …), with what the model says about it. */
export function placeDraws(model) {
  const { values } = model;
  switch (model.kind) {
    case 'bins': {
      const bins = model.counts.length;
      return values.map((value, i) => {
        const bin = binIndex(value, model.lo, model.width, bins);
        return { draw: i + 1, value, bin, from: model.lo + bin * model.width, to: model.lo + (bin + 1) * model.width, count: model.counts[bin],
          density: model.counts[bin] / (model.n * model.width) };
      });
    }
    case 'cells':
      return values.map((value, i) => {
        const cell = model.cells.indexOf(value);
        return { draw: i + 1, value, cell, count: model.counts[cell], share: model.counts[cell] / model.n, prob: model.probs[cell] };
      });
    case 'cutoff':
      return values.map((value, i) => ({ draw: i + 1, value, below: value < model.x }));
    case 'deviations':
      return values.map((value, i) => {
        const d = value - model.mean;
        return { draw: i + 1, value, d, d2: d * d };
      });
    default:
      return [];
  }
}

/** The bound: draws shown below it, and the empirical share counted over the whole sample, apart from the exact F(x). */
export function cutoffShare(model) {
  const shownBelow = model.values.filter((v) => v < model.x).length;
  return { shownBelow, shown: model.values.length, below: model.below, n: model.n, share: model.below / model.n, theory: model.theory };
}

/**
 * The variance from the shown draws' squared distances: their sum, the rest of the sample's sum, and the total over the
 * readout's divisor, which is the variance readout itself.
 */
export function deviationTotals(model) {
  const shownSum = placeDraws(model).reduce((s, r) => s + r.d2, 0);
  return { shownSum, restSum: model.sumSq - shownSum, rest: model.n - model.values.length, total: model.sumSq, divisor: model.divisor, variance: model.sumSq / model.divisor };
}
