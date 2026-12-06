// node --test tests/unit/estimation-coverage-readouts.test.mjs
// Issue #232 acceptance criteria, checked against the kernel's own sampler and estimators.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../../src/app/kernels/lecture-estimation-intervals/kernel.mjs';

const defaults = (station) => Object.fromEntries(k.stations[station].params.map((p) => [p.key, p.default]));
const byKey = (out) => Object.fromEntries(out.readouts.map((r) => [r.key, r]));

// Independent recomputation of the Estimation station's replicates (same sampler, same stream 1000 + n).
function replicatesOf({ n, R, law, sigma, seed }) {
  const vn = [], vn1 = [];
  for (let r = 0; r < R; r++) {
    const x = k.sampleOf({ law, mu: 0, sigma, n, seed, stream: 1000 + n, r });
    vn.push(k.variance(x, 'n'));
    vn1.push(k.variance(x, 'n-1'));
  }
  return { vn, vn1 };
}
function moments(values, truth) {
  const R = values.length;
  const m = values.reduce((a, b) => a + b, 0) / R;
  const variance = values.reduce((a, b) => a + (b - m) ** 2, 0) / (R - 1);
  const mse = values.reduce((a, b) => a + (b - truth) ** 2, 0) / R;
  return { mean: m, bias: m - truth, variance, mse };
}

// ---------------------------------------------------------------- AC 1: both divisors, bias, variance and MSE
test('AC1: the Estimation station shows bias, variance and MSE for divisors n and n − 1 with a fixed seed', () => {
  const params = { ...defaults('estimation'), n: 6, sigma: 1.5, law: 0, R: 1000 };
  const seed = 232;
  const out = k.run(params, { seed, station: 'estimation' });
  const rows = byKey(out);
  for (const key of ['bias-n', 'bias-n1', 'var-s2-n', 'var-s2-n1', 'mse-n', 'mse-n1']) {
    assert.ok(rows[key], `missing readout ${key}`);
    assert.equal(typeof rows[key].observed, 'number', `${key} observed is a number`);
    assert.ok(Number.isFinite(rows[key].observed), `${key} observed is finite`);
  }

  const { vn, vn1 } = replicatesOf({ n: 6, R: 1000, law: 0, sigma: 1.5, seed });
  const s2 = 1.5 ** 2;
  const mn = moments(vn, s2), mn1 = moments(vn1, s2);
  // The station's numbers are the kernel's numbers for the same replicates: no re-tuning between them.
  assert.ok(Math.abs(rows['bias-n'].observed - mn.bias) < 1e-12);
  assert.ok(Math.abs(rows['bias-n1'].observed - mn1.bias) < 1e-12);
  assert.ok(Math.abs(rows['var-s2-n'].observed - mn.variance) < 1e-12);
  assert.ok(Math.abs(rows['var-s2-n1'].observed - mn1.variance) < 1e-12);
  assert.ok(Math.abs(rows['mse-n'].observed - mn.mse) < 1e-12);
  assert.ok(Math.abs(rows['mse-n1'].observed - mn1.mse) < 1e-12);

  // Theory next to the observed values: Var(s²) = σ⁴·2/(n − 1) for normal data; divisor n scales it by ((n − 1)/n)².
  const varN1 = (s2 ** 2) * 2 / 5, varN = ((5 / 6) ** 2) * varN1;
  assert.ok(Math.abs(rows['var-s2-n1'].theory - varN1) < 1e-12);
  assert.ok(Math.abs(rows['var-s2-n'].theory - varN) < 1e-12);
});

test('AC1: the variance readouts are labelled with their divisor in textbook notation', () => {
  const rows = byKey(k.run({ ...defaults('estimation') }, { seed: 5, station: 'estimation' }));
  assert.match(rows['var-s2-n'].label, /\$n\$/);
  assert.match(rows['var-s2-n1'].label, /\$n - 1\$/);
});

// ---------------------------------------------------------------- AC 2: coverage, nominal level and assumptions
test('AC2: the interval station shows observed coverage, its nominal level and each method’s assumptions (n = 10, R = 1000)', () => {
  const params = { ...defaults('confidence'), n: 10, gamma: 0.95, target: 0, law: 0, R: 1000 };
  const seed = 232;
  const out = k.run(params, { seed, station: 'confidence' });
  const rows = byKey(out);
  const cov = out.readouts.filter((r) => r.key.startsWith('coverage-'));
  assert.equal(cov.length, 2);

  // Observed coverage matches the kernel's coverage run for the same seed and replicates.
  const runs = k.coverageAt({ n: 10, R: 1000, gamma: 0.95, law: 0, mu: 0, sigma: 1, target: 'mean', seed });
  for (const c of runs) {
    const r = rows[`coverage-${c.id}`];
    assert.equal(r.observed, c.hits / 1000);
    assert.equal(r.theory, 0.95, 'nominal level shown as theory');
  }

  // Each method has an assumptions readout that says what the method relies on.
  const assume = out.readouts.filter((r) => r.key.startsWith('assume-'));
  assert.equal(assume.length, 2);
  for (const a of assume) assert.ok(typeof a.observed === 'string' && a.observed.length > 20, `${a.key} has text`);
  assert.match(rows['assume-t-mean'].observed, /normal/);
  assert.match(rows['assume-approx-mean'].observed, /large n|CLT/);
});

test('AC2: the variance target names its assumptions too', () => {
  const out = k.run({ ...defaults('confidence'), target: 1, n: 10, R: 500 }, { seed: 9, station: 'confidence' });
  const rows = byKey(out);
  assert.match(rows['assume-chi2-variance'].observed, /normal/);
  assert.match(rows['assume-approx-variance'].observed, /skew/);
});
