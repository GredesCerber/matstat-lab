import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from '../../web/src/app/kernels/lecture-sampling-goodness-of-fit/kernel.mjs';

// #558: the Sample and Fit stations expose the single observations behind their readouts.
const value = (out, key) => out.readouts.find((r) => r.key === key).observed;

test('AC1: shown values land in their interval or ECDF step; the biased view marks inclusion by the region', () => {
  const hist = run({ view: 0, n: 100 }, { seed: 7, station: 'sample' }).sampleFit;
  for (const p of hist.picks) assert.ok(p.x >= hist.edges[p.bin] - 1e-9 && p.x <= hist.edges[p.bin + 1] + 1e-9);
  const ecdf = run({ view: 1, n: 100, digits: 1 }, { seed: 7, station: 'sample' }).sampleFit;
  for (const p of ecdf.picks) assert.ok(p.at > p.below && Number.isInteger(Math.round((p.at - p.below) * 100)));
  const biased = run({ view: 2, n: 100, lo: 1.5, hi: 4, reps: 20 }, { seed: 7, station: 'sample' }).sampleFit;
  for (const p of biased.random) assert.equal(p.included, p.x >= 1.5 && p.x <= 4);
  for (const p of biased.biased) assert.ok(p.x >= 1.5 && p.x <= 4);
});

test('AC2: the marked Kolmogorov gap equals Dn; Pearson terms are shares of the χ² readout, merged cells marked', () => {
  const k = run({ view: 0, n: 200, reps: 0 }, { seed: 7, station: 'fit' });
  assert.ok(Math.abs(Math.abs(k.sampleFit.ecdf - k.sampleFit.model) - value(k, 'dn')) < 1e-12);
  const p = run({ view: 1, n: 60, cells: 12, merge: 1, reps: 0 }, { seed: 3, station: 'fit' });
  assert.ok(Math.abs(p.sampleFit.cells.reduce((s, c) => s + c.term, 0) - value(p, 'chi2')) < 1e-12);
  assert.equal(p.sampleFit.cells.reduce((s, c) => s + c.parts, 0), 12);
  assert.ok(p.sampleFit.cells.some((c) => c.parts > 1));
});

test('AC3: a replay with the same seed gives the same model', () => {
  for (const [station, params] of [['sample', { view: 0 }], ['sample', { view: 2, reps: 20 }], ['fit', { view: 1, reps: 0 }]]) {
    assert.deepEqual(run(params, { seed: 5, station }).sampleFit, run(params, { seed: 5, station }).sampleFit);
  }
});
