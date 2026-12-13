// #558: the single observations behind the Sample and Fit stations. The model is read from the kernel's result alone:
// each shown value lands in the interval or step of Fₙ it makes, the marked gap is the Dₙ readout, a Pearson cell's term
// is its share of the χ² readout (merged cells merged), and the existing outputs and random streams are unchanged.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as K from '../../src/app/kernels/lecture-sampling-goodness-of-fit/kernel.mjs';
import { binOf, cellShare, defaultSelection, ecdfStep, gapOf, lineRange, modelKey, shouldReveal } from '../../src/app/stations/sample-fit-math.mjs';

const sample = (params, seed = 7) => K.run(params, { seed, station: 'sample' });
const fit = (params, seed = 7) => K.run(params, { seed, station: 'fit' });
const readout = (out, key) => out.readouts.find((r) => r.key === key).observed;
const series = (out, id) => out.series.find((s) => s.id === id);
const close = (a, b, eps = 1e-12, what = '') => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);

test('every existing output is exactly what it was before the model (fixture recorded before #558)', () => {
  const before = JSON.parse(readFileSync(new URL('./fixtures/sample-fit-558-before.json', import.meta.url), 'utf8'));
  assert.ok(before.length > 80);
  for (const c of before) {
    const { sampleFit, ...rest } = K.run(c.params, { seed: c.seed, station: c.station });
    assert.ok(sampleFit, `${c.station} ${JSON.stringify(c.params)}: no model`);
    const hash = createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 20);
    assert.equal(hash, c.hash, `${c.station} seed ${c.seed} ${JSON.stringify(c.params)} changed`);
  }
});

test('the same seed and parameters give the same model; another seed another one', () => {
  for (const [station, params] of [['sample', { view: 0 }], ['sample', { view: 1, digits: 1 }], ['sample', { view: 2, reps: 20 }], ['fit', { view: 0, reps: 0 }], ['fit', { view: 1, reps: 0 }]]) {
    const run = station === 'fit' ? fit : sample;
    assert.deepEqual(run(params, 11).sampleFit, run(params, 11).sampleFit);
    assert.notDeepEqual(run(params, 11).sampleFit, run(params, 12).sampleFit);
  }
});

test('histogram view: each shown value is one of the first drawn and lands in the interval it is counted in', () => {
  for (const [law, digits, bins] of [[0, 0, 0], [1, 2, 7], [2, 1, 0], [3, 0, 12]]) {
    const out = sample({ view: 0, law, n: 120, digits, bins }, 5);
    const m = out.sampleFit;
    assert.equal(m.kind, 'hist');
    const drawn = K.replayDraw({ law, n: 120, seed: 5, digits, view: 0, custom: undefined });
    assert.deepEqual(m.picks.map((p) => p.x), drawn.slice(0, K.SHOWN));
    assert.deepEqual(m.picks.map((p) => p.i), [1, 2, 3, 4, 5, 6]);
    // The interval counts are the histogram's bars: H_r = m_r/(n h).
    const hist = series(out, 'hist'), h = m.edges[1] - m.edges[0];
    assert.deepEqual(hist.x, m.edges.slice(0, -1));
    m.counts.forEach((c, r) => close(c, hist.y[r] * m.n * h, 1e-9, `bar ${r}`));
    assert.equal(m.counts.reduce((s, c) => s + c, 0), readout(out, 'n'));
    assert.equal(m.mean, readout(out, 'mean'));
    for (const p of m.picks) {
      const b = binOf(m, p);
      assert.ok(p.x >= b.lo - 1e-9 && (b.closed ? p.x <= b.hi + 1e-9 : p.x < b.hi + 1e-9), `x = ${p.x} in [${b.lo}, ${b.hi})`);
      assert.ok(b.count >= 1);
    }
  }
});

test('empirical CDF view: each shown value makes the step of Fₙ drawn at it, ties as one taller step', () => {
  const out = sample({ view: 1, law: 0, n: 100, digits: 1 }, 7);
  const m = out.sampleFit, F = series(out, 'ecdf');
  assert.equal(m.kind, 'ecdf');
  assert.equal(m.mean, readout(out, 'mean'));
  let ties = 0;
  for (const p of m.picks) {
    const j = F.x.indexOf(p.x);
    assert.ok(j >= 0, `${p.x} is a jump point of the ECDF series`);
    close(p.at, F.y[j], 1e-12, 'Fₙ(x)');
    close(p.below, j ? F.y[j - 1] : 0, 1e-12, 'Fₙ(x−)');
    const s = ecdfStep(m, p);
    assert.equal(s.upTo - s.below, s.ties);
    assert.equal(p.rank, s.below + 1);
    if (s.ties > 1) ties++;
  }
  assert.ok(ties > 0, 'rounding to one decimal makes ties among the first values');
});

test('biased view: the random members are marked included or excluded by the region; the biased ones are all inside', () => {
  const params = { view: 2, law: 0, n: 100, lo: 1.5, hi: 4, reps: 20 };
  const out = sample(params, 9), m = out.sampleFit;
  assert.equal(m.kind, 'biased');
  const random = K.drawSample(0, 100, 9), biased = K.biasedSample(0, 100, 1.5, 4, 9);
  assert.deepEqual(m.random.map((p) => p.x), random.slice(0, K.SHOWN));
  assert.deepEqual(m.biased.map((p) => p.x), biased.slice(0, K.SHOWN));
  for (const p of m.random) assert.equal(p.included, p.x >= 1.5 && p.x <= 4);
  for (const p of m.biased) assert.ok(p.x >= 1.5 && p.x <= 4);
  assert.ok(m.random.some((p) => p.included) || m.random.some((p) => !p.included));
  assert.equal(m.inRegion, random.filter((x) => x >= 1.5 && x <= 4).length);
  assert.equal(m.meanRandom, readout(out, 'meanR'));
  assert.equal(m.meanBiased, readout(out, 'meanB'));
  assert.equal(m.a, 1);
  assert.deepEqual([m.lo, m.hi], [1.5, 4]);
  // The region is ordered as the chart's band, whichever end was typed first.
  assert.deepEqual(sample({ ...params, lo: 4, hi: 1.5 }, 9).sampleFit, m);
});

