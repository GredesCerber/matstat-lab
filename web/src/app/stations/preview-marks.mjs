/**
 * #290: path marks of a completed kernel run, for the saved preview of a station card.
 * The marks are drawn in the miniature's viewBox (MINIATURE_BOX), with the same scale as miniature-math.mjs:
 * y = base - (v / top) * (base - 4). Pure: nothing here runs a kernel.
 */
const SOURCE_KINDS = ['hist', 'line', 'points', 'pmf'];
export const MAX_PREVIEW_MARKS = 200;

const f1 = (v) => v.toFixed(1);
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
// Loops, not Math.max(...xs): a spread of a long series passes too many arguments and throws a RangeError.
const maxOf = (xs) => xs.reduce((a, b) => (b > a ? b : a), -Infinity);
const minOf = (xs) => xs.reduce((a, b) => (b < a ? b : a), Infinity);

/** The first series of a result that can be drawn as a mini chart, or null. */
function sourceSeries(result) {
  if (!result || typeof result !== 'object' || !Array.isArray(result.series)) return null;
  return result.series.find((s) => s && typeof s === 'object' && SOURCE_KINDS.includes(s.kind) && Array.isArray(s.y)) ?? null;
}

/**
 * The marks of the first hist, line, points or pmf series of a completed KernelResult, scaled into `box`
 * ({ width, base } as MINIATURE_BOX). Non-finite values are skipped; at most MAX_PREVIEW_MARKS marks are returned.
 */
export function marksFromResult(result, box = { width: 120, height: 36, base: 33 }) {
  const series = sourceSeries(result);
  if (!series) return [];
  const { width, base } = box;
  const span = base - 4;
  const values = series.y.filter(finite);
  if (values.length === 0) return [];
  const peak = maxOf(values);
  const top = peak > 0 ? peak : 1;
  const yAt = (v) => Math.max(2, Math.min(base, base - (v / top) * span));

  if (series.kind === 'hist' || series.kind === 'pmf') {
    // Bars, one per bin; more bins than marks are grouped, each group drawn at its highest value.
    const n = series.y.length;
    const cells = Math.min(n, MAX_PREVIEW_MARKS);
    const w = width / cells;
    const marks = [];
    for (let c = 0; c < cells; c++) {
      const from = Math.floor((c * n) / cells);
      const to = Math.max(from + 1, Math.floor(((c + 1) * n) / cells));
      const group = series.y.slice(from, to).filter(finite);
      if (group.length === 0) continue;
      const h = maxOf(group);
      const x0 = c * w + 0.8;
      const x1 = (c + 1) * w - 0.8;
      marks.push({ d: `M${f1(x0)},${base}V${f1(yAt(h))}H${f1(x1)}V${base}`, tone: 'quiet', fill: true });
    }
    return marks.slice(0, MAX_PREVIEW_MARKS);
  }

  // Line or points: one polyline through the finite (x, y) pairs; x falls back to the index.
  const xs = series.y.map((_, i) => (Array.isArray(series.x) && finite(series.x[i]) ? series.x[i] : i));
  const pairs = series.y.map((v, i) => ({ x: xs[i], v })).filter((p) => finite(p.x) && finite(p.v));
  if (pairs.length === 0) return [];
  const xMin = minOf(pairs.map((p) => p.x));
  const xMax = maxOf(pairs.map((p) => p.x));
  const xSpan = xMax > xMin ? xMax - xMin : 1;
  const stride = Math.ceil(pairs.length / MAX_PREVIEW_MARKS);
  const points = pairs.filter((_, i) => i % stride === 0).map((p) => `${f1(((p.x - xMin) / xSpan) * width)},${f1(yAt(p.v))}`);
  return [{ d: 'M' + points.join('L'), tone: 'signal' }];
}
