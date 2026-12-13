// #269: A/B comparison of two saved runs: the same axes, the same bin edges, and theory / A / B / difference.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import kernel from '../../src/app/kernels/lecture-distribution-explorer/kernel.mjs';
import { commonBins, compareBlock, compareChart, compareRows } from '../../src/app/stations/compare-math.mjs';
import { summarize } from '../../src/functional/research-data/run-file.mjs';

const run = (params, seed) => kernel.run(params, { seed, station: 'distribution' });
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

test('two continuous runs with different n are binned on the same edges, each a density of total area 1', () => {
  const a = run({ law: 0, n: 100 }, 1), b = run({ law: 0, n: 2000 }, 2);
  const bins = commonBins(a, b);
  assert.equal(bins.kind, 'hist');
  assert.equal(bins.edges.length, bins.x.length + 1);
  assert.equal(bins.a.length, bins.x.length);
  assert.equal(bins.b.length, bins.x.length);
  const h = bins.edges[1] - bins.edges[0];
  for (let i = 1; i < bins.edges.length; i++) assert.ok(close(bins.edges[i] - bins.edges[i - 1], h, 1e-9), 'equal widths');
  const histA = a.series.find((s) => s.id === 'hist'), histB = b.series.find((s) => s.id === 'hist');
  assert.ok(bins.edges[0] <= Math.min(histA.x[0], histB.x[0]) + 1e-9, 'the edges span both samples');
  assert.equal(bins.x.length, Math.max(histA.x.length, histB.x.length), 'as many bins as the finer histogram');
  assert.ok(close(bins.a.reduce((s, y) => s + y * h, 0), 1), 'A has area 1');
  assert.ok(close(bins.b.reduce((s, y) => s + y * h, 0), 1), 'B has area 1');
});

test('the rebinned heights match a direct count of the sample on the common edges', () => {
  const a = run({ law: 1, lo: 0, hi: 1, n: 50 }, 3), b = run({ law: 1, lo: 0, hi: 1, n: 60, bins: 7 }, 4);
  const bins = commonBins(a, b);
  const ecdf = a.linked.series.find((s) => s.id === 'ecdf');
  // Rebuild the sample of A from its ECDF (each distinct value with its multiplicity) and count it directly.
  const values = [];
  let prev = 0;
  ecdf.x.forEach((x, i) => { const m = Math.round((ecdf.y[i] - prev) * 50); prev = ecdf.y[i]; for (let j = 0; j < m; j++) values.push(x); });
  assert.equal(values.length, 50);
  const k = bins.x.length, h = bins.edges[1] - bins.edges[0];
  const counts = new Array(k).fill(0);
  const binOf = (v) => { const i = bins.edges.findIndex((e, j) => j < k && v >= e && v < bins.edges[j + 1]); return i < 0 ? k - 1 : i; }; // the last bin is closed
  for (const v of values) counts[binOf(v)]++;
  counts.forEach((c, i) => assert.ok(close(bins.a[i], c / (50 * h), 1e-4), `bin ${i}: ${bins.a[i]} vs ${c / (50 * h)}`));
});

test('discrete runs keep their unit bars and are laid on the union of their values', () => {
  const a = run({ law: 4, lambda: 2, n: 200 }, 5), b = run({ law: 4, lambda: 2, n: 300 }, 6);
  const bins = commonBins(a, b);
  assert.equal(bins.kind, 'hist');
  for (let i = 1; i < bins.edges.length; i++) assert.ok(close(bins.edges[i] - bins.edges[i - 1], 1, 1e-9));
  assert.ok(close(bins.a.reduce((s, y) => s + y, 0), 1, 1e-4));
  assert.ok(close(bins.b.reduce((s, y) => s + y, 0), 1, 1e-4));
});

test('the chart draws A and B in the ghost colours with the shared theory, and refuses other axes', () => {
  const a = run({ law: 0, n: 100 }, 1), b = run({ law: 0, n: 100 }, 9);
  const chart = compareChart(a, b, 'A · seed 1', 'B · seed 9');
  assert.equal(chart.drawn, true);
  const ids = chart.series.map((s) => `${s.id}:${s.tone}`);
  assert.ok(ids.includes('compare-a:ghost-a') && ids.includes('compare-b:ghost-b'));
  assert.ok(chart.series.some((s) => s.tone === 'signal'), 'the same law: its density is drawn once');
  const sa = chart.series.find((s) => s.id === 'compare-a'), sb = chart.series.find((s) => s.id === 'compare-b');
  assert.deepEqual(sa.x, sb.x, 'the same bin starts');
  const other = compareChart(a, run({ law: 4, lambda: 2, n: 100 }, 1), 'A', 'B');
  assert.equal(other.drawn, false, 'a continuous and a discrete law have different axes');
});

test('the table gives theory, A, B and B − A for every summary value', () => {
  const a = summarize(run({ law: 0, n: 100 }, 1)), b = summarize(run({ law: 0, n: 400 }, 2));
  const rows = compareRows(a, b);
  const mean = rows.find((r) => r.key === 'mean');
  assert.equal(mean.theory, 0);
  assert.equal(mean.a, a.mean.observed);
  assert.equal(mean.b, b.mean.observed);
  assert.ok(close(mean.diff, b.mean.observed - a.mean.observed, 1e-12));
  const differentTheory = compareRows({ m: { label: 'm', observed: 1, theory: 1 } }, { m: { label: 'm', observed: 2, theory: 3 } })[0];
  assert.deepEqual([differentTheory.theory, differentTheory.theoryA, differentTheory.theoryB, differentTheory.diff], [null, 1, 3, 1]);
});

test('comparing needs two runs of one station', () => {
  assert.deepEqual(compareBlock([{ station: 'distribution' }]), { code: 'choose_two', count: 1 });
  assert.deepEqual(compareBlock([{ station: 'distribution' }, { station: 'moments' }]), { code: 'different_stations', stations: ['distribution', 'moments'] });
  assert.equal(compareBlock([{ station: 'distribution' }, { station: 'distribution' }]), null);
});
