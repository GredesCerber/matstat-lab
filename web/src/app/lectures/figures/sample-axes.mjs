// The y-axis of the variation series in the living population (#413). Pure module: no DOM.

/**
 * Tick values for the variation-series axis: the whole numbers inside the sample's range [min, max], so the axis
 * never names a value that does not occur in the data. A narrow sample with fewer than two whole numbers in its
 * range is labelled by its extreme observations instead.
 */
export function seriesTickValues(min, max) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return [];
  const whole = [];
  // `+ 0` turns a -0 (from Math.ceil of a value in (-1, 0]) into 0
  for (let v = Math.ceil(min) + 0; v <= max; v++) whole.push(v);
  if (whole.length >= 2) return whole;
  return max === min ? [min] : [min, max];
}
