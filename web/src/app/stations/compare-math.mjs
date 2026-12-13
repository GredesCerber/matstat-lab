// A/B comparison of two saved runs (#269): both replayed, drawn on the same axes with the same bin edges, and their
// summary values side by side with theory and the difference. Builds on the snapshot ghosts (#114): A and B take the
// ghost-a and ghost-b colours, and two runs with different axes are not drawn on one chart.
import { ghostSeries, sameAxes } from './snapshot-math.mjs';

const observed = (s) => (s.tone ?? 'default') === 'default';
const mainHist = (r) => r.series.find((s) => observed(s) && (s.kind === 'hist' || s.kind === 'pmf') && s.x.length > 0) ?? null;
const ecdfOf = (r) => [...r.series, ...(r.linked?.series ?? [])].find((s) => observed(s) && s.kind === 'ecdf' && s.x.length > 0) ?? null;
const near = (a, b, scale = 1) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(scale));
const width = (s) => (s.x.length > 1 ? s.x[1] - s.x[0] : 1);

/** Share of the sample below `e` from an ECDF series (distinct sorted values, cumulative shares at them). */
function shareBelow(ecdf, e) {
  let lo = 0, hi = ecdf.x.length; // first index with x >= e
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ecdf.x[mid] < e) lo = mid + 1;
    else hi = mid;
  }
  return lo === 0 ? 0 : ecdf.y[lo - 1];
}

/**
 * The two histograms on common bin edges, or null when the runs have none to share.
 * Bars that already share a grid (the same width, starts a whole number of widths apart, as unit bars of a discrete
 * law) are laid on the union of their bins; otherwise both samples are binned again from their empirical CDFs on
 * edges that span both, with as many bins as the finer of the two. Heights stay densities (share / width).
 * Returns { kind, edges, x, a, b }: `x` are the bin starts (bars) or the values (stems), `edges` the bin edges.
 */
export function commonBins(ra, rb) {
  const ha = mainHist(ra), hb = mainHist(rb);
  if (!ha || !hb || ha.kind !== hb.kind) return null;
  if (ha.kind === 'pmf') {
    const x = [...new Set([...ha.x, ...hb.x])].sort((p, q) => p - q);
    const at = (s) => x.map((v) => { const i = s.x.indexOf(v); return i < 0 ? 0 : s.y[i]; });
    return { kind: 'pmf', edges: x, x, a: at(ha), b: at(hb) };
  }
  const wa = width(ha), wb = width(hb);
  const offset = (hb.x[0] - ha.x[0]) / wa;
  if (near(wa, wb, wa) && near(offset, Math.round(offset), offset)) {
    const start = Math.min(ha.x[0], hb.x[0]);
    const count = Math.round((Math.max(ha.x.at(-1), hb.x.at(-1)) - start) / wa) + 1;
    const x = Array.from({ length: count }, (_, i) => Number((start + i * wa).toPrecision(12)));
    const at = (s) => x.map((v) => { const i = Math.round((v - s.x[0]) / wa); return i >= 0 && i < s.y.length ? s.y[i] : 0; });
    return { kind: 'hist', edges: [...x, Number((start + count * wa).toPrecision(12))], x, a: at(ha), b: at(hb) };
  }
  const ea = ecdfOf(ra), eb = ecdfOf(rb);
  if (!ea || !eb) return null;
  const lo = Math.min(ha.x[0], hb.x[0]);
  const hi = Math.max(ha.x.at(-1) + wa, hb.x.at(-1) + wb);
  const k = Math.max(ha.x.length, hb.x.length);
  const h = (hi - lo) / k;
  const edges = Array.from({ length: k + 1 }, (_, i) => Number((i === k ? hi : lo + i * h).toPrecision(12)));
  const heights = (ecdf) => edges.slice(0, -1).map((e, i) => {
    const top = i === k - 1 ? 1 : shareBelow(ecdf, edges[i + 1]); // the last bin is closed on the right
    return Number(((top - shareBelow(ecdf, e)) / h).toPrecision(12));
  });
  return { kind: 'hist', edges, x: edges.slice(0, -1), a: heights(ea), b: heights(eb) };
}

const sameSeries = (s, t) => s.kind === t.kind && JSON.stringify([s.x, s.y]) === JSON.stringify([t.x, t.y]);

/**
 * What the comparison chart draws: A and B in the ghost colours on common bins (or both runs' observed series when
 * they have no histogram), with the theory curves the two runs share. `drawn` is false when the runs have different
 * axes (another view or law): then only the table compares them.
 */
export function compareChart(ra, rb, labelA, labelB) {
  if (!sameAxes(ra.axes, rb.axes)) return { drawn: false, series: [], bins: null };
  const bins = commonBins(ra, rb);
  const theory = ra.series.filter((s) => s.tone === 'signal' && rb.series.some((t) => t.tone === 'signal' && sameSeries(s, t)));
  const runs = bins
    ? [
        { id: 'compare-a', kind: bins.kind, x: bins.x, y: bins.a, tone: 'ghost-a', label: labelA },
        { id: 'compare-b', kind: bins.kind, x: bins.x, y: bins.b, tone: 'ghost-b', label: labelB },
      ]
    : [...ghostSeries(ra, 'A', labelA), ...ghostSeries(rb, 'B', labelB)];
  const dx = [ra.domain?.x, rb.domain?.x].filter(Boolean);
  const domain = dx.length === 2 ? { x: [Math.min(dx[0][0], dx[1][0]), Math.max(dx[0][1], dx[1][1])] } : undefined;
  return { drawn: true, series: [...theory, ...runs], bins, domain };
}

/**
 * The comparison table: one row per summary value either run has, with the theory (one value when both runs share it),
 * run A, run B and the difference B − A.
 */
export function compareRows(sa, sb) {
  const keys = [...new Set([...Object.keys(sa), ...Object.keys(sb)])];
  return keys.map((key) => {
    const a = sa[key], b = sb[key];
    const ta = a?.theory ?? null, tb = b?.theory ?? null;
    return {
      key,
      label: (a ?? b).label,
      theory: ta === tb || tb === null ? ta : ta === null ? tb : null,
      theoryA: ta,
      theoryB: tb,
      a: a ? a.observed : null,
      b: b ? b.observed : null,
      diff: a && b ? Number((b.observed - a.observed).toPrecision(12)) : null,
    };
  });
}

/** Why two runs cannot be compared, or null when they can: both must be runs of one station. */
export function compareBlock(runs) {
  if (runs.length !== 2) return { code: 'choose_two', count: runs.length };
  if (runs[0].station !== runs[1].station) return { code: 'different_stations', stations: [runs[0].station, runs[1].station] };
  return null;
}
