import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from '../../web/src/app/kernels/lecture-limit-theorems/kernel.mjs';

// #557: one replicate traced from its terms to what the limit-theorem chart collects (fuller checks:
// web/tests/unit/terms-model-557.test.mjs).

test('AC1 convolution: the chosen number of terms adds up to the value whose bin is highlighted', () => {
  const out = run({ m: 4, R: 5000 }, { seed: 7, station: 'convolution' });
  const { values, value, bin, edges } = out.terms;
  assert.equal(values.length, 4);
  assert.equal(values.reduce((a, b) => a + b, 0), value);
  assert.ok(value >= edges[0] && value < edges[1]);
  assert.ok(out.series.find((s) => s.id === 'hist').y[bin] > 0);
});

test('AC2 lln: the observation and the previous mean give the new plotted mean; Cauchy has no population mean', () => {
  const out = run({ law: 2, N: 2000, view: 0 }, { seed: 7, station: 'lln' });
  const path = out.series.find((s) => s.id === out.terms.series);
  for (const { n, x, prev, mean } of out.terms.steps.slice(1)) {
    assert.ok(Math.abs(((n - 1) * prev + x) / n - mean) < 1e-12);
    assert.equal(path.y[path.x.findIndex((v) => Math.abs(v - Math.log10(n)) < 1e-12)], mean);
  }
  assert.equal(run({ law: 4, N: 2000, view: 0 }, { seed: 7, station: 'lln' }).terms.mu, null);
});

test('AC3 clt: (mean − μ)·√n/σ of the traced replicate is the value in the highlighted bin', () => {
  const { values, n, mean, mu, sigma, value, edges } = run({ law: 0, n: 6, R: 4000, view: 0 }, { seed: 7, station: 'clt' }).terms;
  assert.equal(values.length, n);
  assert.ok(Math.abs(values.reduce((a, b) => a + b, 0) / n - mean) < 1e-12);
  assert.ok(Math.abs(((mean - mu) * Math.sqrt(n)) / sigma - value) < 1e-9);
  assert.ok(value >= edges[0] && value < edges[1]);
});

test('AC4 a seed replay shows the same outcome', () => {
  for (const [station, params] of [['convolution', { m: 3, R: 2000 }], ['lln', { law: 1, N: 500, view: 2, M: 50, eps: 0.1 }], ['clt', { law: 1, n: 7, R: 1000, view: 1 }]]) {
    assert.deepEqual(run(params, { seed: 9, station }).terms, run(params, { seed: 9, station }).terms);
  }
});
