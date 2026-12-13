// #558: what the Sample and Fit observation model shows, worked out from the kernel's `sampleFit` result alone (no
// random draws, no recomputation of the statistics). The component and the unit tests share these helpers.

/** The item selected when a result first shows: the first value drawn, or Pearson's largest term as in the chart. */
export function defaultSelection(model) {
  return model?.kind === 'pearson' ? model.worst : 0;
}

/** The histogram interval of a shown value: its ends, whether the right end is closed (last interval), its count m_r. */
export function binOf(model, pick) {
  const k = model.counts.length;
  return { index: pick.bin, lo: model.edges[pick.bin], hi: model.edges[pick.bin + 1], closed: pick.bin === k - 1, count: model.counts[pick.bin] };
}

/** The step of Fₙ a shown value makes: the count below it, the count up to it, and how many values share it. */
export function ecdfStep(model, pick) {
  const below = Math.round(pick.below * model.n), upTo = Math.round(pick.at * model.n);
  return { below, upTo, ties: upTo - below, from: pick.below, to: pick.at };
}

/** The marked Kolmogorov gap |Fₙ(x₀) − F(x₀)| and the count of observations behind Fₙ(x₀) (numerator over n). */
export function gapOf(model) {
  return { gap: Math.abs(model.ecdf - model.model), count: Math.round(model.ecdf * model.n), upper: model.ecdf >= model.model };
}

/** A Pearson cell's term and its share of χ² (null when χ² is 0 or infinite, so no share can be told). */
export function cellShare(model, index) {
  const cell = model.cells[index];
  const share = Number.isFinite(model.chi2) && model.chi2 > 0 && Number.isFinite(cell.term) ? cell.term / model.chi2 : null;
  return { cell, term: cell.term, share, merged: cell.parts > 1, last: cell.first + cell.parts - 1 };
}

/** The range [lo, hi] a number line needs for some values and, optionally, a region; padded so no mark sits on an end. */
export function lineRange(values, region) {
  const all = [...values, ...(region ?? [])].filter(Number.isFinite);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (!(hi > lo)) { lo -= 0.5; hi += 0.5; }
  const pad = (hi - lo) * 0.06;
  return [lo - pad, hi + pad];
}

/** A key that changes with every new result the model shows, so a stale reveal is dropped and not continued. */
export function modelKey(model, drawKey) {
  return `${drawKey}|${JSON.stringify(model)}`;
}

/** The reveal animates only while the station plays, motion is allowed, and this result has not been paused before. */
export function shouldReveal({ playing, reduced, stopped }) {
  return Boolean(playing && !reduced && !stopped);
}