test('Kolmogorov view: the marked gap equals the Dₙ readout and the chart’s gap marker', () => {
  for (const [law, h0, estimate] of [[0, 0, 0], [1, 0, 0], [2, 2, 1], [0, 2, 0], [3, 3, 0]]) {
    const out = fit({ view: 0, law, h0, n: 150, estimate, reps: 0 }, 4), m = out.sampleFit;
    assert.equal(m.kind, 'gap');
    close(gapOf(m).gap, readout(out, 'dn'), 1e-12, `law ${law} h0 ${h0}`);
    assert.equal(m.d, readout(out, 'dn'));
    assert.equal(m.critical, out.readouts.find((r) => r.key === 'dn').theory);
    assert.deepEqual(series(out, 'gap').y, [m.model, m.ecdf]);
    assert.deepEqual(series(out, 'gap').x, [m.at, m.at]);
    close(m.ecdf * m.n, Math.round(m.ecdf * m.n), 1e-9, 'Fₙ is a count over n');
    assert.equal(m.reject, m.d >= m.critical);
  }
});

test('Pearson view: each cell’s term is its share of the χ² readout, and merged cells say how many they join', () => {
  const merged = fit({ view: 1, law: 0, h0: 0, n: 60, cells: 12, merge: 1, reps: 0 }, 3), m = merged.sampleFit;
  assert.equal(m.kind, 'pearson');
  close(m.cells.reduce((s, c) => s + c.term, 0), readout(merged, 'chi2'), 1e-12, 'Σ terms = χ²');
  assert.deepEqual(m.cells.map((c) => c.term), series(merged, 'terms').y);
  assert.deepEqual(m.cells.map((c) => c.observed), merged.linked.series.find((s) => s.id === 'observed').y);
  assert.deepEqual(m.cells.map((c) => c.expected), merged.linked.series.find((s) => s.id === 'expected').y);
  assert.equal(m.worst + 0.5, series(merged, 'worst').x[0]);
  assert.equal(m.df, readout(merged, 'df'));
  assert.equal(m.cells.reduce((s, c) => s + c.parts, 0), 12, 'every original interval is in one tested cell');
  assert.ok(m.cells.some((c) => c.parts > 1), 'small expected counts were merged');
  m.cells.forEach((c, i) => { if (i) assert.equal(c.first, m.cells[i - 1].first + m.cells[i - 1].parts); });
  assert.equal(m.cells[0].from, null);
  assert.equal(m.cells.at(-1).to, null);
  const shares = m.cells.map((_, i) => cellShare(m, i));
  close(shares.reduce((s, x) => s + x.share, 0), 1, 1e-12, 'shares add to 1');
  for (const s of shares) assert.equal(s.merged, s.cell.parts > 1);
  // Without merging every cell is one interval.
  const plain = fit({ view: 1, law: 0, h0: 0, n: 60, cells: 12, merge: 0, reps: 0 }, 3).sampleFit;
  assert.equal(plain.cells.length, 12);
  assert.ok(plain.cells.every((c, i) => c.parts === 1 && c.first === i + 1));
});

test('Pearson against a discrete typed law: one cell per value, merged values listed', () => {
  const custom = '0 1 2 3 | 0.05 0.15 0.4 0.4';
  const out = fit({ view: 1, law: 3, h0: 3, custom, n: 40, merge: 1, reps: 0 }, 2), m = out.sampleFit;
  assert.ok(m.cells.every((c) => Array.isArray(c.values) && c.values.length === c.parts));
  assert.deepEqual(m.cells.flatMap((c) => c.values), [0, 1, 2, 3]);
  close(m.cells.reduce((s, c) => s + c.term, 0), readout(out, 'chi2'), 1e-12, 'Σ terms = χ²');
});

test('presentation helpers: default selection, reveal rule, line range and identity', () => {
  const p = fit({ view: 1, reps: 0 }).sampleFit;
  assert.equal(defaultSelection(p), p.worst);
  assert.equal(defaultSelection(sample({ view: 0 }).sampleFit), 0);
  assert.equal(defaultSelection(null), 0);
  assert.equal(shouldReveal({ playing: true, reduced: false, stopped: false }), true);
  assert.equal(shouldReveal({ playing: true, reduced: true, stopped: false }), false, 'reduced motion: final state at once');
  assert.equal(shouldReveal({ playing: false, reduced: false, stopped: false }), false, 'paused: final state at once');
  assert.equal(shouldReveal({ playing: true, reduced: false, stopped: true }), false, 'a paused result is not revealed again');
  const [lo, hi] = lineRange([1, 2], [0, 5]);
  assert.ok(lo < 0 && hi > 5);
  assert.deepEqual(lineRange([3, 3]).map((v) => Number(v.toFixed(2))), [2.44, 3.56]);
  const m = sample({ view: 0 }).sampleFit;
  assert.equal(modelKey(m, 7), modelKey(sample({ view: 0 }).sampleFit, 7));
  assert.notEqual(modelKey(m, 7), modelKey(sample({ view: 0 }, 8).sampleFit, 8));
});
